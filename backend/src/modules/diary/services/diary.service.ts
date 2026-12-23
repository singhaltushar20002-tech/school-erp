import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import { DOMAIN_EVENTS } from '~/modules/domain-events/domain-events';
import { DomainEventService } from '~/modules/domain-events/domain-event.service';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { FileService, type IncomingFile } from '~/modules/files/file.service';
import { SectionService } from '~/modules/sections/section.service';
import { SettingsService } from '~/modules/settings/services/settings.service';
import { OrgUserService } from '~/modules/users/services/org-user.service';
import { CreateDiaryEntryDto, FilterDiaryDto } from '../dto/diary.dto';
import { DiaryEntry } from '../entities/diary.entity';
import {
  DiaryAckRepository,
  DiaryEntryRepository,
} from '../repositories/diary.repositories';

/** Sections the caller may write to; null = every section. */
export type DiaryScope = string[] | null;

/** Roll numbers as numbers (2 before 10); those without one last. */
const byRoll = <T extends { rollNo: string | null; name: string }>(
  rows: T[],
) => {
  const n = (r: string | null) => {
    const v = Number.parseInt(r ?? '', 10);
    return Number.isNaN(v) ? Infinity : v;
  };
  return rows.sort(
    (a, b) => n(a.rollNo) - n(b.rollNo) || a.name.localeCompare(b.name),
  );
};

const reaches = (scope: DiaryScope, sectionId: string) =>
  scope === null || scope.includes(sectionId);

/**
 * The school diary (learning, Phase C): teachers write notes to the
 * families of a section, or of some of its students; families sign them
 * as seen and may reply. Teachers reach the sections they teach in.
 */
