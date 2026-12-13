import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { dateTime } from './format';

/** The owner's backup status, as GET /api/v1/backups gives it (apps/server/src/backup/backups.ts). */
export interface BackupRun {
  at: string;
  ok: boolean;
  reason: string;
  message: string;
}
export interface BackupStatus {
  setUp: boolean;
  lastCopy: string | null;
  lastBackup: BackupRun | null;
  lastCheck: BackupRun | null;
  busy: boolean;
  warning:
    | { kind: 'not_set_up' }
    | { kind: 'none_yet' }
    | { kind: 'failed'; at: string; message: string }
    | { kind: 'old'; since: string }
    | { kind: 'check_failed'; at: string; message: string }
    | null;
}

export const backupsKey = ['backups'] as const;

/** Owner only; reloaded live after each backup (topic `backups`). */
export function useBackups(enabled: boolean) {
  return useQuery({ queryKey: backupsKey, queryFn: () => api<BackupStatus>('GET', '/backups'), enabled });
}

/**
 * The one line the owner reads (BAK-4): "Backups OK, last copy today, 15:02", or what is wrong.
 * Null when backups don't belong on this PC (development).
 */
export function backupLine(status: BackupStatus, today: string): { ok: boolean; text: string } | null {
  const w = status.warning;
  if (!w) {
    if (!status.setUp) return null;
    if (!status.lastCopy) return { ok: true, text: 'Making the first backup…' };
    return { ok: true, text: `Backups OK, last copy ${dateTime(status.lastCopy, today)}` };
  }
  switch (w.kind) {
    case 'not_set_up':
      return { ok: false, text: 'Backups are not set up on this PC. Tell the developer.' };
    case 'none_yet':
      return { ok: false, text: 'No backup has been made yet. Tell the developer.' };
    case 'failed':
      return { ok: false, text: `The last backup failed (${dateTime(w.at, today)}). Tell the developer: ${w.message}` };
    case 'old':
      return { ok: false, text: `No backup since ${dateTime(w.since, today)}. Tell the developer.` };
    case 'check_failed':
      return { ok: false, text: `The weekly backup check failed (${dateTime(w.at, today)}). Tell the developer: ${w.message}` };
  }
}
