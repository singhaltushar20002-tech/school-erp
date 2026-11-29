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
import { Idempotent } from '~/modules/idempotency/idempotent.decorator';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import {
  CreatePaymentOrderDto,
  CreateTopupOrderDto,
  VerifyPaymentOrderDto,
} from '../dto/payment-order.dto';
import { OnlinePaymentService } from '../services/online-payment.service';

/**
 * Parents paying online (portal, and the same API for the mobile apps):
 * check availability, create an order, open the gateway's checkout with
 * `checkout`, then post what checkout returned to `verify`. The gateway's
 * webhook settles the order too, so a closed app still gets its receipt.
 */
@ApiTags('Tenant / Portal')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('portal/payment-orders')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.PORTAL_ACCESS)
export class PortalPaymentController {
  constructor(private readonly online: OnlinePaymentService) {}

  /** Whether online payment is on here, and through which gateway. */
  @Get('options')
  @ResponseMessage('Online payment options')
  options() {
    return this.online.options();
  }

  @Post()
  @Idempotent()
  @ResponseMessage('Payment started')
  create(@Body() dto: CreatePaymentOrderDto) {
    return this.online.create(dto);
  }

  /** Canteen credit for one of the user's children. */
  @Post('topup')
  @Idempotent()
  @ResponseMessage('Top-up started')
  topup(@Body() dto: CreateTopupOrderDto) {
    return this.online.createTopup(dto.studentId, dto.amount);
  }

  @Get(':id')
  @ResponseMessage('Payment')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.online.findMine(id);
  }

  @Post(':id/verify')
  @ResponseMessage('Payment checked')
  verify(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyPaymentOrderDto,
  ) {
    return this.online.verify(id, dto.payload);
  }
}
