// Prints docs/shop-setup-guide.html to docs/JCOMS-shop-setup-guide.pdf in headless Edge (A4, the page's own
// margins, a footer with the page number), like scripts/brand-icons.mjs drives Edge.
// Usage: node scripts/print-guide.mjs [out.pdf]
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(ROOT, 'docs', 'shop-setup-guide.html');
const OUT = resolve(process.argv[2] ?? join(ROOT, 'docs', 'JCOMS-shop-setup-guide.pdf'));

const FOOTER = `<div style="width:100%; margin:0 16mm; display:flex; justify-content:space-between; font:7.5pt 'Segoe UI', sans-serif; color:#5d5753;">
  <span>JCOMS order book &middot; Setting up the order book at the shop</span>
  <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
</div>`;

const EDGE = join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe');
const profile = mkdtempSync(join(tmpdir(), 'jcoms-guide-'));
const child = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await delay(100);
  await delay(300);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => (ws.onopen = done));
  const waiting = new Map();
  const events = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } else { events.get(m.method)?.(m.params); }
  };
  let next = 0;
  const send = (method, params = {}) => new Promise((done, fail) => {
    const id = ++next;
    waiting.set(id, (m) => (m.error ? fail(new Error(`${method}: ${m.error.message}`)) : done(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Page.enable');
  const loaded = new Promise((done) => events.set('Page.loadEventFired', done));
  await send('Page.navigate', { url: pathToFileURL(SOURCE).href });
  await loaded;
  await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true });
  const pdf = await send('Page.printToPDF', {
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: FOOTER,
  });
  ws.close();
  writeFileSync(OUT, Buffer.from(pdf.data, 'base64'));
  console.log(`Wrote ${OUT}`);
} finally {
  child.kill();
  await delay(800);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {}
}
