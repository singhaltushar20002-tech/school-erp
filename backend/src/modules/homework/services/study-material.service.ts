import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { ClassSubjectService } from '~/modules/class-curriculum/services/class-subject.service';
import { DOMAIN_EVENTS } from '~/modules/domain-events/domain-events';
import { DomainEventService } from '~/modules/domain-events/domain-event.service';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { FileService, type IncomingFile } from '~/modules/files/file.service';
import { SectionService } from '~/modules/sections/section.service';
import {
  CreateStudyMaterialDto,
  FilterStudyMaterialDto,
} from '../dto/homework.dto';
import { StudyMaterial } from '../entities/study-material.entity';
import { StudyMaterialRepository } from '../repositories/homework.repository';
import {
  allows,
  HomeworkService,
  type HomeworkScope,
} from './homework.service';

/**
 * Study material (worksheets, assignments, test papers, notes) that
 * teachers share with sections for a subject. Same reach as homework: a
 * teacher with assigned scope shares only for subjects they teach there.
 */
@Injectable()
export class StudyMaterialService {
  constructor(
    private readonly materials: StudyMaterialRepository,
    private readonly homework: HomeworkService,
    private readonly sections: SectionService,
    private readonly classSubjects: ClassSubjectService,
    private readonly enrollments: EnrollmentService,
    private readonly files: FileService,
    private readonly events: DomainEventService,
    private readonly context: RequestContext,
  ) {}

  private async view(m: StudyMaterial, withLinks: boolean) {
    const files = withLinks
      ? await this.homework.links(m.fileIds)
      : await this.names(m.fileIds);
    return {
      id: m.id,
      sectionId: m.sectionId,
      sectionName: m.section?.name ?? '',
      className: m.section?.schoolClass?.name ?? '',
      classSubjectId: m.classSubjectId,
      subjectName: m.classSubject?.subject?.name ?? '',
      kind: m.kind,
      title: m.title,
      description: m.description,
      files,
      createdAt: m.createdAt,
    };
  }

  private async names(fileIds: string[]) {
    const out: { fileId: string; name: string; url: null }[] = [];
    for (const fileId of fileIds) {
      const file = await this.files.findById(fileId).catch(() => null);
      if (file) out.push({ fileId, name: file.originalName, url: null });
    }
    return out;
  }

  async list(filter: FilterStudyMaterialDto, scope: HomeworkScope) {
    const sectionIds = filter.sectionId
      ? [filter.sectionId]
      : scope === null
        ? null
        : [...new Set(scope.map((a) => a.sectionId))];
    const rows = (await this.materials.findIn(sectionIds, filter)).filter((m) =>
      allows(scope, m),
    );
    return Promise.all(rows.map((m) => this.view(m, false)));
  }

  async detail(id: string, scope: HomeworkScope) {
    return this.view(await this.find(id, scope), true);
  }

  private async find(id: string, scope: HomeworkScope) {
    const m = await this.materials.findFull(id);
    if (!m || !allows(scope, m)) {
      throw new NotFoundException(`Study material "${id}" not found`);
    }
    return m;
  }

  async upload(file: IncomingFile): Promise<{ fileId: string }> {
    return { fileId: (await this.files.upload(file, 'learning')).id };
  }

  /** One row per section; families of each section are told. */
  async create(dto: CreateStudyMaterialDto, scope: HomeworkScope) {
    const subject = await this.classSubjects.findById(dto.classSubjectId);
    const sectionIds = [...new Set(dto.sectionIds)];
    for (const sectionId of sectionIds) {
      const section = await this.sections.findById(sectionId);
      if (
        section.classId !== subject.classId ||
        section.academicYearId !== subject.academicYearId
      ) {
        throw new BadRequestException({
          message: "That subject isn't taught in every chosen section",
          code: 'HOMEWORK_SUBJECT_MISMATCH',
        });
      }
      if (!allows(scope, { sectionId, classSubjectId: dto.classSubjectId })) {
        throw new NotFoundException('Subject not found');
      }
    }
    const userId = this.context.current().userId ?? null;
    for (const id of dto.fileIds) {
      const file = await this.files.findById(id);
      if (file.purpose !== 'learning') {
        throw new BadRequestException({
          message: 'Upload the file again',
          code: 'MATERIAL_FILE_INVALID',
        });
      }
    }
    const created: StudyMaterial[] = [];
    for (const sectionId of sectionIds) {
      const m = await this.materials.saveNew({
        sectionId,
        classSubjectId: dto.classSubjectId,
        kind: dto.kind,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        fileIds: [...new Set(dto.fileIds)],
        createdBy: userId,
      });
      created.push(m);
      await this.events.record(DOMAIN_EVENTS.MATERIAL_POSTED, {
        materialId: m.id,
        studentIds: (await this.enrollments.findActiveInSection(sectionId)).map(
          (e) => e.studentId,
        ),
        title: m.title,
        subject: subject.subject?.name ?? '',
        kind: m.kind,
      });
    }
    return Promise.all(
      created.map(async (m) =>
        this.view((await this.materials.findFull(m.id))!, false),
      ),
    );
  }

  async remove(id: string, scope: HomeworkScope) {
    await this.materials.remove(await this.find(id, scope));
  }

  /** A section's material for the family portal, with download links. */
  async forSection(sectionId: string, classSubjectId?: string) {
    const rows = await this.materials.findIn([sectionId], { classSubjectId });
    return Promise.all(rows.map((m) => this.view(m, true)));
  }
}
