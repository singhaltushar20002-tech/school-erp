import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantJobRunner } from '~/tenancy/tenant-job.runner';
import { PaymentOrder } from '../entities/payment-order.entity';
import { GatewayRegistry } from '../gateways/gateway.registry';
import {
  GatewayOutcome,
  GatewayVerificationError,
} from '../gateways/payment-gateway';
import { OnlinePaymentService } from './online-payment.service';

/**
 * Turns a gateway webhook into `OnlinePaymentService.settle` for the right
 * school. The call carries no school, so the order is looked up through
 * the root connection (gateway order ids are unique), then the work runs
 * as that school under RLS.
 */
@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    private readonly gateways: GatewayRegistry,
    private readonly runner: TenantJobRunner,
    @InjectRepository(PaymentOrder)
    private readonly orders: Repository<PaymentOrder>,
  ) {}

  async handle(
    code: string,
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<'ok' | 'ignored' | 'unknown_gateway'> {
    const gateway = this.gateways.get(code);
    if (!gateway) return 'unknown_gateway';
    let outcome: GatewayOutcome | null;
    try {
      outcome = await gateway.parseWebhook(rawBody, headers);
    } catch (err) {
      if (err instanceof GatewayVerificationError) {
        this.logger.warn(`Rejected a ${code} webhook: ${err.message}`);
        throw new BadRequestException('Invalid signature');
      }
      throw err;
    }
    if (!outcome) return 'ignored';
    const order = await this.orders.findOne({
      where: { gateway: code, gatewayOrderId: outcome.gatewayOrderId },
      select: { id: true, orgId: true },
    });
    if (!order) {
      this.logger.warn(`${code} webhook for an unknown order`);
      return 'ignored';
    }
    await this.runner.run(order.orgId, async (resolve) => {
      const online = await resolve(OnlinePaymentService);
      await online.settle(order.id, outcome);
    });
    return 'ok';
  }
}
