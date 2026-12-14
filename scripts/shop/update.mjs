// Updates the JCOMS order book on a PC that already has it (M5, safe updates). The new package's
// "Install order book.cmd" starts setup.mjs, which hands over to this when it finds the order book
// installed. The shop's data in C:\ProgramData\JCOMS stays where it is throughout.
//
// 1. A backup copy first, made by the installed program (BAK-1); its id is kept for the roll-back.
// 2. Both services stopped; the old program moved aside to C:\Program Files\JCOMS.previous and the new
//    one copied in.
// 3. The database started and its tables updated: one transaction, so a failed update changes nothing.
// 4. The order book started, and checked to answer with the new version.
//
// Anything failing after the old program was moved aside rolls back by itself: the old program goes
// back and, if the tables had changed, the database goes back to the copy from step 1. The order book
// is then left running as before the update, or stopped if it was stopped.
//
// Tests only: --test-fail copied|migrated|started fails on purpose at that point, to try the roll-back;
// "migrated" also puts the database back, as if the tables had changed.
import { cpSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  APP, PATHS, PG_SERVICE, SERVER_SERVICE,
  fail, fastStartupOff, installRuntime, letUsersStartAndStop, makeShortcut, note, ok, pgReady, psql, run,
  runningVersion, runServerScript, serviceState, startBoth, startService, stopService, waitFor, winswXml,
} from './common.mjs';

const PREVIOUS = `${APP}.previous`;

const readVersion = (folder) => {
  try {
    return readFileSync(join(folder, 'VERSION'), 'utf8').trim();
  } catch {
    return 'unknown';
  }
};

/** The newest backup copy: restic straight on the shop's backup folder, as an administrator. */
function latestCopy() {
  const r = run(PATHS.restic, ['-r', join(PATHS.backups, 'repo'), '--password-file', join(PATHS.backups, 'password.txt'),
    '--no-cache', 'snapshots', 'latest', '--host', 'jcoms', '--json']);
  try {
    const [copy] = JSON.parse(r.stdout);
    return copy && { id: copy.id, shortId: copy.short_id, time: copy.time };
  } catch {
    return undefined;
  }
}

export async function update({ source, version, testFail }) {
  if (resolve(source).toLowerCase().startsWith(resolve(APP).toLowerCase())) {
    fail('Run the update from the new package\'s folder ("Install order book.cmd"), not from the installed program.');
  }
  const from = readVersion(APP);
  console.log(`\n  JCOMS order book: updating this PC from ${from} to ${version}\n`);
  if (from === version) note(`This PC already has ${version}: it is put in again, which repairs a damaged program.`);
  if (testFail) note(`! Test run: it will fail on purpose after "${testFail}" to try the roll-back.`);
  const wasRunning = serviceState(SERVER_SERVICE) === 'RUNNING';

  // Nothing is changed before the copy is made, except Microsoft's runtime, which only ever gets newer.
  installRuntime(source);

  // 1. A backup copy first, by the installed program, while the database runs.
  const pgStarted = await startService(PG_SERVICE);
  if (pgStarted || !(await waitFor(pgReady, 120_000))) fail(`The database did not start (${pgStarted || 'no connections'}), so no copy could be made. Nothing was changed.`);
  const backup = runServerScript('backup.mjs', ['now'], from);
  if (!backup.ok) fail(`The backup copy before the update failed, so nothing was changed: ${backup.out.split(/\r?\n/).at(-1)}`);
  const copy = latestCopy();
  if (!copy) fail('The backup copy was made but could not be found again, so nothing was changed.');
  ok(`Backup copy ${copy.shortId} made, ${new Date(copy.time).toLocaleString('en-IN')}`);

  // 2. Both stopped (the database too: its programs are replaced), then the program swapped.
  if (!(await stopService(SERVER_SERVICE))) fail(`The order book did not stop. Nothing else was changed; restart the PC and try again.`);
  if (!(await stopService(PG_SERVICE))) {
    await startBoth();
    fail('The database did not stop. Nothing else was changed; restart the PC and try again.');
  }
  ok('Order book and database stopped');
  if (existsSync(PREVIOUS)) rmSync(PREVIOUS, { recursive: true, force: true });
  try {
    renameSync(APP, PREVIOUS);
  } catch (error) {
    if (wasRunning) await startBoth();
    fail(`The old program could not be moved aside (${error.code ?? error.message}): close any window or folder opened from ${APP}, then try again. Nothing else was changed.`);
  }

  let tablesChanged = false;
  try {
    cpSync(source, APP, { recursive: true });
    ok(`New program copied to ${APP}; the old one kept in ${PREVIOUS} until this succeeds`);
    if (testFail === 'copied') throw new Error('test failure after copying the new program');

    // 3. The tables.
    const pgStarted = await startService(PG_SERVICE);
    if (pgStarted || !(await waitFor(pgReady, 120_000))) throw new Error(`the database did not start with the new program (${pgStarted || 'no connections'})`);
    const migrated = runServerScript('migrate.mjs', [], version);
    if (!migrated.ok) throw new Error(`updating the tables failed (nothing was changed in them): ${migrated.out.split(/\r?\n/).at(-1)}`);
    tablesChanged = !/already up to date/i.test(migrated.out);
    ok(tablesChanged ? `Tables updated: ${migrated.out.split(/\r?\n/).map((l) => l.replace(/^\W+/, '')).join(', ')}` : 'Tables already up to date');
    if (testFail === 'migrated') {
      tablesChanged = true;
      throw new Error('test failure after updating the tables');
    }

    // 4. The order book, with the new version in its settings, and a check that it is the new one answering.
    writeFileSync(PATHS.serviceXml, winswXml(version));
    const serverStarted = await startService(SERVER_SERVICE);
    if (serverStarted) throw new Error(serverStarted);
    if (!(await waitFor(async () => (await runningVersion()) === version, 120_000))) {
      throw new Error(`the new version did not answer within 2 minutes (it says: ${(await runningVersion()) ?? 'nothing'})`);
    }
    if (testFail === 'started') throw new Error('test failure after starting the new version');
  } catch (error) {
    await rollBack({ from, copy, tablesChanged, wasRunning, reason: error.message });
  }
  ok(`Order book ${version} running and answering`);

  // The same Windows settings as a new install has, in case this version added any.
  for (const name of [PG_SERVICE, SERVER_SERVICE]) letUsersStartAndStop(name);
  fastStartupOff();
  makeShortcut();
  rmSync(PREVIOUS, { recursive: true, force: true });
  if (!wasRunning) {
    await stopService(SERVER_SERVICE);
    await stopService(PG_SERVICE);
    note('It was stopped before the update, so it is stopped again: "Start order book" starts it.');
  }
  console.log(`\n  Done: updated from ${from} to ${version}. The copy from before the update is ${copy.shortId}.`);
  if (wasRunning) console.log('  Screens already open reload by themselves.');
}

