import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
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
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { CreateDiaryEntryDto, FilterDiaryDto } from '../dto/diary.dto';
import { DiaryService } from '../services/diary.service';

/**
 * The school diary (teachers): notes to a section's families, who signs
 * them as seen, and replies. Uses the homework permissions; teachers
 * reach the sections they teach in.
 */
@ApiTags('Tenant / Diary')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('diary')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DiaryController {
  constructor(
    private readonly diary: DiaryService,
    private readonly scope: AccessScope,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Diary')
  async list(@Query() filter: FilterDiaryDto) {
    return this.diary.list(
      filter,
      await this.scope.sections(PERMISSIONS.HOMEWORK_READ),
    );
  }

  @Get('sections')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Sections')
  async sections() {
    return this.diary.sectionOptions(
      await this.scope.sections(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }

  @Get('sections/:sectionId/students')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Students')
  async students(@Param('sectionId', ParseUUIDPipe) sectionId: string) {
    return this.diary.students(
      sectionId,
      await this.scope.sections(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }

  /** Multipart `file`: a PDF, Office file or picture to attach. */
  @Post('files')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileUpload('learning'))
  @ApiConsumes('multipart/form-data')
  @ResponseMessage('File uploaded')
  upload(@UploadedFile() file?: Express.Multer.File) {
    return this.diary.upload(requireFile(file));
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Diary note')
  async detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.diary.detail(
      id,
      await this.scope.sections(PERMISSIONS.HOMEWORK_READ),
    );
  }

  @Post()
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Sent to families')
  async create(@Body() dto: CreateDiaryEntryDto) {
    return this.diary.create(
      dto,
      await this.scope.sections(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.diary.remove(
      id,
      await this.scope.sections(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }
}
