import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PaymentGateway } from './payment-gateway';
import { TestGateway } from './test.gateway';

/**
 * Picks the gateway from `PAYMENT_GATEWAY`. Adding Razorpay: write
 * `RazorpayGateway implements PaymentGateway` in this folder and return it
 * from `build()` for `razorpay` (doc/online-payments.md).
 */
@Injectable()
export class GatewayRegistry {
  private readonly logger = new Logger(GatewayRegistry.name);
  private readonly gateway: PaymentGateway | null;

  constructor(config: ConfigService) {
    const code = config.get<string>('PAYMENT_GATEWAY') ?? 'none';
    this.gateway = this.build(code);
  }

  private build(code: string): PaymentGateway | null {
    switch (code) {
      case 'test':
        return new TestGateway();
      case 'razorpay':
        this.logger.warn(
          'PAYMENT_GATEWAY=razorpay but the Razorpay adapter is not added yet; online payments are off',
        );
        return null;
      default:
        return null;
    }
  }

  /** The gateway new orders use, or null when online payments are off. */
  active(): PaymentGateway | null {
    return this.gateway;
  }

  /** The gateway an existing order was made with. */
  get(code: string): PaymentGateway | null {
    return this.gateway?.code === code ? this.gateway : null;
  }
}
