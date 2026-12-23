import { Injectable } from '@nestjs/common';
import { JobHandler, QUEUES } from '~/shared/queue';
import type { JobPayload } from '~/shared/queue';
import { TenantJobRunner } from '~/tenancy/tenant-job.runner';
import { PushSender, type PushMessage } from './push-sender';
import { DeliveryLogRepository } from './repositories/notification.repositories';
import { PushDeviceRepository } from './repositories/push-device.repository';
import { PUSH_DELIVERY_JOB } from './services/notification.service';

export interface PushItem {
  userId: string;
  title: string;
  body: string;
  link: string | null;
  type: string;
  data: Record<string, unknown>;
}

/**
 * Sends one notification to every phone its recipients signed in on, and
 * logs each phone's outcome (`delivery_logs`, channel `push`). Phones
 * Expo no longer knows are forgotten. Pushes are not retried: a late
 * "fees due" alert is worse than none, and the in-app row is there anyway.
 */
@Injectable()
export class PushDeliveryJob {
  constructor(
    private readonly runner: TenantJobRunner,
    private readonly sender: PushSender,
  ) {}

  @JobHandler(QUEUES.notifications, PUSH_DELIVERY_JOB)
  async handle(payload: JobPayload<{ items: PushItem[] }>) {
    await this.runner.run(payload.orgId!, async (resolve) => {
      const devices = await resolve(PushDeviceRepository);
      const logs = await resolve(DeliveryLogRepository);
      const byUser = new Map(payload.data.items.map((i) => [i.userId, i]));
      const phones = await devices.forUsers([...byUser.keys()]);
      if (!phones.length) return;

      const messages: PushMessage[] = phones.map((p) => {
        const item = byUser.get(p.userId)!;
        return {
          to: p.token,
          title: item.title,
          body:
            item.body.length > 240 ? `${item.body.slice(0, 237)}…` : item.body,
          data: { ...item.data, type: item.type, link: item.link },
        };
      });

      let tickets: Awaited<ReturnType<PushSender['send']>>;
      let failure: string | null = null;
      try {
        tickets = await this.sender.send(messages);
      } catch (err) {
        failure = String((err as Error).message ?? err).slice(0, 1000);
        tickets = messages.map(() => ({
          status: 'error' as const,
          message: failure!,
        }));
      }

      const gone = phones
        .filter((_, i) => {
          const t = tickets[i];
          return (
            t.status === 'error' && t.details?.error === 'DeviceNotRegistered'
          );
        })
        .map((p) => p.token);
      await devices.removeTokens(gone);

      await logs.insertMany(
        phones.map((p, i) => {
          const t = tickets[i];
          const item = byUser.get(p.userId)!;
          return {
            channel: 'push',
            userId: p.userId,
            recipient: p.platform,
            templateKey: item.type,
            subject: item.title.slice(0, 200),
            body: null,
            link: item.link,
            status: t.status === 'ok' ? 'sent' : 'failed',
            providerMessageId: t.status === 'ok' ? t.id : null,
            error:
              t.status === 'ok'
                ? null
                : (t.details?.error ?? t.message).slice(0, 1000),
            attempts: 1,
            sentAt: t.status === 'ok' ? new Date() : null,
          };
        }),
      );
    });
  }
}
