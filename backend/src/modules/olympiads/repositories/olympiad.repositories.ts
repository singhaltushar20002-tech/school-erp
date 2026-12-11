import { Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import {
  Olympiad,
  OlympiadRegistration,
  OlympiadStatus,
} from '../entities/olympiad.entity';

@Injectable()
export class OlympiadRepository extends BaseTenantRepository<Olympiad> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Olympiad, 'Olympiad');
  }

  /**
   * Newest exam first. `sectionIds` (null = all) keeps those for any of
   * these sections; `statuses` filters by status.
   */
  findIn(
    sectionIds: string[] | null,
    statuses?: OlympiadStatus[],
  ): Promise<Olympiad[]> {
    const qb = this.repo
      .createQueryBuilder('o')
      .where('o.orgId = :orgId', { orgId: this.orgId })
      .orderBy('o.examDate', 'DESC')
      .addOrderBy('o.createdAt', 'DESC')
      .take(200);
    if (sectionIds) {
      qb.andWhere('o.sectionIds && CAST(:ids AS uuid[])', {
        ids: sectionIds,
      });
    }
    if (statuses?.length) qb.andWhere('o.status IN (:...st)', { st: statuses });
    return qb.getMany();
  }

  /** Row-locked for the rest of the transaction. */
  lock(id: string): Promise<Olympiad | null> {
    return this.repo
      .createQueryBuilder('o')
      .where('o.orgId = :orgId AND o.id = :id', { orgId: this.orgId, id })
      .setLock('pessimistic_write')
      .getOne();
  }

  async patch(id: string, data: Partial<Olympiad>): Promise<void> {
    await this.repo.update({ id }, data);
  }
}

@Injectable()
export class OlympiadRegistrationRepository extends BaseTenantRepository<OlympiadRegistration> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, OlympiadRegistration, 'OlympiadRegistration');
  }

  /** With the student and the bill. */
  forOlympiad(olympiadId: string): Promise<OlympiadRegistration[]> {
    return this.repo.find({
      where: { olympiadId },
      relations: { student: true, invoice: true },
    });
  }

  forOlympiads(ids: string[]): Promise<OlympiadRegistration[]> {
    if (!ids.length) return Promise.resolve([]);
    return this.repo.find({
      where: { olympiadId: In(ids) },
      relations: { invoice: true },
    });
  }

  forStudent(studentId: string): Promise<OlympiadRegistration[]> {
    return this.repo.find({
      where: { studentId },
      relations: { invoice: true },
    });
  }

  findOneFor(
    olympiadId: string,
    studentId: string,
  ): Promise<OlympiadRegistration | null> {
    return this.repo.findOne({
      where: { olympiadId, studentId },
      relations: { invoice: true },
    });
  }

  async patch(id: string, data: Partial<OlympiadRegistration>) {
    await this.repo.update({ id }, data);
  }
}
