import { Module } from '@nestjs/common';
import { RbacModule } from '~/modules/rbac/rbac.module';
import { AcademicYearModule } from '~/modules/academic-years/academic-year.module';
import { AccessScopeModule } from '~/modules/access-scope/access-scope.module';
import { ClassCurriculumModule } from '~/modules/class-curriculum/class-curriculum.module';
import { EnrollmentModule } from '~/modules/enrollments/enrollment.module';
import { FileModule } from '~/modules/files/file.module';
import { SectionModule } from '~/modules/sections/section.module';
import { SettingsModule } from '~/modules/settings/settings.module';
import { DomainEventModule } from '~/modules/domain-events/domain-event.module';
import { HomeworkController } from './controllers/homework.controller';
import { StudyMaterialController } from './controllers/study-material.controller';
import {
  HomeworkRepository,
  HomeworkSubmissionRepository,
  StudyMaterialRepository,
} from './repositories/homework.repository';
import { HomeworkService } from './services/homework.service';
import { StudyMaterialService } from './services/study-material.service';

@Module({
  imports: [
    RbacModule,
    AcademicYearModule,
    AccessScopeModule,
    ClassCurriculumModule,
    EnrollmentModule,
    FileModule,
    SectionModule,
    SettingsModule,
    DomainEventModule,
  ],
  controllers: [HomeworkController, StudyMaterialController],
  providers: [
    HomeworkRepository,
    HomeworkSubmissionRepository,
    HomeworkService,
    StudyMaterialRepository,
    StudyMaterialService,
  ],
  exports: [HomeworkService, StudyMaterialService],
})
export class HomeworkModule {}
