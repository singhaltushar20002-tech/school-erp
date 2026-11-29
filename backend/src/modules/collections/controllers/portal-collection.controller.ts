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
import { CollectionService } from '../services/collection.service';

/** A child's trips, events and activities; joining bills the child. */
@ApiTags('Tenant / Portal')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('portal/children/:id/collections')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.PORTAL_ACCESS)
export class PortalCollectionController {
  constructor(
    private readonly access: PortalAccessService,
    private readonly collections: CollectionService,
  ) {}

  @Get()
  @ResponseMessage('Collections')
  async findAll(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.child(id);
    return this.collections.forStudent(id);
  }

  @Post(':collectionId/join')
  @ResponseMessage('Joined')
  async join(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('collectionId', ParseUUIDPipe) collectionId: string,
  ) {
    await this.access.child(id);
    return this.collections.join(id, collectionId);
  }

  @Post(':collectionId/decline')
  @ResponseMessage('Declined')
  async decline(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('collectionId', ParseUUIDPipe) collectionId: string,
  ) {
    await this.access.child(id);
    return this.collections.decline(id, collectionId);
  }
}
