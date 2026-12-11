import { Module } from '@nestjs/common';
import { AcademicYearModule } from '~/modules/academic-years/academic-year.module';
import { AccessScopeModule } from '~/modules/access-scope/access-scope.module';
import { DomainEventModule } from '~/modules/domain-events/domain-event.module';
import { EnrollmentModule } from '~/modules/enrollments/enrollment.module';
import { FeeModule } from '~/modules/fees/fee.module';
import { FileModule } from '~/modules/files/file.module';
import { PortalModule } from '~/modules/portal/portal.module';
import { RbacModule } from '~/modules/rbac/rbac.module';
import { SectionModule } from '~/modules/sections/section.module';
import { SettingsModule } from '~/modules/settings/settings.module';
import { OlympiadController } from './controllers/olympiad.controller';
import { PortalOlympiadController } from './controllers/portal-olympiad.controller';
import {
  OlympiadRegistrationRepository,
  OlympiadRepository,
} from './repositories/olympiad.repositories';
import { OlympiadPaymentListener } from './services/olympiad-payment.listener';
import { OlympiadService } from './services/olympiad.service';

/** Olympiads and competitive exams, with registration and fees (Phase D). */
@Module({
  imports: [
    RbacModule,
    AcademicYearModule,
    AccessScopeModule,
    DomainEventModule,
    EnrollmentModule,
    FeeModule,
    FileModule,
    PortalModule,
    SectionModule,
    SettingsModule,
  ],
  controllers: [OlympiadController, PortalOlympiadController],
  providers: [
    OlympiadRepository,
    OlympiadRegistrationRepository,
    OlympiadService,
    OlympiadPaymentListener,
  ],
})
export class OlympiadModule {}
