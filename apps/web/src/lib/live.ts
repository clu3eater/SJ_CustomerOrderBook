// The device's side of live updates (server: apps/server/src/live.ts).
//
// - Connected: a `hello` or `ping` arrived recently.
// - Offline ("Can't reach the shop PC"): the stream has been down for a few seconds, or
//   nothing has arrived for longer than two heartbeats. The second case catches a PC that
//   lost power, where the connection never reports an error.
// - After every reconnect the screens reload what they show (PRD §10), since changes made
//   while this device was away were not sent to it.
// - `changed` says what another save changed ("staff", "orders"…); the screens reload just that.

export type Connection = 'checking' | 'connected' | 'offline';

export interface LiveState {
  connection: Connection;
  businessDate: string | null;
}

/** The parts of the browser's EventSource this uses, so tests can pass a fake. */
export interface EventSourceLike {
  readonly readyState: number;
  addEventListener(type: string, listener: (event: { data?: unknown }) => void): void;
  close(): void;
}

export interface LiveTiming {
  /** No message for this long means the shop PC is gone. The server pings every 15 s. */
  staleMs: number;
  /** A drop shorter than this (a server restart) never shows the offline banner. */
  offlineAfterMs: number;
  /** Wait before opening a new stream after the browser gave up on one. */
  reopenMs: number;
}

export const DEFAULT_TIMING: LiveTiming = { staleMs: 40_000, offlineAfterMs: 5_000, reopenMs: 3_000 };

const CLOSED = 2; // EventSource.CLOSED

export class LiveConnection {
  /** Another device saved something: the topics say what (e.g. "staff"), to reload just that. */
  onChanged: (topics: string[]) => void = () => {};
  private source: EventSourceLike | undefined;
  private state: LiveState = { connection: 'checking', businessDate: null };
  private everConnected = false;
  private lastMessageAt = 0;
  private staleTimer: ReturnType<typeof setTimeout> | undefined;
  private offlineTimer: ReturnType<typeof setTimeout> | undefined;
  private reopenTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly open: () => EventSourceLike,
    private readonly onState: (state: LiveState) => void,
    /** Called when the stream is back after a drop: reload what the screen shows. */
    private readonly onResync: () => void,
    private readonly timing: LiveTiming = DEFAULT_TIMING,
    private readonly now: () => number = Date.now,
  ) {}

  start(): void {
    this.connect();
  }

  stop(): void {
    this.source?.close();
    this.source = undefined;
    for (const t of [this.staleTimer, this.offlineTimer, this.reopenTimer]) clearTimeout(t);
  }

  /** The device woke up or came back online: if no heartbeat came while it slept, reconnect now rather than waiting. */
  wake(): void {
    if (this.now() - this.lastMessageAt > this.timing.staleMs / 2) this.reconnect();
  }

  private connect(): void {
    clearTimeout(this.reopenTimer);
    const source = this.open();
    this.source = source;
    source.addEventListener('hello', (event) => {
      if (this.source !== source) return;
      const firstTime = !this.everConnected;
      this.everConnected = true;
      this.received(event);
      if (!firstTime) this.onResync();
    });
    source.addEventListener('ping', (event) => {
      if (this.source === source) this.received(event);
    });
    source.addEventListener('changed', (event) => {
      if (this.source !== source) return;
      this.received(event);
      try {
        const { topics } = JSON.parse(String(event.data)) as { topics?: unknown };
        if (Array.isArray(topics)) this.onChanged(topics.filter((t): t is string => typeof t === 'string'));
      } catch {
        // Not readable: nothing to reload.
      }
    });
    source.addEventListener('error', () => {
      if (this.source !== source) return;
      this.dropped();
      // The browser retries by itself unless the server answered with an error (e.g. Vite's
      // proxy while the server is down); then it gives up and a new stream is needed.
      if (source.readyState === CLOSED) {
        this.reopenTimer = setTimeout(() => this.reconnect(), this.timing.reopenMs);
      }
    });
    this.watchForSilence();
  }

  private reconnect(): void {
    this.source?.close();
    this.dropped();
    this.connect();
  }

  private received(event: { data?: unknown }): void {
    this.lastMessageAt = this.now();
    clearTimeout(this.offlineTimer);
    this.offlineTimer = undefined;
    this.watchForSilence();
    let businessDate = this.state.businessDate;
    try {
      const data = JSON.parse(String(event.data)) as { businessDate?: unknown };
      if (typeof data.businessDate === 'string') businessDate = data.businessDate;
    } catch {
      // A message without data still shows the server is there.
    }
    this.set({ connection: 'connected', businessDate });
  }

  /** The stream is down: show offline only if it stays down for a few seconds. */
  private dropped(): void {
    if (this.offlineTimer || this.state.connection === 'offline') return;
    this.offlineTimer = setTimeout(() => {
      this.offlineTimer = undefined;
      this.set({ ...this.state, connection: 'offline' });
    }, this.timing.offlineAfterMs);
  }

  private watchForSilence(): void {
    clearTimeout(this.staleTimer);
    this.staleTimer = setTimeout(() => {
      this.set({ ...this.state, connection: 'offline' });
      this.reconnect();
    }, this.timing.staleMs);
  }

  private set(state: LiveState): void {
    if (state.connection === this.state.connection && state.businessDate === this.state.businessDate) return;
    this.state = state;
    this.onState(state);
  }
}
