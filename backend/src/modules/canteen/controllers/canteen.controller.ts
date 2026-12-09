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
import type { AuthUser } from '~/common/auth/auth-user';
import { CurrentUser } from '~/common/decorators/current-user.decorator';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { Idempotent } from '~/modules/idempotency/idempotent.decorator';
import { RequireModule } from '~/modules/plans/decorators/require-module.decorator';
import { PLAN_MODULES } from '~/modules/plans/plans.catalog';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { PermissionResolverService } from '~/modules/rbac/services/permission-resolver.service';
import {
  CanteenItemDto,
  CashTopupDto,
  FilterWalletDto,
  SaleDto,
  UpdateCanteenItemDto,
  WalletRefundDto,
  WalletRulesDto,
} from '../dto/canteen.dto';
import { WalletService } from '../services/wallet.service';

/**
 * The canteen (Phase 3 of doc/online-payments.md): the counter charges a
 * student's wallet (`canteen:sell`); the office runs the menu, takes cash
 * top-ups, refunds and sets rules (`canteen:manage`).
 */
@ApiTags('Tenant / Canteen')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('canteen')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireModule(PLAN_MODULES.FEES)
export class CanteenController {
  constructor(
    private readonly wallets: WalletService,
    private readonly resolver: PermissionResolverService,
  ) {}

  @Get('menu')
  @RequirePermissions(PERMISSIONS.CANTEEN_SELL, PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Menu')
  menu(@Query('all') all?: string) {
    return this.wallets.menu(all === 'true');
  }

  @Post('menu')
  @RequirePermissions(PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Item added')
  addItem(@Body() dto: CanteenItemDto) {
    return this.wallets.createItem(dto);
  }

  @Patch('menu/:id')
  @RequirePermissions(PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Item updated')
  updateItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCanteenItemDto,
  ) {
    return this.wallets.updateItem(id, dto);
  }

  @Delete('menu/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.CANTEEN_MANAGE)
  removeItem(@Param('id', ParseUUIDPipe) id: string) {
    return this.wallets.removeItem(id);
  }

  /** An admission number typed or scanned from the ID card. */
  @Get('lookup')
  @RequirePermissions(PERMISSIONS.CANTEEN_SELL, PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Wallet')
  lookup(@Query('code') code: string) {
    return this.wallets.findByCode(code ?? '');
  }

  @Get('today')
  @RequirePermissions(PERMISSIONS.CANTEEN_SELL, PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Today')
  today() {
    return this.wallets.today();
  }

  @Get('wallets')
  @RequirePermissions(PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Wallets')
  findAll(@Query() filter: FilterWalletDto) {
    return this.wallets.findAll(filter);
  }

  @Get('wallets/:studentId')
  @RequirePermissions(PERMISSIONS.CANTEEN_SELL, PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Wallet')
  statement(@Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.wallets.statement(studentId);
  }

  @Patch('wallets/:studentId')
  @RequirePermissions(PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Wallet updated')
  setRules(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() dto: WalletRulesDto,
  ) {
    return this.wallets.setRules(studentId, dto);
  }

  @Post('sales')
  @Idempotent()
  @RequirePermissions(PERMISSIONS.CANTEEN_SELL)
  @ResponseMessage('Charged')
  sell(@Body() dto: SaleDto) {
    return this.wallets.sell(dto);
  }

  @Post('sales/:id/reverse')
  @RequirePermissions(PERMISSIONS.CANTEEN_SELL, PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Sale undone')
  async reverse(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const canManage =
      user.isAdmin ||
      (await this.resolver.getEffectivePermissions(user.userId)).has(
        PERMISSIONS.CANTEEN_MANAGE,
      );
    return this.wallets.reverse(id, canManage);
  }

  @Post('topups')
  @Idempotent()
  @RequirePermissions(PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Topped up')
  topup(@Body() dto: CashTopupDto) {
    return this.wallets.topupAtOffice(dto);
  }

  @Post('refunds')
  @Idempotent()
  @RequirePermissions(PERMISSIONS.CANTEEN_MANAGE)
  @ResponseMessage('Refunded')
  refund(@Body() dto: WalletRefundDto) {
    return this.wallets.refund(dto);
  }
}
