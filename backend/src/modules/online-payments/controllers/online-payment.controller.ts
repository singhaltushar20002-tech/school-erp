import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
import {
  FilterPaymentOrderDto,
  RefundPaymentOrderDto,
} from '../dto/payment-order.dto';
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

  /** Books a reviewed order once the capture matches what was asked. */
  @Post(':id/retry')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.FEES_COLLECT)
  @ResponseMessage('Online payment booked')
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.online.retry(id);
  }

  /** Sends the capture back. Receipts are cancelled only after it succeeds. */
  @Post(':id/refund')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.FEES_CANCEL_RECEIPT)
  @ResponseMessage('Online payment refunded')
  refund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundPaymentOrderDto,
  ) {
    return this.online.refund(id, dto.reason);
  }
}
