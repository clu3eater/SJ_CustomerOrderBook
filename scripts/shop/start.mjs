// "Start order book" on the shop PC's desktop (D31): starts the database, then the order book,
// and opens it in Edge. Needs no administrator rights: the installer lets anyone signed in start both.
// If it is already running, it just opens it.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { PATHS, PG_SERVICE, SERVER_SERVICE, fail, healthy, main, ok, pgReady, startService, waitFor } from './common.mjs';

const ADDRESS = 'https://localhost/';

/** Why it didn't start, in words for whoever clicked the icon. */
function plain(what, why) {
  if (/not installed/.test(why)) return 'The order book is not installed on this PC.';
  if (/\b5\b|denied/i.test(why)) return 'Windows refused to start the order book for this user. Ask for help: it needs setting up again.';
  return `${what} did not start within 2 minutes. Restart the PC and try again; if it happens again, ask for help` +
    ` (${why || 'no answer'}; logs: ${PATHS.logs}).`;
}

await main(async () => {
  console.log('\n  Starting the order book…\n');
  if (!(await healthy())) {
    // The database first, and only once Windows says it is running: the order book depends on it.
    const pg = await startService(PG_SERVICE);
    if (pg || !(await waitFor(pgReady, 120_000))) fail(plain('The database', pg));
    ok('Database started');
    const server = await startService(SERVER_SERVICE);
    if (server || !(await waitFor(healthy, 120_000))) fail(plain('The order book', server));
  }
  ok('Order book running');
  // Edge, as set up for the order book (D7), whatever the default browser is.
  spawn('explorer.exe', [`microsoft-edge:${ADDRESS}`], { detached: true, stdio: 'ignore' }).unref();
  ok('Opening it in Edge');
});

if (process.exitCode && process.stdin.isTTY) {
  // Keep the window open so the message can be read.
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  await rl.question('\n  Press Enter to close this window. ');
  rl.close();
} else if (!process.exitCode) {
  await new Promise((r) => setTimeout(r, 1500));
}
