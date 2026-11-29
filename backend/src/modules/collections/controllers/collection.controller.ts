import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { RequireModule } from '~/modules/plans/decorators/require-module.decorator';
import { PLAN_MODULES } from '~/modules/plans/plans.catalog';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { CollectionService } from '../services/collection.service';
import {
  AddCollectionMembersDto,
  CancelCollectionDto,
  CreateCollectionDto,
  FilterCollectionDto,
  UpdateCollectionDto,
} from '../dto/collection.dto';

/**
 * Collections: money for trips, events and activities (Phase 2 of
 * doc/online-payments.md). Drafts are edited freely; opening bills the
 * audience (or opens it for joining).
 */
@ApiTags('Tenant / Fees')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('collections')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireModule(PLAN_MODULES.FEES)
export class CollectionController {
  constructor(private readonly collections: CollectionService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ResponseMessage('Collections')
  findAll(@Query() filter: FilterCollectionDto) {
    return this.collections.findAll(filter);
  }

  /** With the roster: who is billed, who paid, who joined or declined. */
  @Get(':id')
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ResponseMessage('Collection')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.collections.findOne(id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.FEES_BILL)
  @ResponseMessage('Collection created')
  create(@Body() dto: CreateCollectionDto) {
    return this.collections.create(dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.FEES_BILL)
  @ResponseMessage('Collection updated')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCollectionDto,
  ) {
    return this.collections.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.FEES_BILL)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.collections.remove(id);
  }

  @Post(':id/open')
  @RequirePermissions(PERMISSIONS.FEES_BILL)
  @ResponseMessage('Collection opened')
  open(@Param('id', ParseUUIDPipe) id: string) {
    return this.collections.open(id);
  }

  @Post(':id/close')
  @RequirePermissions(PERMISSIONS.FEES_BILL)
  @ResponseMessage('Collection closed')
  close(@Param('id', ParseUUIDPipe) id: string) {
    return this.collections.close(id);
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.FEES_BILL)
  @ResponseMessage('Collection cancelled')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelCollectionDto,
  ) {
    return this.collections.cancel(id, dto.reason);
  }

  @Post(':id/members')
  @RequirePermissions(PERMISSIONS.FEES_BILL)
  @ResponseMessage('Students billed')
  addMembers(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddCollectionMembersDto,
  ) {
    return this.collections.addMembers(id, dto);
  }

  @Post(':id/remind')
  @RequirePermissions(PERMISSIONS.FEES_BILL)
  @ResponseMessage('Reminders queued')
  remind(@Param('id', ParseUUIDPipe) id: string) {
    return this.collections.remind(id);
  }
}
