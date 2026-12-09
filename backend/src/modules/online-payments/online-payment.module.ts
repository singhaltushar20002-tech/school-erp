import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CanteenModule } from '~/modules/canteen/canteen.module';
import { FeeModule } from '~/modules/fees/fee.module';
import { PlanModule } from '~/modules/plans/plan.module';
import { PortalModule } from '~/modules/portal/portal.module';
import { RbacModule } from '~/modules/rbac/rbac.module';
import { SettingsModule } from '~/modules/settings/settings.module';
import { StudentModule } from '~/modules/students/student.module';
import { OnlinePaymentController } from './controllers/online-payment.controller';
import { PaymentWebhookController } from './controllers/payment-webhook.controller';
import { PortalPaymentController } from './controllers/portal-payment.controller';
import { PaymentOrder } from './entities/payment-order.entity';
import { GatewayRegistry } from './gateways/gateway.registry';
import { PaymentOrderRepository } from './repositories/payment-order.repository';
import { OnlinePaymentService } from './services/online-payment.service';
import { PaymentWebhookService } from './services/payment-webhook.service';

/**
 * Online payments through a gateway (doc/online-payments.md): orders,
 * checkout verification, webhooks. Phase 1 pays fee invoices.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentOrder]),
    RbacModule,
    FeeModule,
    CanteenModule,
    PlanModule,
    PortalModule,
    SettingsModule,
    StudentModule,
  ],
  controllers: [
    PortalPaymentController,
    OnlinePaymentController,
    PaymentWebhookController,
  ],
  providers: [
    GatewayRegistry,
    PaymentOrderRepository,
    OnlinePaymentService,
    PaymentWebhookService,
  ],
})
export class OnlinePaymentModule {}
