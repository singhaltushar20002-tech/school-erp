import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiHeader,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { UPLOAD_THROTTLE } from '~/common/throttling/throttle.constants';
import { AccessScope } from '~/modules/access-scope/access-scope.service';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import {
  FileUpload,
  requireFile,
} from '~/modules/files/file-upload.interceptor';
import { MIME } from '~/modules/files/file-type';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import {
  PERMISSIONS,
  type PermissionKey,
} from '~/modules/rbac/permissions.catalog';
import { GradeAttemptDto, SaveQuizDto } from '../dto/quiz.dto';
import { QuizService } from '../services/quiz.service';

/**
 * Quizzes and tests (teachers): drafts, Excel question import, publishing,
 * results and marking. Uses the homework permissions and reach.
 */
@ApiTags('Tenant / Quizzes')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('quizzes')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class QuizController {
  constructor(
    private readonly quizzes: QuizService,
    private readonly scope: AccessScope,
  ) {}

  private reach(key: PermissionKey) {
    return this.scope.subjectAssignments(key);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Quizzes')
  async list() {
    return this.quizzes.list(await this.reach(PERMISSIONS.HOMEWORK_READ));
  }

  /** The Excel template for questions. */
  @Get('template')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @Header('Content-Type', MIME.xlsx)
  async template() {
    return new StreamableFile(await this.quizzes.template(), {
      disposition: 'attachment; filename="quiz-questions.xlsx"',
    });
  }

  /** Multipart `file`: questions to add in the builder (nothing saved). */
  @Post('import')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileUpload('import'))
  @ApiConsumes('multipart/form-data')
  @ResponseMessage('Questions read')
  importQuestions(@UploadedFile() file?: Express.Multer.File) {
    return this.quizzes.importQuestions(requireFile(file).buffer);
  }

  @Get('attempts/:attemptId')
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Attempt')
  async attempt(@Param('attemptId', ParseUUIDPipe) attemptId: string) {
    return this.quizzes.attempt(
      attemptId,
      await this.reach(PERMISSIONS.HOMEWORK_READ),
    );
  }

  /** Marks for answers the teacher marks (short answers), or corrections. */
  @Put('attempts/:attemptId/marks')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Marks saved')
  async grade(
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() dto: GradeAttemptDto,
  ) {
    return this.quizzes.grade(
      attemptId,
      dto,
      await this.reach(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Quiz')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return this.quizzes.get(id, await this.reach(PERMISSIONS.HOMEWORK_READ));
  }

  @Get(':id/results')
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Results')
  async results(@Param('id', ParseUUIDPipe) id: string) {
    return this.quizzes.results(
      id,
      await this.reach(PERMISSIONS.HOMEWORK_READ),
    );
  }

  @Post()
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Draft saved')
  async create(@Body() dto: SaveQuizDto) {
    return this.quizzes.create(
      dto,
      await this.reach(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Draft saved')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveQuizDto,
  ) {
    return this.quizzes.update(
      id,
      dto,
      await this.reach(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }

  @Post(':id/publish')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Published')
  async publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.quizzes.publish(
      id,
      await this.reach(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.quizzes.remove(
      id,
      await this.reach(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }
}
