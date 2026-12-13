import type { Kysely } from 'kysely';
import type { BackupKind, BackupReason, Database } from '../db/schema';
import { checkRestore, isSetUp, runBackup, type BackupSettings } from './backup';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

interface Log {
  info(obj: object | string, msg?: string): void;
  error(obj: object | string, msg?: string): void;
}

/** One line of the owner's backup status (BAK-4). */
export interface BackupRun {
  at: string;
  ok: boolean;
  reason: BackupReason;
  message: string;
}

export interface BackupStatus {
  /** Backups are configured on this PC (JCOMS_BACKUP_DIR) and set up (`npm run backup -- init`). */
  setUp: boolean;
  /** The last copy that worked. */
  lastCopy: string | null;
  lastBackup: BackupRun | null;
  lastCheck: BackupRun | null;
  busy: boolean;
  /** What the owner should know, or null for "Backups OK". */
  warning:
    | { kind: 'not_set_up' }
    | { kind: 'none_yet' }
    | { kind: 'failed'; at: string; message: string }
    | { kind: 'old'; since: string }
    | { kind: 'check_failed'; at: string; message: string }
    | null;
}

/**
 * When backups happen (BAK-1, BAK-3), one at a time:
 * - at start, if the last copy is over an hour old;
 * - every hour while the app runs, followed by the restore test once a week;
 * - when the app stops (Windows shutting down stops it, D31), if the last copy is over 5 minutes old.
 * Each run is written to `backup_runs` for the owner's Today (BAK-4).
 */
export class Backups {
  private chain: Promise<unknown> = Promise.resolve();
  private timer: NodeJS.Timeout | undefined;
  private running = 0;
  private stopping = false;
  /** Told after each change of status, to update the owner's screens live (set by buildApp). */
  onChange: (() => void) | undefined;

  constructor(
    private readonly db: Kysely<Database>,
    private readonly settings: BackupSettings | undefined,
    private readonly options: {
      version: string;
      log: Log;
      now?: () => Date;
      /** Backups belong on this PC (the shop, or the laptop run like it): warn the owner when they aren't set up. */
      expected?: boolean;
    },
  ) {}

  private now = () => (this.options.now ?? (() => new Date()))();

  get configured(): boolean {
    return this.settings !== undefined;
  }

  /** Runs one piece of work after the ones before it, so two never touch the repository at once. */
  private queue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.chain.then(work, work);
    this.chain = next.catch(() => {});
    return next;
  }

  private async record(kind: BackupKind, reason: BackupReason, startedAt: Date, outcome: { ok: true; snapshot: string; details: Record<string, unknown> } | { ok: false; message: string }) {
    await this.db
      .insertInto('backup_runs')
      .values({
        kind,
        reason,
        started_at: startedAt,
        finished_at: this.now(),
        ok: outcome.ok,
        message: outcome.ok ? '' : outcome.message,
        snapshot: outcome.ok ? outcome.snapshot : null,
        details: outcome.ok ? outcome.details : {},
      })
      .execute()
      .catch((error) => this.options.log.error(error, 'Could not record the backup'));
    this.onChange?.();
  }

  private run(kind: BackupKind, reason: BackupReason): Promise<boolean> {
    return this.queue(async () => {
      if (!this.settings) return false;
      const startedAt = this.now();
      this.running++;
      this.onChange?.();
      try {
        if (kind === 'backup') {
          const { snapshot, census, added } = await runBackup(this.db, this.settings, this.options.version);
          await this.record(kind, reason, startedAt, { ok: true, snapshot, details: { census, added } });
          this.options.log.info({ snapshot, added, reason }, 'Backup made');
        } else {
          const { snapshot, census } = await checkRestore(this.settings);
          await this.record(kind, reason, startedAt, { ok: true, snapshot, details: { census } });
          this.options.log.info({ snapshot }, 'Restore test passed');
        }
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.options.log.error({ err: error, reason }, kind === 'backup' ? 'Backup failed' : 'Restore test failed');
        await this.record(kind, reason, startedAt, { ok: false, message });
        return false;
      } finally {
        this.running--;
        this.onChange?.();
      }
    });
  }

  backup(reason: BackupReason): Promise<boolean> {
    return this.run('backup', reason);
  }

  checkRestore(reason: BackupReason): Promise<boolean> {
    return this.run('restore_check', reason);
  }

  private async lastOk(kind: BackupKind): Promise<Date | null> {
    const row = await this.db.selectFrom('backup_runs').select('finished_at').where('kind', '=', kind).where('ok', '=', true).orderBy('finished_at', 'desc').limit(1).executeTakeFirst();
    return row?.finished_at ?? null;
  }

  private olderThan = (at: Date | null, ms: number) => !at || this.now().getTime() - at.getTime() > ms;

  /** The hourly run: a backup, then the restore test if the last one that passed is a week old. */
  async hourly(): Promise<void> {
    if (this.stopping) return;
    const made = await this.backup('hourly');
    if (made && this.olderThan(await this.lastOk('restore_check'), 7 * DAY)) await this.checkRestore('weekly');
  }

  start(): void {
    if (!this.settings) return;
    this.timer = setInterval(() => void this.hourly(), HOUR);
    this.timer.unref();
    void (async () => {
      if (this.olderThan(await this.lastOk('backup'), HOUR)) await this.backup('start');
    })().catch((error) => this.options.log.error(error, 'Could not check the last backup'));
  }

  /** At stop: let a running backup finish, then make one more unless the last is very recent. Gives up after `limitMs`. */
  async stop(limitMs = 15_000): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    if (!this.settings || this.stopping) return;
    this.stopping = true;
    const last = async () => {
      await this.chain;
      if (this.olderThan(await this.lastOk('backup'), 5 * 60_000)) await this.backup('stop');
    };
    let timeout: NodeJS.Timeout | undefined;
    await Promise.race([last(), new Promise<void>((resolve) => (timeout = setTimeout(resolve, limitMs)))]);
    clearTimeout(timeout);
  }

  async status(): Promise<BackupStatus> {
    const setUp = this.settings !== undefined && isSetUp(this.settings);
    const latest = async (kind: BackupKind) => {
      const row = await this.db.selectFrom('backup_runs').select(['finished_at', 'ok', 'reason', 'message']).where('kind', '=', kind).orderBy('id', 'desc').limit(1).executeTakeFirst();
      return row ? { at: row.finished_at.toISOString(), ok: row.ok, reason: row.reason, message: row.message } : null;
    };
    const [lastBackup, lastCheck, lastCopyAt] = await Promise.all([latest('backup'), latest('restore_check'), this.lastOk('backup')]);
    const lastCopy = lastCopyAt?.toISOString() ?? null;

    let warning: BackupStatus['warning'] = null;
    if (!setUp) warning = this.settings || this.options.expected ? { kind: 'not_set_up' } : null;
    else if (lastBackup && !lastBackup.ok) warning = { kind: 'failed', at: lastBackup.at, message: lastBackup.message };
    else if (!lastCopyAt) warning = this.running ? null : { kind: 'none_yet' };
    else if (this.olderThan(lastCopyAt, 2 * HOUR)) warning = { kind: 'old', since: lastCopy! };
    else if (lastCheck && !lastCheck.ok) warning = { kind: 'check_failed', at: lastCheck.at, message: lastCheck.message };

    return { setUp, lastCopy, lastBackup, lastCheck, busy: this.running > 0, warning };
  }
}
