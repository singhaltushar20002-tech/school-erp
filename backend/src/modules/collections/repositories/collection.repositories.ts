import { Inject, Injectable } from '@nestjs/common';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import {
  Collection,
  CollectionMember,
  CollectionMemberStatus,
} from '../entities/collection.entity';

@Injectable()
export class CollectionRepository extends BaseTenantRepository<Collection> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Collection, 'Collection');
  }

  /** The collection, row-locked for the rest of the transaction. */
  lock(id: string): Promise<Collection | null> {
    return this.repo
      .createQueryBuilder('c')
      .where('c.orgId = :orgId AND c.id = :id', { orgId: this.orgId, id })
      .setLock('pessimistic_write')
      .getOne();
  }

  async patch(id: string, patch: Partial<Collection>): Promise<void> {
    await this.repo.update({ id }, patch);
  }
}

@Injectable()
export class CollectionMemberRepository extends BaseTenantRepository<CollectionMember> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, CollectionMember, 'CollectionMember');
  }

  async patch(id: string, patch: Partial<CollectionMember>): Promise<void> {
    await this.repo.update({ id }, patch);
  }

  /** Member counts per collection and status. */
  async counts(
    collectionIds: string[],
  ): Promise<
    { collectionId: string; status: CollectionMemberStatus; n: number }[]
  > {
    if (!collectionIds.length) return [];
    const rows = await this.repo
      .createQueryBuilder('m')
      .select('m.collectionId', 'collectionId')
      .addSelect('m.status', 'status')
      .addSelect('COUNT(*)::int', 'n')
      .where('m.orgId = :orgId', { orgId: this.orgId })
      .andWhere('m.collectionId IN (:...collectionIds)', { collectionIds })
      .groupBy('m.collectionId')
      .addGroupBy('m.status')
      .getRawMany<{
        collectionId: string;
        status: CollectionMemberStatus;
        n: number;
      }>();
    return rows;
  }
}
