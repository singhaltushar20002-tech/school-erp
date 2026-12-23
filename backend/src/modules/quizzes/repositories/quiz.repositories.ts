import { Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import {
  Quiz,
  QuizAttempt,
  QuizQuestion,
  QuizStatus,
} from '../entities/quiz.entity';

@Injectable()
export class QuizRepository extends BaseTenantRepository<Quiz> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Quiz, 'Quiz');
  }

  /** Newest first; quizzes given to any of these sections (null = all). */
  async findForSections(
    sectionIds: string[] | null,
    onlyPublished = false,
  ): Promise<Quiz[]> {
    const qb = this.repo
      .createQueryBuilder('q')
      .leftJoinAndSelect('q.classSubject', 'cs')
      .leftJoinAndSelect('cs.subject', 'sub')
      .leftJoinAndSelect('cs.schoolClass', 'cls')
      .where('q.orgId = :orgId', { orgId: this.orgId })
      .orderBy('q.createdAt', 'DESC')
      .take(300);
    if (sectionIds) {
      qb.andWhere('q.sectionIds && CAST(:ids AS uuid[])', { ids: sectionIds });
    }
    if (onlyPublished) {
      qb.andWhere('q.status = :s', { s: QuizStatus.PUBLISHED });
    }
    return qb.getMany();
  }

  findFull(id: string): Promise<Quiz | null> {
    return this.repo.findOne({
      where: { id },
      relations: {
        classSubject: { subject: true, schoolClass: true },
        questions: true,
      },
      order: { questions: { position: 'ASC' } },
    });
  }

  async patch(id: string, patch: Partial<Quiz>): Promise<void> {
    await this.repo.update({ id }, patch);
  }
}

@Injectable()
export class QuizQuestionRepository extends BaseTenantRepository<QuizQuestion> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, QuizQuestion, 'QuizQuestion');
  }

  async replaceFor(
    quizId: string,
    rows: Omit<QuizQuestion, 'id' | 'orgId' | 'quizId' | 'quiz' | 'org'>[],
  ): Promise<void> {
    await this.repo.delete({ quizId });
    if (rows.length) {
      await this.repo.insert(rows.map((r) => ({ ...r, quizId })));
    }
  }
}

@Injectable()
export class QuizAttemptRepository extends BaseTenantRepository<QuizAttempt> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, QuizAttempt, 'QuizAttempt');
  }

  /** The attempt, row-locked for the rest of the transaction. */
  lock(id: string): Promise<QuizAttempt | null> {
    return this.repo
      .createQueryBuilder('a')
      .where('a.orgId = :orgId AND a.id = :id', { orgId: this.orgId, id })
      .setLock('pessimistic_write')
      .getOne();
  }

  forQuizzes(quizIds: string[], enrollmentId?: string): Promise<QuizAttempt[]> {
    if (!quizIds.length) return Promise.resolve([]);
    return this.repo.find({
      where: { quizId: In(quizIds), enrollmentId },
    });
  }

  async patch(id: string, patch: Partial<QuizAttempt>): Promise<void> {
    await this.repo.update({ id }, patch);
  }
}
