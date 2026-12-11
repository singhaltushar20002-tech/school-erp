import { Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { DiaryAck, DiaryCategory, DiaryEntry } from '../entities/diary.entity';

@Injectable()
export class DiaryEntryRepository extends BaseTenantRepository<DiaryEntry> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, DiaryEntry, 'DiaryEntry');
  }

  /**
   * Newest first, in these sections (null = all). With `studentId`, only
   * entries for the whole section or naming that student.
   */
  findIn(
    sectionIds: string[] | null,
    filter: { category?: DiaryCategory; studentId?: string } = {},
    take = 200,
  ): Promise<DiaryEntry[]> {
    const qb = this.repo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.section', 's')
      .leftJoinAndSelect('s.schoolClass', 'c')
      .leftJoinAndSelect('d.acks', 'a')
      .where('d.orgId = :orgId', { orgId: this.orgId })
      .orderBy('d.entryDate', 'DESC')
      .addOrderBy('d.createdAt', 'DESC')
      .take(take);
    if (sectionIds)
      qb.andWhere('d.sectionId IN (:...ids)', {
        ids: sectionIds.length
          ? sectionIds
          : ['00000000-0000-0000-0000-000000000000'],
      });
    if (filter.category)
      qb.andWhere('d.category = :cat', { cat: filter.category });
    if (filter.studentId) {
      qb.andWhere("(d.studentIds = '{}' OR :sid = ANY(d.studentIds))", {
        sid: filter.studentId,
      });
    }
    return qb.getMany();
  }

  findFull(id: string): Promise<DiaryEntry | null> {
    return this.repo.findOne({
      where: { id },
      relations: { section: { schoolClass: true }, acks: true },
    });
  }
}

@Injectable()
export class DiaryAckRepository extends BaseTenantRepository<DiaryAck> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, DiaryAck, 'DiaryAck');
  }

  forStudent(entryId: string, studentId: string): Promise<DiaryAck | null> {
    return this.repo.findOne({ where: { entryId, studentId } });
  }

  forEntries(entryIds: string[], studentId: string): Promise<DiaryAck[]> {
    if (!entryIds.length) return Promise.resolve([]);
    return this.repo.find({ where: { entryId: In(entryIds), studentId } });
  }

  async patch(id: string, patch: Partial<DiaryAck>): Promise<void> {
    await this.repo.update({ id }, patch);
  }
}
