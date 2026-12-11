import type { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import type { ClassSubjectService } from '~/modules/class-curriculum/services/class-subject.service';
import type { DomainEventService } from '~/modules/domain-events/domain-event.service';
import type { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import type { FileService } from '~/modules/files/file.service';
import type { SectionService } from '~/modules/sections/section.service';
import type { SettingsService } from '~/modules/settings/services/settings.service';
import type { RequestContext } from '~/shared/request-context/request-context.service';
import type { Homework } from '../entities/homework.entity';
import {
  HomeworkSubmission,
  SubmissionSource,
} from '../entities/homework-submission.entity';
import { MaterialKind } from '../entities/study-material.entity';
import type {
  HomeworkRepository,
  HomeworkSubmissionRepository,
  StudyMaterialRepository,
} from '../repositories/homework.repository';
import { HomeworkService } from './homework.service';
import { StudyMaterialService } from './study-material.service';

const SEC = 'sec-5a';
const CS = 'cs-maths';
const ENR = 'enr-1';
const PARENT = 'parent-user';

function setup(today = '2026-12-10') {
  const homework = {
    id: 'hw-1',
    sectionId: SEC,
    classSubjectId: CS,
    title: 'Fractions sheet',
    dueDate: '2026-12-12',
    attachmentFileIds: [],
    submissions: [] as HomeworkSubmission[],
  } as unknown as Homework;
  const subs: HomeworkSubmission[] = [];
  const submissions = {
    forStudent: jest.fn((_h: string, e: string) =>
      Promise.resolve(subs.find((s) => s.enrollmentId === e) ?? null),
    ),
    saveNew: jest.fn((d: Partial<HomeworkSubmission>) => {
      const row = { ...d, id: `s-${subs.length + 1}` } as HomeworkSubmission;
      subs.push(row);
      homework.submissions = subs;
      return Promise.resolve(row);
    }),
    patch: jest.fn((id: string, p: Partial<HomeworkSubmission>) => {
      Object.assign(
        subs.find((s) => s.id === id)!,
        p,
      );
      return Promise.resolve();
    }),
  };
  const files = new Map<string, { purpose: string; uploadedBy: string }>([
    ['f-mine', { purpose: 'homework_work', uploadedBy: PARENT }],
    ['f-other', { purpose: 'homework_work', uploadedBy: 'someone-else' }],
    ['f-learning', { purpose: 'learning', uploadedBy: 'teacher' }],
  ]);
  const fileService = {
    findById: jest.fn((id: string) =>
      Promise.resolve({ id, originalName: `${id}.pdf`, ...files.get(id) }),
    ),
    getDownloadUrl: jest.fn((id: string) => Promise.resolve(`https://s/${id}`)),
  };
  const events = {
    record: jest.fn<Promise<void>, [string, unknown]>(() => Promise.resolve()),
  };
  const enrollments = {
    findActiveInSection: jest.fn(() =>
      Promise.resolve([{ id: ENR, studentId: 'stu-1' }]),
    ),
    findByIds: jest.fn(() =>
      Promise.resolve([{ id: ENR, studentId: 'stu-1' }]),
    ),
  };
  const service = new HomeworkService(
    {
      findFull: () => Promise.resolve(homework),
      findDueSince: () => Promise.resolve([homework]),
    } as unknown as HomeworkRepository,
    submissions as unknown as HomeworkSubmissionRepository,
    {} as SectionService,
    {} as ClassSubjectService,
    enrollments as unknown as EnrollmentService,
    fileService as unknown as FileService,
    {
      today: () => Promise.resolve(today),
    } as unknown as SettingsService,
    {} as AcademicYearService,
    events as unknown as DomainEventService,
    { current: () => ({ userId: PARENT }) } as unknown as RequestContext,
  );
  return { service, subs, events, fileService, enrollments };
}

describe('Homework hand-in', () => {
  it('hands in files and a note online, on time', async () => {
    const { service, subs } = setup();
    const view = await service.handIn(ENR, SEC, 'hw-1', {
      fileIds: ['f-mine'],
      note: 'Done',
    });
    expect(subs[0]).toMatchObject({
      source: SubmissionSource.ONLINE,
      fileIds: ['f-mine'],
      note: 'Done',
      late: false,
    });
    expect(view.handedIn).toBe(true);
    expect(view.submission?.files[0].url).toBe('https://s/f-mine');
  });

  it('marks it late after the due date', async () => {
    const { service, subs } = setup('2026-12-15');
    await service.handIn(ENR, SEC, 'hw-1', { note: 'Sorry, late' });
    expect(subs[0].late).toBe(true);
  });

  it("refuses someone else's file, an empty hand-in, or another section's homework", async () => {
    const { service } = setup();
    await expect(
      service.handIn(ENR, SEC, 'hw-1', { fileIds: ['f-other'] }),
    ).rejects.toMatchObject({ response: { code: 'HOMEWORK_FILE_NOT_YOURS' } });
    await expect(
      service.handIn(ENR, SEC, 'hw-1', { fileIds: ['f-learning'] }),
    ).rejects.toMatchObject({ response: { code: 'HOMEWORK_FILE_NOT_YOURS' } });
    await expect(service.handIn(ENR, SEC, 'hw-1', {})).rejects.toMatchObject({
      response: { code: 'HOMEWORK_EMPTY_HAND_IN' },
    });
    await expect(
      service.handIn(ENR, 'other-section', 'hw-1', { note: 'x' }),
    ).rejects.toThrow('not found');
  });

  it('can hand in again until the teacher checks it; feedback tells the family', async () => {
    const { service, subs, events } = setup();
    await service.handIn(ENR, SEC, 'hw-1', { note: 'v1' });
    await service.handIn(ENR, SEC, 'hw-1', { note: 'v2' });
    expect(subs).toHaveLength(1);
    expect(subs[0].note).toBe('v2');

    await service.review('hw-1', ENR, { feedback: 'Good', grade: 'A' }, null);
    expect(subs[0]).toMatchObject({ feedback: 'Good', grade: 'A' });
    expect(subs[0].checkedAt).toBeInstanceOf(Date);
    expect(events.record).toHaveBeenCalledWith(
      'homework.checked',
      expect.objectContaining({ studentId: 'stu-1', grade: 'A' }),
    );
    await expect(
      service.handIn(ENR, SEC, 'hw-1', { note: 'v3' }),
    ).rejects.toMatchObject({ response: { code: 'HOMEWORK_ALREADY_CHECKED' } });
  });

  it("can't review work that wasn't handed in", async () => {
    const { service } = setup();
    await expect(
      service.review('hw-1', ENR, { feedback: 'x' }, null),
    ).rejects.toMatchObject({ response: { code: 'HOMEWORK_NOT_HANDED_IN' } });
  });
});

describe('Study material', () => {
  function materials(
    scope: { sectionId: string; classSubjectId: string }[] | null,
  ) {
    const saved: unknown[] = [];
    const repo = {
      saveNew: jest.fn((d: Record<string, unknown>) => {
        const row = { ...d, id: `m-${saved.length + 1}` };
        saved.push(row);
        return Promise.resolve(row);
      }),
      findFull: jest.fn((id: string) =>
        Promise.resolve({
          id,
          sectionId: SEC,
          classSubjectId: CS,
          kind: MaterialKind.WORKSHEET,
          title: 'Sheet',
          description: null,
          fileIds: ['f-learning'],
          createdAt: new Date(),
        }),
      ),
    };
    const { fileService, events, enrollments } = setup();
    const svc = new StudyMaterialService(
      repo as unknown as StudyMaterialRepository,
      { links: () => Promise.resolve([]) } as unknown as HomeworkService,
      {
        findById: (id: string) =>
          Promise.resolve({ id, classId: 'c5', academicYearId: 'y1' }),
      } as unknown as SectionService,
      {
        findById: () =>
          Promise.resolve({
            id: CS,
            classId: 'c5',
            academicYearId: 'y1',
            subject: { name: 'Maths' },
          }),
      } as unknown as ClassSubjectService,
      enrollments as unknown as EnrollmentService,
      fileService as unknown as FileService,
      events as unknown as DomainEventService,
      { current: () => ({ userId: 'teacher' }) } as unknown as RequestContext,
    );
    return { svc, saved, events, scope };
  }

  const dto = {
    sectionIds: [SEC, 'sec-5b'],
    classSubjectId: CS,
    kind: MaterialKind.WORKSHEET,
    title: 'Fractions worksheet',
    fileIds: ['f-learning'],
  };

  it('shares with each chosen section and tells their families', async () => {
    const { svc, saved, events } = materials(null);
    await svc.create(dto, null);
    expect(saved).toHaveLength(2);
    expect(
      events.record.mock.calls.filter((c) => c[0] === 'material.posted'),
    ).toHaveLength(2);
  });

  it("a teacher can't share with a section they don't teach that subject in", async () => {
    const { svc } = materials(null);
    await expect(
      svc.create(dto, [{ sectionId: SEC, classSubjectId: CS }]),
    ).rejects.toThrow('Subject not found');
  });

  it('only takes files uploaded as study material', async () => {
    const { svc } = materials(null);
    await expect(
      svc.create({ ...dto, fileIds: ['f-mine'] }, null),
    ).rejects.toMatchObject({ response: { code: 'MATERIAL_FILE_INVALID' } });
  });
});
