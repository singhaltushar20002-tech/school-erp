import { Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { PushDevice } from '../entities/push-device.entity';

@Injectable()
export class PushDeviceRepository extends BaseTenantRepository<PushDevice> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, PushDevice, 'PushDevice');
  }

  /** Register (or move to this user) a phone's token. */
  async register(userId: string, token: string, platform: string) {
    const existing = await this.repo.findOne({ where: { token } });
    if (existing) {
      await this.repo.update(
        { id: existing.id },
        { userId, platform, lastSeenAt: new Date() },
      );
      return;
    }
    await this.repo.save(this.repo.create({ userId, token, platform }));
  }

  async forget(userId: string, token: string): Promise<void> {
    await this.repo.delete({ userId, token });
  }

  forUsers(userIds: string[]): Promise<PushDevice[]> {
    if (!userIds.length) return Promise.resolve([]);
    return this.repo.find({ where: { userId: In(userIds) } });
  }

  async removeTokens(tokens: string[]): Promise<void> {
    if (tokens.length) await this.repo.delete({ token: In(tokens) });
  }
}