@Injectable()
export class DiaryService {
  constructor(
    private readonly entries: DiaryEntryRepository,
    private readonly acks: DiaryAckRepository,
    private readonly sections: SectionService,
    private readonly academicYears: AcademicYearService,
    private readonly enrollments: EnrollmentService,
    private readonly files: FileService,
    private readonly users: OrgUserService,
    private readonly settings: SettingsService,
    private readonly events: DomainEventService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  /** This session's sections the caller may write to. */
  async sectionOptions(scope: DiaryScope) {
    const year = await this.academicYears.findCurrent();
    if (!year) return [];
    const page = await this.sections.findFiltered(
      { academicYearId: year.id, page: 1, limit: 100 },
      scope,
    );
    return page.items.map((s) => ({
      sectionId: s.id,
      sectionName: s.name,
      className: s.schoolClass?.name ?? '',
    }));
  }

  /** A section's students, to address a note to some of them. */
  async students(sectionId: string, scope: DiaryScope) {
    if (!reaches(scope, sectionId)) {
      throw new NotFoundException(`Section "${sectionId}" not found`);
    }
    return (await this.enrollments.findActiveInSection(sectionId)).map((e) => ({
      studentId: e.studentId,
      rollNo: e.rollNo,
      name: e.student?.fullName ?? '',
    }));
  }

  private summary(d: DiaryEntry, audience?: number) {
    return {
      id: d.id,
      sectionId: d.sectionId,
      sectionName: d.section?.name ?? '',
      className: d.section?.schoolClass?.name ?? '',
      studentIds: d.studentIds,
      category: d.category,
      title: d.title,
      body: d.body,
      entryDate: d.entryDate,
      needsSignature: d.needsSignature,
      allowReply: d.allowReply,
      authorName: d.authorName,
      files: d.fileIds.length,
      seen: d.acks?.length ?? 0,
      replies: (d.acks ?? []).filter((a) => a.reply).length,
      audience: audience ?? (d.studentIds.length || null),
      createdAt: d.createdAt,
    };
  }

  async list(filter: FilterDiaryDto, scope: DiaryScope) {
    if (filter.sectionId && !reaches(scope, filter.sectionId)) return [];
    const ids = filter.sectionId ? [filter.sectionId] : scope;
    return (await this.entries.findIn(ids, { category: filter.category })).map(
      (d) => this.summary(d),
    );
  }

  private async find(id: string, scope: DiaryScope) {
    const d = await this.entries.findFull(id);
    if (!d || !reaches(scope, d.sectionId)) {
      throw new NotFoundException(`Diary note "${id}" not found`);
    }
    return d;
  }

  /** The note, its files, and each family's seen/reply. */
  async detail(id: string, scope: DiaryScope) {
    const d = await this.find(id, scope);
    const acks = new Map((d.acks ?? []).map((a) => [a.studentId, a]));
    const students = (
      await this.enrollments.findActiveInSection(d.sectionId)
    ).filter((e) => !d.studentIds.length || d.studentIds.includes(e.studentId));
    return {
      ...this.summary(d, students.length),
      fileLinks: await this.links(d.fileIds),
      roster: byRoll(
        students.map((e) => {
          const a = acks.get(e.studentId);
          return {
            studentId: e.studentId,
            rollNo: e.rollNo,
            name: e.student?.fullName ?? '',
            seenAt: a?.seenAt ?? null,
            signerName: a?.signerName ?? null,
            reply: a?.reply ?? null,
            repliedAt: a?.repliedAt ?? null,
          };
        }),
      ),
    };
  }

  async links(fileIds: string[]) {
    const links: { fileId: string; name: string; url: string }[] = [];
    for (const fileId of fileIds) {
      const file = await this.files.findById(fileId).catch(() => null);
      if (!file) continue;
      links.push({
        fileId,
        name: file.originalName,
        url: await this.files.getDownloadUrl(fileId),
      });
    }
    return links;
  }

  async upload(file: IncomingFile): Promise<{ fileId: string }> {
    return { fileId: (await this.files.upload(file, 'learning')).id };
  }

  create(dto: CreateDiaryEntryDto, scope: DiaryScope) {
    return this.ds.runInTransaction(async () => {
      const section = await this.sections.findById(dto.sectionId);
      if (!reaches(scope, section.id)) {
        throw new NotFoundException(`Section "${dto.sectionId}" not found`);
      }
      const inSection = new Set(
        (await this.enrollments.findActiveInSection(section.id)).map(
          (e) => e.studentId,
        ),
      );
      const studentIds = [...new Set(dto.studentIds ?? [])];
      if (studentIds.some((id) => !inSection.has(id))) {
        throw new BadRequestException({
          message: 'Every student must be in the section',
          code: 'DIARY_STUDENT_NOT_IN_SECTION',
        });
      }
      const userId = this.context.current().userId ?? null;
      for (const fileId of dto.fileIds ?? []) {
        const file = await this.files.findById(fileId).catch(() => null);
        if (!file || file.purpose !== 'learning') {
          throw new BadRequestException({
            message: 'Attach files uploaded for the diary',
            code: 'DIARY_FILE_INVALID',
          });
        }
      }
      const author = userId
        ? ((await this.users.activeContacts([userId]))[0]?.name ?? '')
        : '';
      const entry = await this.entries.saveNew({
        sectionId: section.id,
        studentIds,
        category: dto.category,
        title: dto.title.trim(),
        body: dto.body.trim(),
        entryDate: dto.entryDate ?? (await this.settings.today()),
        fileIds: [...new Set(dto.fileIds ?? [])],
        needsSignature: dto.needsSignature ?? true,
        allowReply: dto.allowReply ?? false,
        createdBy: userId,
        authorName: author,
      });
      await this.events.record(DOMAIN_EVENTS.DIARY_POSTED, {
        entryId: entry.id,
        studentIds: studentIds.length ? studentIds : [...inSection],
        title: entry.title,
        author,
        category: entry.category,
      });
      return this.detail(entry.id, null);
    });
  }

  /** Only before any family has signed it. */
  async remove(id: string, scope: DiaryScope) {
    const d = await this.find(id, scope);
    if (d.acks?.length) {
      throw new ConflictException({
        message: 'Families have already seen it',
        code: 'DIARY_ALREADY_SEEN',
      });
    }
    await this.entries.remove(d);
  }

  // --- Families -------------------------------------------------------------

  /** The child's diary, newest first, with the family's seen/reply. */
  async forStudent(studentId: string, sectionId: string) {
    const list = await this.entries.findIn([sectionId], { studentId }, 100);
    const acks = new Map(
      (
        await this.acks.forEntries(
          list.map((d) => d.id),
          studentId,
        )
      ).map((a) => [a.entryId, a]),
    );
    return Promise.all(
      list.map(async (d) => {
        const a = acks.get(d.id);
        return {
          id: d.id,
          category: d.category,
          title: d.title,
          body: d.body,
          entryDate: d.entryDate,
          authorName: d.authorName,
          needsSignature: d.needsSignature,
          allowReply: d.allowReply,
          files: await this.links(d.fileIds),
          seenAt: a?.seenAt ?? null,
          signerName: a?.signerName ?? null,
          reply: a?.reply ?? null,
        };
      }),
    );
  }

  /**
   * Signs the note as seen for the child (once per child; the first
   * signer counts) and saves a reply where replies are allowed. A reply
   * can be added later, and the teacher is told.
   */
  sign(studentId: string, sectionId: string, entryId: string, reply?: string) {
    return this.ds.runInTransaction(async () => {
      const d = await this.entries.findFull(entryId);
      if (
        !d ||
        d.sectionId !== sectionId ||
        (d.studentIds.length && !d.studentIds.includes(studentId))
      ) {
        throw new NotFoundException(`Diary note "${entryId}" not found`);
      }
      const text = reply?.trim() || null;
      if (text && !d.allowReply) {
        throw new BadRequestException({
          message: "This note doesn't take replies",
          code: 'DIARY_REPLY_NOT_ALLOWED',
        });
      }
      const userId = this.context.current().userId!;
      const name = (await this.users.activeContacts([userId]))[0]?.name ?? '';
      const now = new Date();
      const existing = await this.acks.forStudent(entryId, studentId);
      if (existing) {
        if (text) {
          if (existing.reply) {
            throw new ConflictException({
              message: 'Already replied',
              code: 'DIARY_ALREADY_REPLIED',
            });
          }
          await this.acks.patch(existing.id, { reply: text, repliedAt: now });
        }
      } else {
        await this.acks.saveNew({
          entryId,
          studentId,
          userId,
          signerName: name,
          seenAt: now,
          reply: text,
          repliedAt: text ? now : null,
        });
      }
      if (text && d.createdBy) {
        await this.events.record(DOMAIN_EVENTS.DIARY_REPLY, {
          entryId,
          teacherId: d.createdBy,
          studentId,
          title: d.title,
          parent: name,
        });
      }
      return (await this.forStudent(studentId, sectionId)).find(
        (x) => x.id === entryId,
      );
    });
  }
}
