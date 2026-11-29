import { Module } from '@nestjs/common';
import { AcademicYearModule } from '~/modules/academic-years/academic-year.module';
import { DomainEventModule } from '~/modules/domain-events/domain-event.module';
import { EnrollmentModule } from '~/modules/enrollments/enrollment.module';
import { FeeModule } from '~/modules/fees/fee.module';
import { PlanModule } from '~/modules/plans/plan.module';
import { PortalModule } from '~/modules/portal/portal.module';
import { RbacModule } from '~/modules/rbac/rbac.module';
import { SectionModule } from '~/modules/sections/section.module';
import {
  CollectionMemberRepository,
  CollectionRepository,
} from './repositories/collection.repositories';
import { CollectionService } from './services/collection.service';
import { CollectionController } from './controllers/collection.controller';
import { PortalCollectionController } from './controllers/portal-collection.controller';

/** Trips, events and activities billed beyond the regular fee (Phase 2). */
@Module({
  imports: [
    RbacModule,
    PlanModule,
    FeeModule,
    EnrollmentModule,
    SectionModule,
    AcademicYearModule,
    DomainEventModule,
    PortalModule,
  ],
  controllers: [CollectionController, PortalCollectionController],
  providers: [
    CollectionRepository,
    CollectionMemberRepository,
    CollectionService,
  ],
})
export class CollectionModule {}
