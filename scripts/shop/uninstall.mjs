// Removes the JCOMS order book from this PC: "Uninstall order book.cmd" (administrator).
//
//   node.exe uninstall.mjs                 removes the program, services, firewall rule, icon and certificate,
//                                          and puts Windows' Fast startup back as it was (D35);
//                                          KEEPS the shop's data in C:\ProgramData\JCOMS (orders, backups)
//   node.exe uninstall.mjs --delete-data   also deletes that data: every order and every backup on this PC
//   --yes                                  don't ask (test runs)
//
// Run it from the package folder, not from C:\Program Files\JCOMS, because that folder is deleted.
import { X509Certificate } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import {
  APP, DATA, FIREWALL_RULE, PATHS, PG_SERVICE, SERVER_SERVICE, SHORTCUT,
  fail, fastStartup, isAdmin, main, ok, run, serviceState, setFastStartup, waitFor,
} from './common.mjs';

const args = process.argv.slice(2);
const deleteData = args.includes('--delete-data');

async function confirm(question) {
  if (args.includes('--yes') || !process.stdin.isTTY) return true;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`\n  ${question} Type YES to go on: `);
  rl.close();
  return answer.trim() === 'YES';
}

await main(async () => {
  if (!isAdmin()) fail('This needs administrator rights. Start it with "Uninstall order book.cmd" and click Yes when Windows asks.');
  if (resolve(import.meta.dirname).toLowerCase().startsWith(resolve(APP).toLowerCase())) {
    fail('Run this from the package folder ("Uninstall order book.cmd"), not from the installed program.');
  }
  const question = deleteData
    ? `This removes the order book AND DELETES ALL ITS DATA on this PC: every order, payment and backup in ${DATA}.`
    : `This removes the order book from this PC. The shop's data stays in ${DATA}.`;
  if (!(await confirm(question))) fail('Stopped. Nothing was changed.');

  // The services: the order book first, then the database.
  if (serviceState(SERVER_SERVICE) !== 'missing') {
    run('sc', ['stop', SERVER_SERVICE]);
    await waitFor(() => serviceState(SERVER_SERVICE) === 'STOPPED', 60_000);
    const winsw = join(PATHS.service, `${SERVER_SERVICE}.exe`);
    const r = existsSync(winsw) ? run(winsw, ['uninstall']) : run('sc', ['delete', SERVER_SERVICE]);
    if (!r.ok) fail(`Could not remove ${SERVER_SERVICE}: ${r.out}`);
    ok(`${SERVER_SERVICE} removed`);
  }
  if (serviceState(PG_SERVICE) !== 'missing') {
    run('sc', ['stop', PG_SERVICE]);
    await waitFor(() => serviceState(PG_SERVICE) === 'STOPPED', 60_000);
    const r = run('sc', ['delete', PG_SERVICE]);
    if (!r.ok) fail(`Could not remove ${PG_SERVICE}: ${r.out}`);
    ok(`${PG_SERVICE} removed`);
  }

  run('netsh', ['advfirewall', 'firewall', 'delete', 'rule', `name=${FIREWALL_RULE}`]);
  ok('Firewall rule removed');
  rmSync(SHORTCUT, { force: true });
  ok('Desktop icon removed');

  const caFile = join(PATHS.tls, 'ca.crt');
  if (existsSync(caFile)) {
    const thumbprint = new X509Certificate(readFileSync(caFile)).fingerprint.replace(/:/g, '');
    run('certutil', ['-delstore', 'Root', thumbprint]);
    ok('This PC no longer trusts the shop certificate');
  }

  // Fast startup back as it was before the install, unless someone has changed it since (D35).
  if (existsSync(PATHS.fastStartupBefore)) {
    const before = readFileSync(PATHS.fastStartupBefore, 'utf8').trim();
    if (fastStartup() === 0 && before !== '0') setFastStartup(before === 'unset' ? undefined : Number(before));
    rmSync(PATHS.fastStartupBefore, { force: true });
    ok(before === '0' ? 'Fast startup left off, as it was before the install' : 'Fast startup back on, as it was before the install');
  }

  rmSync(APP, { recursive: true, force: true });
  rmSync(`${APP}.previous`, { recursive: true, force: true }); // left by an update that was stopped half-way
  if (existsSync(APP)) fail(`Could not delete ${APP} completely: close any window using it, then delete it by hand.`);
  ok(`Program removed (${APP})`);

  if (deleteData) {
    rmSync(DATA, { recursive: true, force: true });
    if (existsSync(DATA)) fail(`Could not delete ${DATA} completely. Delete it by hand.`);
    ok(`Data deleted (${DATA})`);
  } else {
    ok(`The shop's data is kept in ${DATA}`);
  }
  console.log('\n  Done.');
});
