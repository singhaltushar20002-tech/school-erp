import {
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
import { OlympiadService } from '../services/olympiad.service';

/** A child's olympiads: details, registering, and the fee bill. */
@ApiTags('Tenant / Portal')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('portal/children/:id/olympiads')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.PORTAL_ACCESS)
export class PortalOlympiadController {
  constructor(
    private readonly access: PortalAccessService,
    private readonly olympiads: OlympiadService,
  ) {}

  private async sectionOf(id: string) {
    // Checks the child is the caller's; not enrolled = no section.
    const child = await this.access.child(id);
    return child.enrollment?.sectionId ?? null;
  }

  @Get()
  @ResponseMessage('Olympiads')
  async list(@Param('id', ParseUUIDPipe) id: string) {
    return this.olympiads.forStudent(id, await this.sectionOf(id));
  }

  @Post(':olympiadId/register')
  @ResponseMessage('Registered')
  async register(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('olympiadId', ParseUUIDPipe) olympiadId: string,
  ) {
    return this.olympiads.register(id, await this.sectionOf(id), olympiadId);
  }

  @Post(':olympiadId/withdraw')
  @ResponseMessage('Registration withdrawn')
  async withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('olympiadId', ParseUUIDPipe) olympiadId: string,
  ) {
    return this.olympiads.withdraw(id, await this.sectionOf(id), olympiadId);
  }
}
