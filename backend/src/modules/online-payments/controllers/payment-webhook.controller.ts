import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { PaymentWebhookService } from '../services/payment-webhook.service';

/**
 * `POST /public/payment-webhooks/:gateway`: the gateway's server calls this
 * (no sign-in; the adapter checks the signature over the raw body). Point
 * the gateway dashboard's webhook URL here.
 */
@ApiExcludeController()
@Controller('public/payment-webhooks')
export class PaymentWebhookController {
  constructor(private readonly webhooks: PaymentWebhookService) {}

  @Post(':gateway')
  @HttpCode(HttpStatus.OK)
  async receive(
    @Param('gateway') gateway: string,
    @Req() req: RawBodyRequest<Request>,
  ) {
    if (!req.rawBody) throw new BadRequestException('Raw body missing');
    const handled = await this.webhooks.handle(
      gateway,
      req.rawBody,
      req.headers,
    );
    if (handled === 'unknown_gateway') throw new NotFoundException();
    return { received: true };
  }
}
