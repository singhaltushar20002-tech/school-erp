import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import {
  CancelOlympiadDto,
  CreateOlympiadDto,
  FilterOlympiadDto,
  UpdateOlympiadDto,
} from '../dto/olympiad.dto';
import { OlympiadService } from '../services/olympiad.service';

/**
 * Olympiads (staff): describe one, publish it to sections' families, and
 * see who registered and paid. Uses the homework permissions; teachers
 * reach the sections they teach in. Publishing one with a fee needs
 * `fees:bill` too.
 */
@ApiTags('Tenant / Olympiads')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('olympiads')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OlympiadController {
  constructor(
    private readonly olympiads: OlympiadService,
    private readonly scope: AccessScope,
  ) {}

  private read() {
    return this.scope.sections(PERMISSIONS.HOMEWORK_READ);
  }

  private manage() {
    return this.scope.sections(PERMISSIONS.HOMEWORK_MANAGE);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Olympiads')
  async list(@Query() filter: FilterOlympiadDto) {
    return this.olympiads.list(filter, await this.read());
  }

  @Get('sections')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Sections')
  async sections() {
    return {
      sections: await this.olympiads.sectionOptions(await this.manage()),
      canBill: await this.scope.can(PERMISSIONS.FEES_BILL),
    };
  }

  /** Multipart `file`: a syllabus, sample paper or circular. */
  @Post('files')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileUpload('learning'))
  @ApiConsumes('multipart/form-data')
  @ResponseMessage('File uploaded')
  upload(@UploadedFile() file?: Express.Multer.File) {
    return this.olympiads.upload(requireFile(file));
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @ResponseMessage('Olympiad')
  async detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.olympiads.detail(id, await this.read());
  }

  /** Registered students as Excel, for the organiser. */
  @Get(':id/registrations.xlsx')
  @RequirePermissions(PERMISSIONS.HOMEWORK_READ)
  @Header('Content-Type', MIME.xlsx)
  async export(@Param('id', ParseUUIDPipe) id: string) {
    return new StreamableFile(
      await this.olympiads.exportSheet(id, await this.read()),
      { disposition: 'attachment; filename="olympiad-registrations.xlsx"' },
    );
  }

  @Post()
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Olympiad saved')
  async create(@Body() dto: CreateOlympiadDto) {
    return this.olympiads.create(dto, await this.manage());
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Olympiad saved')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOlympiadDto,
  ) {
    return this.olympiads.update(id, dto, await this.manage());
  }

  @Post(':id/publish')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Published to families')
  async publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.olympiads.publish(
      id,
      await this.manage(),
      await this.scope.can(PERMISSIONS.FEES_BILL),
    );
  }

  @Post(':id/close')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Registration closed')
  async close(@Param('id', ParseUUIDPipe) id: string) {
    return this.olympiads.close(id, await this.manage());
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Olympiad cancelled')
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelOlympiadDto,
  ) {
    return this.olympiads.cancel(id, dto.reason.trim(), await this.manage());
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.HOMEWORK_MANAGE)
  @ResponseMessage('Deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.olympiads.remove(id, await this.manage());
  }
}
