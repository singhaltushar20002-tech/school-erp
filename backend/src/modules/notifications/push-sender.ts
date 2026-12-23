import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

export type PushTicket =
  | { status: 'ok'; id: string }
  | { status: 'error'; message: string; details?: { error?: string } };

const DEFAULT_URL = 'https://exp.host/--/api/v2/push/send';

/**
 * Sends push messages through Expo's push service, which forwards them to
 * Apple and Google. `EXPO_ACCESS_TOKEN` is needed only when the Expo
 * project turns on enhanced push security.
 */
@Injectable()
export class PushSender {
  private readonly logger = new Logger(PushSender.name);

  constructor(private readonly config: ConfigService) {}

  /** One ticket per message, in order. Throws when Expo can't be reached. */
  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    const url = this.config.get<string>('EXPO_PUSH_URL') || DEFAULT_URL;
    const token = this.config.get<string>('EXPO_ACCESS_TOKEN');
    const tickets: PushTicket[] = [];
    // Expo takes up to 100 messages a request.
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100).map((m) => ({
        ...m,
        sound: 'default',
        priority: 'high',
      }));
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(chunk),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        throw new Error(`Expo push answered ${res.status}`);
      }
      const json = (await res.json()) as { data?: PushTicket[] };
      const data = json.data ?? [];
      if (data.length !== chunk.length) {
        this.logger.warn(
          `Expo push returned ${data.length} tickets for ${chunk.length} messages`,
        );
      }
      tickets.push(
        ...chunk.map(
          (_, j) =>
            data[j] ?? { status: 'error' as const, message: 'No ticket' },
        ),
      );
    }
    return tickets;
  }
}
