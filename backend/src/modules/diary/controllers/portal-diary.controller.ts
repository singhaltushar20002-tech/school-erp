import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { PortalAccessService } from '~/modules/portal/services/portal-access.service';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { SignDiaryDto } from '../dto/diary.dto';
import { DiaryService } from '../services/diary.service';

/** The school diary in the family portal: read, sign as seen, reply. */
@ApiTags('Tenant / Portal')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('portal/children/:id/diary')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.PORTAL_ACCESS)
export class PortalDiaryController {
  constructor(
    private readonly access: PortalAccessService,
    private readonly diary: DiaryService,
  ) {}

  @Get()
  @ResponseMessage('Diary')
  async list(@Param('id', ParseUUIDPipe) id: string) {
    const { child, enrollment } = await this.access.enrollmentOf(id);
    return this.diary.forStudent(child.studentId, enrollment.sectionId);
  }

  /** Signs the note as seen, with an optional reply. */
  @Post(':entryId/seen')
  @ResponseMessage('Signed')
  async sign(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() dto: SignDiaryDto,
  ) {
    const { child, enrollment } = await this.access.enrollmentOf(id);
    return this.diary.sign(
      child.studentId,
      enrollment.sectionId,
      entryId,
      dto.reply,
    );
  }
}
