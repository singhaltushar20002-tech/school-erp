import { Module } from '@nestjs/common';
import { AcademicYearModule } from '~/modules/academic-years/academic-year.module';
import { DomainEventModule } from '~/modules/domain-events/domain-event.module';
import { EnrollmentModule } from '~/modules/enrollments/enrollment.module';
import { FeeModule } from '~/modules/fees/fee.module';
import { PlanModule } from '~/modules/plans/plan.module';
import { PortalModule } from '~/modules/portal/portal.module';
import { RbacModule } from '~/modules/rbac/rbac.module';
import { SettingsModule } from '~/modules/settings/settings.module';
import { StudentModule } from '~/modules/students/student.module';
import { CanteenController } from './controllers/canteen.controller';
import { PortalWalletController } from './controllers/portal-wallet.controller';
import {
  CanteenItemRepository,
  WalletRepository,
  WalletTransactionRepository,
} from './repositories/canteen.repositories';
import { WalletService } from './services/wallet.service';

/** Canteen wallets: top-ups, the counter, spending alerts (Phase 3). */
@Module({
  imports: [
    RbacModule,
    PlanModule,
    FeeModule,
    StudentModule,
    EnrollmentModule,
    AcademicYearModule,
    SettingsModule,
    DomainEventModule,
    PortalModule,
  ],
  controllers: [CanteenController, PortalWalletController],
  providers: [
    WalletRepository,
    WalletTransactionRepository,
    CanteenItemRepository,
    WalletService,
  ],
  exports: [WalletService],
})
export class CanteenModule {}
