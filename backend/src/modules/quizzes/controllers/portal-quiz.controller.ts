import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { PortalAccessService } from '~/modules/portal/services/portal-access.service';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { SaveAnswersDto } from '../dto/quiz.dto';
import { QuizTakingService } from '../services/quiz-taking.service';

/** Quizzes and tests in the family portal: take them and see results. */
@ApiTags('Tenant / Portal')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('portal/children/:id/quizzes')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.PORTAL_ACCESS)
export class PortalQuizController {
  constructor(
    private readonly access: PortalAccessService,
    private readonly taking: QuizTakingService,
  ) {}

  @Get()
  @ResponseMessage('Quizzes')
  async list(@Param('id', ParseUUIDPipe) id: string) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return this.taking.list(enrollment.id, enrollment.sectionId);
  }

  /** Starts the child's attempt (or resumes it); returns the questions. */
  @Post(':quizId/start')
  @ResponseMessage('Started')
  async start(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ) {
    const { child, enrollment } = await this.access.enrollmentOf(id);
    return this.taking.start(
      enrollment.id,
      child.studentId,
      enrollment.sectionId,
      quizId,
    );
  }

  @Get(':quizId/paper')
  @ResponseMessage('Questions')
  async paper(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return this.taking.paperFor(enrollment.id, enrollment.sectionId, quizId);
  }

  @Put('attempts/:attemptId/answers')
  @ResponseMessage('Saved')
  async save(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() dto: SaveAnswersDto,
  ) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return this.taking.saveAnswers(enrollment.id, attemptId, dto.answers);
  }

  @Post('attempts/:attemptId/submit')
  @ResponseMessage('Submitted')
  async submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() dto: SaveAnswersDto,
  ) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return this.taking.submit(enrollment.id, attemptId, dto.answers);
  }

  @Get(':quizId/result')
  @ResponseMessage('Result')
  async result(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('quizId', ParseUUIDPipe) quizId: string,
  ) {
    const { enrollment } = await this.access.enrollmentOf(id);
    return this.taking.result(enrollment.id, quizId);
  }
}
