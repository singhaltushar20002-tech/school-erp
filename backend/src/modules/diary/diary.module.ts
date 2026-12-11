import { Module } from '@nestjs/common';
import { AcademicYearModule } from '~/modules/academic-years/academic-year.module';
import { AccessScopeModule } from '~/modules/access-scope/access-scope.module';
import { DomainEventModule } from '~/modules/domain-events/domain-event.module';
import { EnrollmentModule } from '~/modules/enrollments/enrollment.module';
import { FileModule } from '~/modules/files/file.module';
import { PortalModule } from '~/modules/portal/portal.module';
import { RbacModule } from '~/modules/rbac/rbac.module';
import { SectionModule } from '~/modules/sections/section.module';
import { SettingsModule } from '~/modules/settings/settings.module';
import { UserModule } from '~/modules/users/user.module';
import { DiaryController } from './controllers/diary.controller';
import { PortalDiaryController } from './controllers/portal-diary.controller';
import {
  DiaryAckRepository,
  DiaryEntryRepository,
} from './repositories/diary.repositories';
import { DiaryService } from './services/diary.service';

/** The school diary (learning, Phase C). */
@Module({
  imports: [
    RbacModule,
    AcademicYearModule,
    AccessScopeModule,
    DomainEventModule,
    EnrollmentModule,
    FileModule,
    PortalModule,
    SectionModule,
    SettingsModule,
    UserModule,
  ],
  controllers: [DiaryController, PortalDiaryController],
  providers: [DiaryEntryRepository, DiaryAckRepository, DiaryService],
})
export class DiaryModule {}
