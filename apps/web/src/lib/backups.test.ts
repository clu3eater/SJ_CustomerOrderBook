import { describe, expect, it } from 'vitest';
import { backupLine, type BackupStatus } from './backups';

const status = (s: Partial<BackupStatus>): BackupStatus => ({ setUp: true, lastCopy: null, lastBackup: null, lastCheck: null, busy: false, warning: null, ...s });
// 15:02 in the shop on Sunday 13 Dec 2026.
const at = '2026-12-13T09:32:00Z';

describe("the owner's backup line (BAK-4)", () => {
  it('says Backups OK with the time of the last copy', () => {
    expect(backupLine(status({ lastCopy: at }), '2026-12-13')).toEqual({ ok: true, text: 'Backups OK, last copy Sun 13 Dec, 15:02' });
  });
  it('says nothing where backups are not meant to be (development)', () => {
    expect(backupLine(status({ setUp: false }), '2026-12-13')).toBeNull();
  });
  it('says what is wrong, and to tell the developer', () => {
    expect(backupLine(status({ setUp: false, warning: { kind: 'not_set_up' } }), '2026-12-13')).toEqual({ ok: false, text: 'Backups are not set up on this PC. Tell the developer.' });
    expect(backupLine(status({ warning: { kind: 'old', since: at } }), '2026-12-14')).toEqual({ ok: false, text: 'No backup since Sun 13 Dec, 15:02. Tell the developer.' });
    expect(backupLine(status({ warning: { kind: 'failed', at, message: 'pg_dump failed: disk full' } }), '2026-12-13')?.text).toBe(
      'The last backup failed (Sun 13 Dec, 15:02). Tell the developer: pg_dump failed: disk full',
    );
  });
});
