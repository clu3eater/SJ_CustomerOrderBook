// Sets a new PIN for the owner who forgot theirs (AUTH-4). On the shop PC, "Reset owner PIN.cmd"
// (scripts/shop/owner-pin.mjs) runs this, bundled as owner-pin.mjs, with the shop's settings.
// The PIN comes in on stdin, so it never shows in a list of running programs.
// Prints "owner=<name>" when done.
import { pinSchema } from '@jcoms/domain';
import { createDb } from '../db/connect';
import { resetOwnerPin } from './owner-pin';

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

const url = process.env.JCOMS_DATABASE_URL;
if (!url) stop('JCOMS_DATABASE_URL is not set.');

let typed = '';
for await (const chunk of process.stdin) typed += String(chunk);
const pin = pinSchema.safeParse(typed.trim());
if (!pin.success) stop('The PIN is 4 digits.');

const db = createDb(url, 1);
try {
  const name = await resetOwnerPin(db, pin.data, new Date());
  if (name === undefined) {
    console.error('There is no owner yet. Open the order book on the shop PC to set one up.');
    process.exitCode = 1;
  } else {
    console.log(`owner=${name}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await db.destroy();
}
