import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PaymentGateway } from './payment-gateway';
import { RazorpayGateway } from './razorpay.gateway';
import { TestGateway } from './test.gateway';

/**
 * Picks the gateway from `PAYMENT_GATEWAY`. `razorpay` uses the platform
 * key id, key secret and webhook secret (doc/online-payments.md).
 */
@Injectable()
export class GatewayRegistry {
  private readonly logger = new Logger(GatewayRegistry.name);
  private readonly gateway: PaymentGateway | null;

  constructor(private readonly config: ConfigService) {
    const code = this.config.get<string>('PAYMENT_GATEWAY') ?? 'none';
    this.gateway = this.build(code);
  }

  private build(code: string): PaymentGateway | null {
    switch (code) {
      case 'test':
        return new TestGateway();
      case 'razorpay': {
        const keyId = this.config.get<string>('RAZORPAY_KEY_ID');
        const keySecret = this.config.get<string>('RAZORPAY_KEY_SECRET');
        const webhookSecret = this.config.get<string>(
          'RAZORPAY_WEBHOOK_SECRET',
        );
        if (!keyId || !keySecret || !webhookSecret) {
          this.logger.warn(
            'PAYMENT_GATEWAY=razorpay but the Razorpay keys are missing; online payments are off',
          );
          return null;
        }
        return new RazorpayGateway(keyId, keySecret, webhookSecret);
      }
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
