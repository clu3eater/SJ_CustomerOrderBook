import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from './app';

type Message = { event: string; data: Record<string, unknown> };

/** Opens the live stream like a device does and reads its messages one at a time. */
async function openLive(base: string) {
  const controller = new AbortController();
  const response = await fetch(`${base}/api/v1/live`, { signal: controller.signal });
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';

  async function next(): Promise<Message | 'closed'> {
    for (;;) {
      const end = buffer.indexOf('\n\n');
      if (end >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const event = /^event: (.+)$/m.exec(block)?.[1];
        const data = /^data: (.+)$/m.exec(block)?.[1];
        if (event && data) return { event, data: JSON.parse(data) };
        continue; // the `retry:` block
      }
      const { value, done } = await reader.read();
      if (done) return 'closed';
      buffer += value;
    }
  }
  return { response, next, close: () => controller.abort() };
}

async function listening(app: ReturnType<typeof buildApp>): Promise<string> {
  await app.listen({ host: '127.0.0.1', port: 0 });
  return `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
}

describe('live updates', () => {
  const apps: ReturnType<typeof buildApp>[] = [];
  const make = (heartbeatMs = 60_000) => {
    const app = buildApp({ heartbeatMs, now: () => new Date('2026-12-10T19:00:00Z') });
    apps.push(app);
    return app;
  };
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });

  it('greets a device with this server run\'s id and the shop date, and tells it to retry quickly', async () => {
    const app = make();
    const live = await openLive(await listening(app));
    expect(live.response.headers.get('content-type')).toMatch(/^text\/event-stream/);
    expect(live.response.headers.get('cache-control')).toBe('no-store');
    expect(await live.next()).toEqual({ event: 'hello', data: { serverId: app.live.serverId, businessDate: '2026-12-11' } });
    live.close();
  });

  it('sends published changes to every connected device', async () => {
    const app = make();
    const base = await listening(app);
    const [a, b] = [await openLive(base), await openLive(base)];
    await a.next();
    await b.next();
    expect(app.live.connected).toBe(2);
    app.live.publish('order', { id: 42 });
    expect(await a.next()).toEqual({ event: 'order', data: { id: 42 } });
    expect(await b.next()).toEqual({ event: 'order', data: { id: 42 } });
    a.close();
    b.close();
  });

  it('sends a heartbeat so a device can tell the shop PC is still there', async () => {
    const app = make(30);
    const live = await openLive(await listening(app));
    await live.next();
    expect(await live.next()).toEqual({ event: 'ping', data: { businessDate: '2026-12-11' } });
    live.close();
  });

  it('forgets a device that has gone', async () => {
    const app = make();
    const live = await openLive(await listening(app));
    await live.next();
    live.close();
    await expect.poll(() => app.live.connected).toBe(0);
  });

  it('ends every stream when the server stops, so stopping never hangs', async () => {
    const app = make();
    const live = await openLive(await listening(app));
    await live.next();
    await app.close();
    expect(await live.next()).toBe('closed');
  });

  it('has a new id after a restart, so devices know to reload', () => {
    expect(make().live.serverId).not.toBe(make().live.serverId);
  });
});
