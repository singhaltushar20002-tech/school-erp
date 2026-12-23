import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { addDays } from '~/shared/dates/local-date';
import { RequestContext } from '~/shared/request-context/request-context.service';
import type { SubjectAssignmentRef } from '~/modules/teaching/services/teaching.service';
import { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import { ClassSubjectService } from '~/modules/class-curriculum/services/class-subject.service';
import { DOMAIN_EVENTS } from '~/modules/domain-events/domain-events';
import { DomainEventService } from '~/modules/domain-events/domain-event.service';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { FileService, type IncomingFile } from '~/modules/files/file.service';
import { SectionService } from '~/modules/sections/section.service';
import { SettingsService } from '~/modules/settings/services/settings.service';
import {
  CreateHomeworkDto,
  HandInDto,
  ReviewSubmissionDto,
} from '../dto/homework.dto';
import { Homework } from '../entities/homework.entity';
import {
  HomeworkSubmission,
  SubmissionSource,
} from '../entities/homework-submission.entity';
import {
  HomeworkRepository,
  HomeworkSubmissionRepository,
} from '../repositories/homework.repository';

/** Which homework the caller may see or set (null = every one). */
export type HomeworkScope = SubjectAssignmentRef[] | null;

export const allows = (
  scope: HomeworkScope,
  h: Pick<Homework, 'sectionId' | 'classSubjectId'>,
) =>
  scope === null ||
  scope.some(
    (a) => a.sectionId === h.sectionId && a.classSubjectId === h.classSubjectId,
  );

/**
 * Homework (set by subject teachers for a section, with an optional
 * attachment) and who has handed it in; parents see their child's in the
 * portal.
 */
@Injectable()
export class HomeworkService {
  constructor(
    private readonly homework: HomeworkRepository,
    private readonly submissions: HomeworkSubmissionRepository,
    private readonly sections: SectionService,
    private readonly classSubjects: ClassSubjectService,
    private readonly enrollments: EnrollmentService,
    private readonly files: FileService,
    private readonly settings: SettingsService,
    private readonly academicYears: AcademicYearService,
    private readonly events: DomainEventService,
    private readonly context: RequestContext,
  ) {}

  private view(h: Homework, students?: number) {
    return {
      id: h.id,
      sectionId: h.sectionId,
      sectionName: h.section?.name ?? '',
      classId: h.section?.classId ?? null,
      className: h.section?.schoolClass?.name ?? '',
      classSubjectId: h.classSubjectId,
      subjectName: h.classSubject?.subject?.name ?? '',
      title: h.title,
      description: h.description,
      assignedOn: h.assignedOn,
      dueDate: h.dueDate,
      attachments: h.attachmentFileIds.length,
      submitted: h.submissions?.length ?? 0,
      students: students ?? null,
      createdAt: h.createdAt,
    };
  }

  async list(
    sectionId: string | undefined,
    from: string | undefined,
    scope: HomeworkScope,
  ) {
    const since = from ?? addDays(await this.settings.today(), -14);
    const sectionIds = sectionId
      ? [sectionId]
      : scope === null
        ? null
        : [...new Set(scope.map((a) => a.sectionId))];
    const rows = (await this.homework.findDueSince(since, sectionIds)).filter(
      (h) => allows(scope, h),
    );
    const counts = new Map<string, number>();
    for (const id of new Set(rows.map((h) => h.sectionId))) {
      counts.set(id, (await this.enrollments.findActiveInSection(id)).length);
    }
    return rows.map((h) => this.view(h, counts.get(h.sectionId)));
  }

  /** The sections and subjects the caller may set homework for. */
  async options(scope: HomeworkScope) {
    const section = scope?.[0]
      ? await this.sections.findById(scope[0].sectionId)
      : null;
    const yearId =
      section?.academicYearId ??
      (await this.academicYears.findCurrent())?.id ??
      null;
    if (!yearId) return [];
    return (await this.homework.sectionSubjects(yearId)).filter((o) =>
      allows(scope, o),
    );
  }

  private async find(id: string, scope: HomeworkScope): Promise<Homework> {
    const h = await this.homework.findFull(id);
    if (!h || !allows(scope, h)) {
      throw new NotFoundException(`Homework "${id}" not found`);
    }
    return h;
  }

  /** The homework with every student of the section and who handed it in. */
  async detail(id: string, scope: HomeworkScope) {
    const h = await this.find(id, scope);
    const students = await this.enrollments.findActiveInSection(h.sectionId);
    const byEnrollment = new Map(
      (h.submissions ?? []).map((s) => [s.enrollmentId, s]),
    );
    return {
      ...this.view(h, students.length),
      attachmentLinks: await this.attachmentLinks(h),
      roster: await Promise.all(
        students.map(async (e) => {
          const sub = byEnrollment.get(e.id);
          return {
            enrollmentId: e.id,
            rollNo: e.rollNo,
            name: e.student?.fullName ?? '',
            submitted: !!sub,
            submission: sub ? await this.submissionView(sub) : null,
          };
        }),
      ),
    };
  }

  /** What a hand-in looks like to the teacher and the family. */
  private async submissionView(sub: HomeworkSubmission) {
    return {
      source: sub.source,
      handedInAt: sub.markedAt,
      late: sub.late,
      note: sub.note,
      files: await this.links(sub.fileIds),
      feedback: sub.feedback,
      grade: sub.grade,
      checkedAt: sub.checkedAt,
    };
  }

  private attachmentLinks(h: Homework) {
    return this.links(h.attachmentFileIds);
  }

  /** Signed download links (call only after checking access). */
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

  async create(dto: CreateHomeworkDto) {
    const section = await this.sections.findById(dto.sectionId);
    const subject = await this.classSubjects.findById(dto.classSubjectId);
    if (
      subject.classId !== section.classId ||
      subject.academicYearId !== section.academicYearId
    ) {
      throw new BadRequestException({
        message: "That subject isn't taught in this section",
        code: 'HOMEWORK_SUBJECT_MISMATCH',
      });
    }
    const today = await this.settings.today();
    if (dto.dueDate < today) {
      throw new BadRequestException({
        message: 'The due date has already passed',
        code: 'HOMEWORK_DUE_PAST',
      });
    }
    for (const id of dto.attachmentFileIds ?? []) await this.files.findById(id);
    const saved = await this.homework.saveNew({
      sectionId: dto.sectionId,
      classSubjectId: dto.classSubjectId,
      title: dto.title.trim(),
      description: dto.description?.trim() || null,
      assignedOn: today,
      dueDate: dto.dueDate,
      attachmentFileIds: dto.attachmentFileIds ?? [],
      createdBy: this.context.current().userId ?? null,
    });
    await this.events.record(DOMAIN_EVENTS.HOMEWORK_SET, {
      homeworkId: saved.id,
      studentIds: (
        await this.enrollments.findActiveInSection(dto.sectionId)
      ).map((e) => e.studentId),
      title: saved.title,
      subject: subject.subject?.name ?? '',
      dueDate: saved.dueDate,
    });
    return this.detail(saved.id, null);
  }

  async setSubmissions(
    id: string,
    enrollmentIds: string[],
    scope: HomeworkScope,
  ) {
    const h = await this.find(id, scope);
    const students = new Set(
      (await this.enrollments.findActiveInSection(h.sectionId)).map(
        (e) => e.id,
      ),
    );
    await this.submissions.replaceFor(
      id,
      [...new Set(enrollmentIds)].filter((e) => students.has(e)),
      this.context.current().userId ?? null,
    );
    return this.detail(id, scope);
  }

  async remove(id: string, scope: HomeworkScope) {
    const h = await this.find(id, scope);
    await this.homework.remove(h);
  }

  async uploadAttachment(file: IncomingFile): Promise<{ fileId: string }> {
    return { fileId: (await this.files.upload(file, 'learning')).id };
  }

  /** The teacher's comments (and grade) on a student's hand-in. */
  async review(
    id: string,
    enrollmentId: string,
    dto: ReviewSubmissionDto,
    scope: HomeworkScope,
  ) {
    const h = await this.find(id, scope);
    const sub = await this.submissions.forStudent(id, enrollmentId);
    if (!sub) {
      throw new NotFoundException({
        message: 'This student has not handed it in',
        code: 'HOMEWORK_NOT_HANDED_IN',
      });
    }
    await this.submissions.patch(sub.id, {
      feedback: dto.feedback?.trim() || null,
      grade: dto.grade?.trim() || null,
      checkedBy: this.context.current().userId ?? null,
      checkedAt: new Date(),
    });
    const enrollment = (await this.enrollments.findByIds([enrollmentId]))[0];
    if (enrollment) {
      await this.events.record(DOMAIN_EVENTS.HOMEWORK_CHECKED, {
        homeworkId: id,
        studentId: enrollment.studentId,
        title: h.title,
        grade: dto.grade?.trim() || '',
      });
    }
    return this.detail(id, scope);
  }

  /** A file of a student's work (portal; checked when handed in). */
  async uploadWork(file: IncomingFile): Promise<{ fileId: string }> {
    return { fileId: (await this.files.upload(file, 'homework_work')).id };
  }

  /**
   * The student hands the homework in online (from the portal). Allowed
   * after the due date too (marked late), and again until the teacher has
   * checked it. Only files this user uploaded for homework can be used.
   */
  async handIn(
    enrollmentId: string,
    sectionId: string,
    homeworkId: string,
    dto: HandInDto,
  ) {
    const h = await this.homework.findFull(homeworkId);
    if (!h || h.sectionId !== sectionId) {
      throw new NotFoundException(`Homework "${homeworkId}" not found`);
    }
    const fileIds = [...new Set(dto.fileIds ?? [])];
    const note = dto.note?.trim() || null;
    if (!fileIds.length && !note) {
      throw new BadRequestException({
        message: 'Add a file or a note',
        code: 'HOMEWORK_EMPTY_HAND_IN',
      });
    }
    const userId = this.context.current().userId ?? null;
    for (const id of fileIds) {
      const file = await this.files.findById(id);
      if (file.purpose !== 'homework_work' || file.uploadedBy !== userId) {
        throw new BadRequestException({
          message: 'Upload the file again',
          code: 'HOMEWORK_FILE_NOT_YOURS',
        });
      }
    }
    const existing = await this.submissions.forStudent(
      homeworkId,
      enrollmentId,
    );
    if (existing?.checkedAt) {
      throw new ConflictException({
        message: 'The teacher has already checked this',
        code: 'HOMEWORK_ALREADY_CHECKED',
      });
    }
    const late = (await this.settings.today()) > h.dueDate;
    const patch = {
      source: SubmissionSource.ONLINE,
      fileIds,
      note,
      late,
      markedBy: userId,
      markedAt: new Date(),
    };
    if (existing) await this.submissions.patch(existing.id, patch);
    else {
      await this.submissions.saveNew({
        homeworkId,
        enrollmentId,
        feedback: null,
        grade: null,
        checkedBy: null,
        checkedAt: null,
        ...patch,
      });
    }
    return (await this.forEnrollment(enrollmentId, sectionId)).find(
      (x) => x.id === homeworkId,
    )!;
  }

  /** A student's homework: the last two weeks and everything still due. */
  async forEnrollment(enrollmentId: string, sectionId: string) {
    const since = addDays(await this.settings.today(), -14);
    const rows = await this.homework.findDueSince(since, [sectionId]);
    return Promise.all(
      rows.map(async (h) => {
        const mine = (h.submissions ?? []).find(
          (s) => s.enrollmentId === enrollmentId,
        );
        return {
          ...this.view(h),
          handedIn: !!mine,
          submission: mine ? await this.submissionView(mine) : null,
          attachmentLinks: await this.attachmentLinks(h),
        };
      }),
    );
  }
}
