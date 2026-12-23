import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RbacModule } from '~/modules/rbac/rbac.module';
import { Organization } from '~/modules/organizations/entities/organization.entity';
import { SettingsModule } from '~/modules/settings/settings.module';
import { UserModule } from '~/modules/users/user.module';
import {
  CommunicationController,
  NotificationController,
} from './controllers/notification.controller';
import { EmailDeliveryJob } from './email-delivery.job';
import { PushDeliveryJob } from './push-delivery.job';
import { PushSender } from './push-sender';
import {
  DeliveryLogRepository,
  NotificationRepository,
  NotificationTemplateRepository,
} from './repositories/notification.repositories';
import { PushDeviceRepository } from './repositories/push-device.repository';
import { NotificationService } from './services/notification.service';

/**
 * Notifications (PRD 6.13 Phase 1a): in-app rows, emails through a retried
 * job, mobile push through Expo, per-school templates and the
 * communication log.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Organization]),
    RbacModule,
    UserModule,
    SettingsModule,
  ],
  controllers: [NotificationController, CommunicationController],
  providers: [
    NotificationRepository,
    NotificationTemplateRepository,
    DeliveryLogRepository,
    PushDeviceRepository,
    NotificationService,
    EmailDeliveryJob,
    PushDeliveryJob,
    PushSender,
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
