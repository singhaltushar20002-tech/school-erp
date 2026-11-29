import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { RequireModule } from '~/modules/plans/decorators/require-module.decorator';
import { PLAN_MODULES } from '~/modules/plans/plans.catalog';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { FilterPaymentOrderDto } from '../dto/payment-order.dto';
import { OnlinePaymentService } from '../services/online-payment.service';

/** Staff: online payment attempts, to reconcile with the gateway. */
@ApiTags('Tenant / Fees')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('online-payments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireModule(PLAN_MODULES.FEES)
export class OnlinePaymentController {
  constructor(private readonly online: OnlinePaymentService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.FEES_COLLECT, PERMISSIONS.LEDGER_READ)
  @ResponseMessage('Online payments')
  findAll(@Query() filter: FilterPaymentOrderDto) {
    return this.online.findAll(filter);
  }
}
