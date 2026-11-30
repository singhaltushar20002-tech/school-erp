import { createHmac } from 'node:crypto';
import { GatewayVerificationError } from './payment-gateway';
import { RazorpayGateway } from './razorpay.gateway';

const KEY = 'rzp_test_key';
const SECRET = 'key-secret';
const WEBHOOK = 'hook-secret';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response;
}

function gateway(fetchImpl: typeof fetch) {
  return new RazorpayGateway(KEY, SECRET, WEBHOOK, fetchImpl);
}

describe('RazorpayGateway', () => {
  it('creates an auto-captured order and returns checkout without the secret', async () => {
    const fetchImpl = jest.fn(() =>
      Promise.resolve(jsonResponse({ id: 'order_1' })),
    );
    const created = await gateway(fetchImpl).createOrder({
      orderId: 'our-order',
      orgId: 'org-1',
      amount: 1500,
      currency: 'INR',
      description: 'School fees',
      customer: { name: 'Asha', email: 'a@b.c', phone: '999' },
    });
    expect(created.gatewayOrderId).toBe('order_1');
    expect(created.checkout).toMatchObject({
      key: KEY,
      order_id: 'order_1',
      amount: 1500,
      currency: 'INR',
    });
    expect(JSON.stringify(created.checkout)).not.toContain(SECRET);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('https://api.razorpay.com/v1/orders');
    expect(JSON.parse(init.body as string)).toMatchObject({
      amount: 1500,
      currency: 'INR',
      receipt: 'our-order',
      payment_capture: 1,
    });
  });

  it('accepts a signed checkout only after Razorpay says the payment is captured', async () => {
    const fetchImpl = jest.fn(() =>
      Promise.resolve(
        jsonResponse({
          id: 'pay_1',
          order_id: 'order_1',
          amount: 1500,
          currency: 'INR',
          status: 'captured',
        }),
      ),
    );
    const signature = createHmac('sha256', SECRET)
      .update('order_1|pay_1')
      .digest('hex');
    const outcome = await gateway(fetchImpl).verifyCheckout(
      { gatewayOrderId: 'order_1', amount: 1500 },
      {
        razorpay_order_id: 'order_1',
        razorpay_payment_id: 'pay_1',
        razorpay_signature: signature,
      },
    );
    expect(outcome).toEqual({
      status: 'paid',
      gatewayOrderId: 'order_1',
      gatewayPaymentId: 'pay_1',
      amount: 1500,
      currency: 'INR',
    });
  });

  it('rejects a forged checkout signature', async () => {
    const fetchImpl = jest.fn();
    await expect(
      gateway(fetchImpl).verifyCheckout(
        { gatewayOrderId: 'order_1', amount: 1500 },
        {
          razorpay_order_id: 'order_1',
          razorpay_payment_id: 'pay_1',
          razorpay_signature: 'nope',
        },
      ),
    ).rejects.toBeInstanceOf(GatewayVerificationError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reads a signed payment.captured webhook and ignores other events', async () => {
    const body = Buffer.from(
      JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_1',
              order_id: 'order_1',
              amount: 1500,
              currency: 'INR',
              status: 'captured',
            },
          },
        },
      }),
    );
    const signature = createHmac('sha256', WEBHOOK).update(body).digest('hex');
    const outcome = await gateway(jest.fn()).parseWebhook(body, {
      'x-razorpay-signature': signature,
    });
    expect(outcome).toMatchObject({
      status: 'paid',
      gatewayPaymentId: 'pay_1',
      amount: 1500,
    });

    const other = Buffer.from(
      JSON.stringify({
        event: 'refund.processed',
        payload: {
          payment: { entity: { id: 'pay_1', order_id: 'order_1' } },
        },
      }),
    );
    const otherSig = createHmac('sha256', WEBHOOK).update(other).digest('hex');
    await expect(
      gateway(jest.fn()).parseWebhook(other, {
        'x-razorpay-signature': otherSig,
      }),
    ).resolves.toBeNull();
  });

  it('rejects a webhook with the wrong secret', async () => {
    const body = Buffer.from('{"event":"payment.captured"}');
    await expect(
      gateway(jest.fn()).parseWebhook(body, {
        'x-razorpay-signature': createHmac('sha256', 'other')
          .update(body)
          .digest('hex'),
      }),
    ).rejects.toBeInstanceOf(GatewayVerificationError);
  });

  it('posts a refund for the captured amount', async () => {
    const fetchImpl = jest.fn(() =>
      Promise.resolve(jsonResponse({ id: 'rfnd_1' })),
    );
    await gateway(fetchImpl).refund('pay_1', 1500);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('https://api.razorpay.com/v1/payments/pay_1/refund');
    expect(JSON.parse(init.body as string)).toEqual({ amount: 1500 });
  });
});
