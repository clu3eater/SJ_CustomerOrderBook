// A new PIN for the owner who forgot theirs: "Reset owner PIN.cmd" (administrator, AUTH-4).
// The owner types the new PIN twice; the installed server's owner-pin.mjs saves it with the
// server's own PIN scrambling, unlocks the owner and signs them out on every device.
// Starts the order book first if it isn't running.
//
//   node.exe owner-pin.mjs              asks for the PIN
//   node.exe owner-pin.mjs --pin 1234   doesn't ask (test runs)
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { PATHS, exitText, fail, healthy, isAdmin, main, note, ok, run, startBoth } from './common.mjs';

const args = process.argv.slice(2);

async function askPin() {
  const given = args.indexOf('--pin');
  if (given >= 0) {
    const pin = args[given + 1] ?? '';
    if (!/^\d{4}$/.test(pin)) fail('The PIN is 4 digits.');
    return pin;
  }
  if (!process.stdin.isTTY) fail('Start it with "Reset owner PIN.cmd", so the owner can type the PIN.');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log('\n  Only the owner should see the screen now.');
    for (;;) {
      const pin = (await rl.question('\n  New 4-digit PIN for the owner: ')).trim();
      if (!/^\d{4}$/.test(pin)) {
        note('The PIN is 4 digits. Try again.');
        continue;
      }
      if ((await rl.question('  The same PIN again: ')).trim() === pin) return pin;
      note('The two PINs differ. Try again.');
    }
  } finally {
    rl.close();
  }
}

await main(async () => {
  if (!isAdmin()) fail('This needs administrator rights. Start it with "Reset owner PIN.cmd" and click Yes when Windows asks.');
  if (!existsSync(PATHS.settings)) fail('The order book is not installed on this PC.');
  const script = join(PATHS.server, 'owner-pin.mjs');
  if (!existsSync(script)) fail('The order book on this PC is older than this package. Update it first with "Install order book.cmd".');

  const pin = await askPin();
  console.log('');
  if (!(await healthy())) {
    const why = await startBoth();
    if (why) fail(`Could not start the order book: ${why}. Nothing was changed.`);
    ok('Order book started');
  }

  const r = run(PATHS.node, [`--env-file=${PATHS.settings}`, script], { input: `${pin}\n` });
  if (!r.ok) fail(`The new PIN was not saved: ${r.out || exitText(r.status)}`);
  const name = /^owner=(.*)$/m.exec(r.stdout)?.[1]?.trim() ?? 'the owner';
  ok(`New PIN saved for ${name}`);
  note(`${name} is signed out on every device. Sign in again with the new PIN.`);
});
