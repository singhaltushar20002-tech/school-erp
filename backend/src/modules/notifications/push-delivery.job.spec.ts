import { PushDeliveryJob, type PushItem } from './push-delivery.job';
import type { PushMessage, PushSender, PushTicket } from './push-sender';
import { DeliveryLogRepository } from './repositories/notification.repositories';
import { PushDeviceRepository } from './repositories/push-device.repository';
import type { TenantJobRunner } from '~/tenancy/tenant-job.runner';

interface LogRow {
  channel: string;
  status: string;
  error: string | null;
}

describe('PushDeliveryJob', () => {
  const phones = [
    { userId: 'u1', token: 'ExponentPushToken[a]', platform: 'ios' },
    { userId: 'u1', token: 'ExponentPushToken[b]', platform: 'android' },
    { userId: 'u2', token: 'ExponentPushToken[c]', platform: 'ios' },
  ];
  const item = (userId: string): PushItem => ({
    userId,
    title: 'Fees due',
    body: 'x'.repeat(300),
    link: '/student/fees?child=s1',
    type: 'feeDue',
    data: { studentId: 's1' },
  });

  function setup(send: (messages: PushMessage[]) => Promise<PushTicket[]>) {
    const devices = {
      forUsers: jest.fn((ids: string[]) =>
        Promise.resolve(phones.filter((p) => ids.includes(p.userId))),
      ),
      removeTokens: jest.fn((tokens: string[]) => Promise.resolve(tokens)),
    };
    const logs = {
      insertMany: jest.fn((rows: LogRow[]) => Promise.resolve(rows)),
    };
    const resolve = (t: unknown) =>
      t === PushDeviceRepository
        ? devices
        : t === DeliveryLogRepository
          ? logs
          : null;
    const runner = {
      run: (_orgId: string, fn: (r: typeof resolve) => unknown) => fn(resolve),
    } as unknown as TenantJobRunner;
    const sendMock = jest.fn(send);
    const job = new PushDeliveryJob(runner, {
      send: sendMock,
    } as unknown as PushSender);
    return { job, devices, logs, sendMock };
  }

  const payload = (items: PushItem[]) =>
    ({ orgId: 'o1', data: { items } }) as Parameters<
      PushDeliveryJob['handle']
    >[0];

  it('sends to every phone of each recipient, forgets unknown phones and logs each', async () => {
    const { job, devices, logs, sendMock } = setup(() =>
      Promise.resolve<PushTicket[]>([
        { status: 'ok', id: 't1' },
        {
          status: 'error',
          message: 'gone',
          details: { error: 'DeviceNotRegistered' },
        },
        { status: 'ok', id: 't3' },
      ]),
    );
    await job.handle(payload([item('u1'), item('u2')]));

    const sent = sendMock.mock.calls[0][0];
    expect(sent.map((m) => m.to)).toEqual(phones.map((p) => p.token));
    expect(sent[0].body.length).toBeLessThanOrEqual(240);
    expect(sent[0].data).toEqual({
      studentId: 's1',
      type: 'feeDue',
      link: '/student/fees?child=s1',
    });
    expect(devices.removeTokens).toHaveBeenCalledWith(['ExponentPushToken[b]']);
    const rows = logs.insertMany.mock.calls[0][0];
    expect(rows.map((r) => r.status)).toEqual(['sent', 'failed', 'sent']);
    expect(rows.every((r) => r.channel === 'push')).toBe(true);
  });

  it('logs failures when Expo cannot be reached, and keeps the phones', async () => {
    const { job, devices, logs } = setup(() =>
      Promise.reject(new Error('Expo push answered 503')),
    );
    await job.handle(payload([item('u2')]));
    expect(devices.removeTokens).toHaveBeenCalledWith([]);
    expect(logs.insertMany.mock.calls[0][0]).toEqual([
      expect.objectContaining({
        status: 'failed',
        error: 'Expo push answered 503',
      }),
    ]);
  });

  it('does nothing when nobody has a phone registered', async () => {
    const { job, logs, sendMock } = setup(() => Promise.resolve([]));
    await job.handle(payload([item('nobody')]));
    expect(sendMock).not.toHaveBeenCalled();
    expect(logs.insertMany).not.toHaveBeenCalled();
  });
});
