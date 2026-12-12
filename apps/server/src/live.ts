// Live updates (STA-6, D2): one Server-Sent Events stream per open screen.
//
// - On connect the device gets `hello` with this server run's id. A different id than
//   last time means the server restarted, and the device reloads what it shows (PRD §10:
//   no outbox; a device that reconnects reloads).
// - Every `heartbeatMs` it gets `ping`, so a device notices within seconds when the shop
//   PC disappears without closing the connection (power cut, Wi-Fi drop).
// - After saving a change, the server calls `publish()` (from M1).
import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';

declare module 'fastify' {
  interface FastifyInstance {
    live: LiveUpdates;
  }
}

export interface LiveOptions {
  heartbeatMs: number;
  /** Extra fields for `hello` and `ping`, such as the shop's business date. */
  status: () => Record<string, unknown>;
}

/** How long a device waits before reconnecting after the stream drops, in ms (the SSE `retry:` field). */
export const RECONNECT_MS = 3000;

export class LiveUpdates {
  /** Changes on every start of the server. */
  readonly serverId = randomUUID();
  private readonly clients = new Set<ServerResponse>();
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly options: LiveOptions) {}

  get connected(): number {
    return this.clients.size;
  }

  /** Sends an event to every connected device. */
  publish(event: string, data: unknown): void {
    const message = format(event, data);
    for (const client of this.clients) client.write(message);
  }

  register(app: FastifyInstance, path: string): void {
    const live: LiveUpdates = this;
    app.decorate('live', live);

    app.get(path, (request, reply) => {
      reply.hijack();
      const res = reply.raw;
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store',
        'x-accel-buffering': 'no',
      });
      res.write(`retry: ${RECONNECT_MS}\n\n`);
      res.write(format('hello', { serverId: this.serverId, ...this.options.status() }));
      this.clients.add(res);
      this.startHeartbeat();
      request.raw.on('close', () => {
        this.clients.delete(res);
        if (this.clients.size === 0) this.stopHeartbeat();
      });
    });

    // End every stream before the server closes, or closing would wait for them forever.
    app.addHook('preClose', async () => {
      this.stopHeartbeat();
      for (const client of this.clients) client.end();
      this.clients.clear();
    });
  }

  private startHeartbeat(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.publish('ping', this.options.status()), this.options.heartbeatMs);
    this.timer.unref();
  }

  private stopHeartbeat(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}

function format(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}
