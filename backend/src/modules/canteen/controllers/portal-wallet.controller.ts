import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { PortalAccessService } from '~/modules/portal/services/portal-access.service';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { WalletRulesDto } from '../dto/canteen.dto';
import { WalletService } from '../services/wallet.service';

/**
 * A child's canteen wallet for the family: balance, what was bought,
 * daily limit and freeze. Top-ups go through
 * `POST /portal/payment-orders/topup` (online payments).
 */
@ApiTags('Tenant / Portal')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('portal/children/:id/wallet')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.PORTAL_ACCESS)
export class PortalWalletController {
  constructor(
    private readonly access: PortalAccessService,
    private readonly wallets: WalletService,
  ) {}

  @Get()
  @ResponseMessage('Wallet')
  async statement(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.child(id);
    return this.wallets.statement(id);
  }

  @Patch()
  @ResponseMessage('Wallet updated')
  async setRules(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WalletRulesDto,
  ) {
    await this.access.child(id);
    return this.wallets.setRules(id, dto);
  }
}
