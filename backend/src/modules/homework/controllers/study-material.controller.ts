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
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiHeader,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { AccessScope } from '~/modules/access-scope/access-scope.service';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { UPLOAD_THROTTLE } from '~/common/throttling/throttle.constants';
import {
  FileUpload,
  requireFile,
} from '~/modules/files/file-upload.interceptor';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import {
  PERMISSIONS,
  type PermissionKey,
} from '~/modules/rbac/permissions.catalog';
import {
  CreateStudyMaterialDto,
  FilterStudyMaterialDto,
} from '../dto/homework.dto';
import { StudyMaterialService } from '../services/study-material.service';

/**
 * Study material: worksheets, assignments, test papers and notes teachers
 * share with sections (PDF, Word, Excel, PowerPoint, pictures). Uses the
 * homework permissions and reach.
 */
@ApiTags('Tenant / Homework')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('study-materials')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StudyMaterialController {
  constructor(
    private readonly materials: StudyMaterialService,
    private readonly scope: AccessScope,
  ) {}

  private assigned(key: PermissionKey) {
    return this.scope.subjectAssignments(key);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Study material')
  async list(@Query() filter: FilterStudyMaterialDto) {
    return this.materials.list(
      filter,
      await this.assigned(PERMISSIONS.HOMEWORK_READ),
    );
  }

  @Post()
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Study material shared')
  async create(@Body() dto: CreateStudyMaterialDto) {
    return this.materials.create(
      dto,
      await this.assigned(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }

  /** Multipart `file`; pass its id in `fileIds`. */
  @Post('files')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileUpload('learning'))
  @ApiConsumes('multipart/form-data')
  @ResponseMessage('File uploaded')
  upload(@UploadedFile() file?: Express.Multer.File) {
    return this.materials.upload(requireFile(file));
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Study material')
  async detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.materials.detail(
      id,
      await this.assigned(PERMISSIONS.HOMEWORK_READ),
    );
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Study material removed')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.materials.remove(
      id,
      await this.assigned(PERMISSIONS.HOMEWORK_MANAGE),
    );
  }
}
