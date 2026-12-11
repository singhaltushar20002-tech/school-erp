import type { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import type { DomainEventService } from '~/modules/domain-events/domain-event.service';
import type { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import type { FileService } from '~/modules/files/file.service';
import type { SectionService } from '~/modules/sections/section.service';
import type { SettingsService } from '~/modules/settings/services/settings.service';
import type { OrgUserService } from '~/modules/users/services/org-user.service';
import type { RequestContext } from '~/shared/request-context/request-context.service';
import { fakeTenantDataSource } from '~/tenancy/tenant-datasource.testing';
import { DiaryAck, DiaryCategory, DiaryEntry } from '../entities/diary.entity';
import type {
  DiaryAckRepository,
  DiaryEntryRepository,
} from '../repositories/diary.repositories';
import { DiaryService } from './diary.service';

const SEC = 'sec-5a';
const PARENT = 'parent-user';

function setup(entry: Partial<DiaryEntry> = {}) {
  const note = {
    id: 'd-1',
    sectionId: SEC,
    studentIds: [],
    category: DiaryCategory.NOTE,
    title: 'Sports day',
    body: 'Wear white.',
    entryDate: '2026-12-11',
    fileIds: [],
    needsSignature: true,
    allowReply: true,
    createdBy: 'teacher',
    authorName: 'Preeti Rizvi',
    acks: [] as DiaryAck[],
    ...entry,
  } as DiaryEntry;
  const acks: DiaryAck[] = [];
  const entries = {
    findFull: jest.fn(() => Promise.resolve(note)),
    findIn: jest.fn(() => Promise.resolve([note])),
    saveNew: jest.fn((d: Partial<DiaryEntry>) =>
      Promise.resolve({ ...note, ...d, id: 'd-new' }),
    ),
  };
  const ackRepo = {
    forStudent: jest.fn((_e: string, s: string) =>
      Promise.resolve(acks.find((a) => a.studentId === s) ?? null),
    ),
    forEntries: jest.fn((_ids: string[], s: string) =>
      Promise.resolve(acks.filter((a) => a.studentId === s)),
    ),
    saveNew: jest.fn((d: Partial<DiaryAck>) => {
      const row = { ...d, id: `a-${acks.length + 1}` } as DiaryAck;
      acks.push(row);
      return Promise.resolve(row);
    }),
    patch: jest.fn((id: string, p: Partial<DiaryAck>) => {
      Object.assign(
        acks.find((a) => a.id === id)!,
        p,
      );
      return Promise.resolve();
    }),
  };
  const events = {
    record: jest.fn<Promise<void>, [string, unknown]>(() => Promise.resolve()),
  };
  const service = new DiaryService(
    entries as unknown as DiaryEntryRepository,
    ackRepo as unknown as DiaryAckRepository,
    {
      findById: (id: string) => Promise.resolve({ id, classId: 'c5' }),
    } as unknown as SectionService,
    {} as AcademicYearService,
    {
      findActiveInSection: () =>
        Promise.resolve([
          { studentId: 'aditi', student: { fullName: 'Aditi' } },
          { studentId: 'yash', student: { fullName: 'Yash' } },
        ]),
    } as unknown as EnrollmentService,
    {} as FileService,
    {
      activeContacts: () => Promise.resolve([{ name: 'Manoj Yadav' }]),
    } as unknown as OrgUserService,
    {
      today: () => Promise.resolve('2026-12-11'),
    } as unknown as SettingsService,
    events as unknown as DomainEventService,
    { current: () => ({ userId: PARENT }) } as unknown as RequestContext,
    fakeTenantDataSource(),
  );
  return { service, acks, events, entries };
}

describe('School diary', () => {
  it('signs as seen once per child, then takes one reply and tells the teacher', async () => {
    const { service, acks, events } = setup();
    const seen = await service.sign('aditi', SEC, 'd-1');
    expect(acks).toHaveLength(1);
    expect(acks[0]).toMatchObject({ signerName: 'Manoj Yadav', reply: null });
    expect(seen?.title).toBe('Sports day');
    expect(events.record).not.toHaveBeenCalled();

    await service.sign('aditi', SEC, 'd-1', ' Will do ');
    expect(acks).toHaveLength(1);
    expect(acks[0].reply).toBe('Will do');
    expect(events.record).toHaveBeenCalledWith(
      'diary.reply',
      expect.objectContaining({ teacherId: 'teacher', studentId: 'aditi' }),
    );
    await expect(
      service.sign('aditi', SEC, 'd-1', 'again'),
    ).rejects.toMatchObject({ response: { code: 'DIARY_ALREADY_REPLIED' } });
  });

  it('refuses a reply where replies are off', async () => {
    const { service } = setup({ allowReply: false });
    await expect(service.sign('aditi', SEC, 'd-1', 'hi')).rejects.toMatchObject(
      { response: { code: 'DIARY_REPLY_NOT_ALLOWED' } },
    );
  });

  it("hides a note from families it wasn't written to", async () => {
    const { service } = setup({ studentIds: ['yash'] });
    await expect(service.sign('aditi', SEC, 'd-1')).rejects.toThrow(
      'not found',
    );
    await expect(service.sign('yash', 'sec-other', 'd-1')).rejects.toThrow(
      'not found',
    );
  });

  it('writes only to students of the section, in reach', async () => {
    const { service, events } = setup();
    const dto = {
      sectionId: SEC,
      category: DiaryCategory.REMINDER,
      title: 'Bring crayons',
      body: 'Tomorrow',
    };
    await expect(
      service.create({ ...dto, studentIds: ['stranger'] }, null),
    ).rejects.toMatchObject({
      response: { code: 'DIARY_STUDENT_NOT_IN_SECTION' },
    });
    await expect(service.create(dto, ['other-section'])).rejects.toThrow(
      'not found',
    );
    jest
      .spyOn(service, 'detail')
      .mockResolvedValue({} as Awaited<ReturnType<DiaryService['detail']>>);
    await service.create(dto, [SEC]);
    expect(events.record).toHaveBeenCalledWith(
      'diary.posted',
      expect.objectContaining({ studentIds: ['aditi', 'yash'] }),
    );
  });
});
