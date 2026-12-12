import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TIMING, LiveConnection, type EventSourceLike, type LiveState } from './live';

/** Stands in for the browser's EventSource. */
class FakeStream implements EventSourceLike {
  readyState = 0; // CONNECTING
  closed = false;
  private listeners = new Map<string, ((event: { data?: unknown }) => void)[]>();
  addEventListener(type: string, listener: (event: { data?: unknown }) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  emit(type: string, data?: object) {
    if (type !== 'error') this.readyState = 1; // OPEN
    for (const l of this.listeners.get(type) ?? []) l({ data: data && JSON.stringify(data) });
  }
}

describe('live connection', () => {
  let streams: FakeStream[];
  let states: LiveState[];
  let resyncs: number;
  let live: LiveConnection;
  const latest = () => streams.at(-1)!;
  const connection = () => states.at(-1)?.connection ?? 'checking';

  beforeEach(() => {
    vi.useFakeTimers();
    streams = [];
    states = [];
    resyncs = 0;
    live = new LiveConnection(
      () => {
        const s = new FakeStream();
        streams.push(s);
        return s;
      },
      (s) => states.push(s),
      () => resyncs++,
      DEFAULT_TIMING,
      () => Date.now(),
    );
    live.start();
  });
  afterEach(() => {
    live.stop();
    vi.useRealTimers();
  });

  it('is connected once the server says hello, and shows the shop date', () => {
    expect(connection()).toBe('checking');
    latest().emit('hello', { serverId: 'a', businessDate: '2026-12-11' });
    expect(states.at(-1)).toEqual({ connection: 'connected', businessDate: '2026-12-11' });
    expect(resyncs).toBe(0); // the first hello is not a reconnect
  });

  it('rides out a quick server restart without showing the banner, then reloads', () => {
    latest().emit('hello', { serverId: 'a' });
    latest().emit('error'); // server stopped; the browser retries by itself
    vi.advanceTimersByTime(3_000);
    latest().emit('hello', { serverId: 'b' }); // back, as a new server run
    vi.advanceTimersByTime(10_000);
    expect(states.map((s) => s.connection)).not.toContain('offline');
    expect(resyncs).toBe(1);
    expect(streams).toHaveLength(1);
  });

  it('shows "Can\'t reach the shop PC" when the server stays away, and recovers', () => {
    latest().emit('hello', { serverId: 'a' });
    latest().emit('error');
    vi.advanceTimersByTime(4_999);
    expect(connection()).toBe('connected');
    vi.advanceTimersByTime(1);
    expect(connection()).toBe('offline');
    latest().emit('hello', { serverId: 'a' });
    expect(connection()).toBe('connected');
    expect(resyncs).toBe(1); // reloads even when it is the same server run: changes may have been missed
  });

  it('notices a shop PC that lost power, where the connection never reports an error', () => {
    latest().emit('hello', { serverId: 'a' });
    vi.advanceTimersByTime(15_000);
    latest().emit('ping', { businessDate: '2026-12-11' });
    vi.advanceTimersByTime(39_999);
    expect(connection()).toBe('connected');
    vi.advanceTimersByTime(1); // two heartbeats missed
    expect(connection()).toBe('offline');
    expect(streams[0]!.closed).toBe(true);
    expect(streams).toHaveLength(2); // and it tries again at once
  });

  it('opens a new stream when the browser gives up on one (an error answer, e.g. through a proxy)', () => {
    latest().emit('hello', { serverId: 'a' });
    latest().readyState = 2; // CLOSED: the browser will not retry
    latest().emit('error');
    expect(streams).toHaveLength(1);
    vi.advanceTimersByTime(3_000);
    expect(streams).toHaveLength(2);
    latest().emit('hello', { serverId: 'b' });
    expect(connection()).toBe('connected');
    expect(resyncs).toBe(1);
  });

  it('reconnects at once when an iPad wakes after missing heartbeats, but not on every tab switch', () => {
    latest().emit('hello', { serverId: 'a' });
    vi.advanceTimersByTime(10_000);
    live.wake();
    expect(streams).toHaveLength(1); // a heartbeat is not overdue yet
    vi.advanceTimersByTime(15_000);
    live.wake();
    expect(streams).toHaveLength(2);
    expect(streams[0]!.closed).toBe(true);
  });

  it('ignores messages from a stream it has replaced', () => {
    latest().emit('hello', { serverId: 'a' });
    vi.advanceTimersByTime(40_000); // replaced after silence
    const old = streams[0]!;
    old.emit('ping', { businessDate: '2030-01-01' });
    expect(states.at(-1)?.businessDate).not.toBe('2030-01-01');
  });

  it('stops cleanly', () => {
    live.stop();
    expect(latest().closed).toBe(true);
    vi.advanceTimersByTime(120_000);
    expect(streams).toHaveLength(1);
  });

  it('passes on what another device changed, and counts it as a sign of life', () => {
    const changes: string[][] = [];
    live.onChanged = (topics) => changes.push(topics);
    latest().emit('hello', { serverId: 'a', businessDate: '2026-12-11' });
    vi.advanceTimersByTime(DEFAULT_TIMING.staleMs - 1000);
    latest().emit('changed', { topics: ['staff'] });
    expect(changes).toEqual([['staff']]);
    vi.advanceTimersByTime(DEFAULT_TIMING.staleMs - 1000);
    expect(connection()).toBe('connected');
    latest().emit('changed', { nothing: true });
    expect(changes).toEqual([['staff']]);
  });
});