/** Puts the old program back, and the database too if its tables had changed; then fails with why. */
async function rollBack({ from, copy, tablesChanged, wasRunning, reason }) {
  console.log(`\n  × The update failed: ${reason}`);
  console.log(`    Putting back ${from}…\n`);
  try {
    if (!(await stopService(SERVER_SERVICE)) || !(await stopService(PG_SERVICE))) throw new Error('the services did not stop');
    rmSync(APP, { recursive: true, force: true });
    renameSync(PREVIOUS, APP);
    writeFileSync(PATHS.serviceXml, winswXml(from));
    ok(`Old program ${from} back in ${APP}`);
    const pgStarted = await startService(PG_SERVICE);
    if (pgStarted || !(await waitFor(pgReady, 120_000))) throw new Error(`the database did not start with the old program (${pgStarted || 'no connections'})`);
    if (tablesChanged) {
      // The copy goes into an emptied database: the restore never overwrites, and checks the counts match.
      const superPassword = readFileSync(PATHS.superuser, 'utf8').split(/\r?\n/)[1]?.trim();
      psql(superPassword, 'DROP DATABASE jcoms WITH (FORCE)');
      psql(superPassword, 'CREATE DATABASE jcoms OWNER jcoms');
      const restored = runServerScript('backup.mjs', ['restore', copy.id], from);
      if (!restored.ok) throw new Error(`putting the database back from copy ${copy.shortId} failed: ${restored.out.split(/\r?\n/).at(-1)}`);
      ok(`Database put back from the copy ${copy.shortId} made just before the update`);
    }
    const started = await startBoth();
    if (started) throw new Error(`the old version did not start: ${started}`);
    if (!wasRunning) {
      await stopService(SERVER_SERVICE);
      await stopService(PG_SERVICE);
    }
  } catch (error) {
    fail(`The update failed (${reason}), and so did putting things back: ${error.message}. ` +
      `Don't use the order book; ask for help. The old program is in ${existsSync(PREVIOUS) ? PREVIOUS : APP}, ` +
      `and the copy made just before the update is ${copy.shortId}.`);
  }
  fail(`The update failed (${reason}). ${from} is back, with the shop's data as it was${wasRunning ? ', and running' : ''}.`);
}
