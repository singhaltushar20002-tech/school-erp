import { Module } from '@nestjs/common';
import { AccessScopeModule } from '~/modules/access-scope/access-scope.module';
import { ClassCurriculumModule } from '~/modules/class-curriculum/class-curriculum.module';
import { DomainEventModule } from '~/modules/domain-events/domain-event.module';
import { EnrollmentModule } from '~/modules/enrollments/enrollment.module';
import { PortalModule } from '~/modules/portal/portal.module';
import { RbacModule } from '~/modules/rbac/rbac.module';
import { SectionModule } from '~/modules/sections/section.module';
import { PortalQuizController } from './controllers/portal-quiz.controller';
import { QuizController } from './controllers/quiz.controller';
import {
  QuizAttemptRepository,
  QuizQuestionRepository,
  QuizRepository,
} from './repositories/quiz.repositories';
import { QuizTakingService } from './services/quiz-taking.service';
import { QuizService } from './services/quiz.service';

/** Online quizzes and tests (learning, Phase B). */
@Module({
  imports: [
    RbacModule,
    AccessScopeModule,
    ClassCurriculumModule,
    DomainEventModule,
    EnrollmentModule,
    PortalModule,
    SectionModule,
  ],
  controllers: [QuizController, PortalQuizController],
  providers: [
    QuizRepository,
    QuizQuestionRepository,
    QuizAttemptRepository,
    QuizService,
    QuizTakingService,
  ],
})
export class QuizModule {}
