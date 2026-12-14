// Makes the app's icons from the shop's logo (docs/brand/sj-logo-original.png, D40): lifts the gold
// swan off its maroon, centres it, and draws it on a fresh maroon tile in every size the browsers,
// the iPad and the desktop shortcut need (scripts/package.mjs makes the .ico from icon-192.png).
// Runs the drawing in headless Edge, like the laptop checks. Usage: node scripts/brand-icons.mjs
// Writes apps/web/public/*.png and apps/web/src/assets/sj-mark.png, and a preview sheet into data/.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOGO = join(ROOT, 'docs', 'brand', 'sj-logo-original.png');
const WEB = join(ROOT, 'apps', 'web');

/** Runs `pageScript` in a headless Edge page with the logo loaded as `img` (a data URL, so the canvas can read it). */
async function inEdge(pngPath, pageScript) {
  const EDGE = join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe');
  const profile = mkdtempSync(join(tmpdir(), 'jcoms-icons-'));
  const child = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
  try {
    const portFile = join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !existsSync(portFile); i++) await delay(100);
    await delay(300);
    const port = readFileSync(portFile, 'utf8').split('\n')[0];
    const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((p) => p.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve) => (ws.onopen = resolve));
    const waiting = new Map();
    ws.onmessage = ({ data }) => { const m = JSON.parse(data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
    const src = 'data:image/png;base64,' + readFileSync(pngPath).toString('base64');
    const expression = `(async () => { const img = new Image(); img.src = ${JSON.stringify(src)}; await img.decode(); ${pageScript} })()`;
    const m = await new Promise((resolve) => { waiting.set(1, resolve); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })); });
    ws.close();
    if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description ?? 'page error');
    return m.result.result.value;
  } finally {
    child.kill();
    await delay(800);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {}
  }
}

const out = await inEdge(LOGO, `
  const W = img.width, H = img.height, c0 = document.createElement('canvas'); c0.width = W; c0.height = H;
  const g0 = c0.getContext('2d'); g0.drawImage(img, 0, 0); const d = g0.getImageData(0, 0, W, H).data;
  const G = (x, y) => d[(y * W + x) * 4 + 1];
  // The maroon behind the mark, by height (measured from the original: R falls from ~126 to ~60, B is ~0.24 R).
  const bgR = (y) => { const t = (y - 60) / 1134; const s = [[0,128],[0.1,110],[0.2,94],[0.3,82],[0.45,70],[0.6,64],[0.85,60],[1,52]];
    for (let i = 1; i < s.length; i++) if (t <= s[i][0]) { const [a, ra] = s[i - 1], [b, rb] = s[i]; return ra + (rb - ra) * (t - a) / (b - a); } return 52; };
  const m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d'); const md = mg.createImageData(W, H);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    const i = (y * W + x) * 4, g = d[i + 1]; if (g <= 5) continue;
    let deep = g > 40; if (deep) for (const [dx, dy] of [[2,0],[-2,0],[0,2],[0,-2],[2,2],[-2,-2],[2,-2],[-2,2]]) if (G(x + dx, y + dy) <= 40) { deep = false; break; }
    let a = 1, r = d[i], gg = g, b = d[i + 2];
    if (!deep) {
      // An edge: its true gold is the brightest nearby pixel; how much of it shows is the pixel's
      // distance from the maroon towards that gold.
      let best = -1, bi = i; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = ((y + dy) * W + x + dx) * 4; if (d[j + 1] > best) { best = d[j + 1]; bi = j; } }
      if (best < 45) continue;
      const R0 = bgR(y), B0 = 0.24 * R0, t = [d[bi] - R0, d[bi + 1] - 1, d[bi + 2] - B0], p = [d[i] - R0, d[i + 1] - 1, d[i + 2] - B0];
      a = Math.max(0, Math.min(1, (p[0] * t[0] + p[1] * t[1] + p[2] * t[2]) / (t[0] * t[0] + t[1] * t[1] + t[2] * t[2])));
      if (a < 0.02) continue; r = d[bi]; gg = d[bi + 1]; b = d[bi + 2];
    }
    md.data[i] = r; md.data[i + 1] = gg; md.data[i + 2] = b; md.data[i + 3] = Math.round(a * 255);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  mg.putImageData(md, 0, 0);
  const mw = x1 - x0 + 1, mh = y1 - y0 + 1;
  const mark = document.createElement('canvas'); mark.width = mw; mark.height = mh; mark.getContext('2d').drawImage(m, x0, y0, mw, mh, 0, 0, mw, mh);
  // Scales in halving steps so small sizes stay crisp.
  const scaled = (srcC, w, h) => { let s = srcC; while (s.width / 2 > w) { const n = document.createElement('canvas'); n.width = Math.round(s.width / 2); n.height = Math.round(s.height / 2); const ng = n.getContext('2d'); ng.imageSmoothingQuality = 'high'; ng.drawImage(s, 0, 0, n.width, n.height); s = n; }
    const o = document.createElement('canvas'); o.width = w; o.height = h; const og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(s, 0, 0, w, h); return o; };
  const fill = (g, x, y, w, h) => { const gr = g.createLinearGradient(0, y, 0, y + h);
    for (const [t, r] of [[0,128],[0.1,110],[0.2,94],[0.3,82],[0.45,70],[0.6,64],[0.85,60],[1,52]]) gr.addColorStop(t, 'rgb(' + r + ',1,' + Math.round(r * 0.24) + ')'); g.fillStyle = gr; };
  // One icon: size, the tile's margin and corner (fractions of the size; 0 = full square), the mark's height.
  const icon = (S, margin, radius, markH) => {
    const c = document.createElement('canvas'); c.width = S; c.height = S; const g = c.getContext('2d');
    const x = S * margin, w = S - 2 * x; fill(g, x, x, w, w); g.beginPath(); g.roundRect(x, x, w, w, radius * w); g.fill();
    const h = Math.round(w * markH), mwid = Math.round(h * mw / mh); g.drawImage(scaled(mark, mwid, h), Math.round((S - mwid) / 2), Math.round((S - h) / 2));
    return c;
  };
  const files = {
    'public/icon-512.png': icon(512, 0.04, 0.23, 0.74),
    'public/icon-192.png': icon(192, 0.04, 0.23, 0.74),
    'public/icon-maskable-512.png': icon(512, 0, 0, 0.6),
    'public/apple-touch-icon.png': icon(180, 0, 0, 0.68),
    'public/favicon-32.png': icon(32, 0, 0.2, 0.84),
    'public/favicon-64.png': icon(64, 0, 0.2, 0.84),
    'src/assets/sj-mark.png': scaled(mark, Math.round(176 * mw / mh), 176),
  };
  // A preview sheet: each icon on white and on dark, the maskable one inside its safe circle, the
  // mark on the menu's maroon at real size, and the tab icon at 16 and 32 px.
  const P = document.createElement('canvas'); P.width = 1400; P.height = 620; const p = P.getContext('2d');
  p.fillStyle = '#EDEDEA'; p.fillRect(0, 0, 700, 620); p.fillStyle = '#141112'; p.fillRect(700, 0, 700, 620);
  for (const [ox] of [[0], [700]]) {
    p.drawImage(files['public/icon-512.png'], ox + 20, 20, 256, 256);
    p.drawImage(files['public/icon-192.png'], ox + 296, 20, 96, 96); p.drawImage(files['public/icon-192.png'], ox + 296, 136, 48, 48);
    p.save(); p.beginPath(); p.arc(ox + 548, 148, 128, 0, 7); p.clip(); p.drawImage(files['public/icon-maskable-512.png'], ox + 420, 20, 256, 256); p.restore();
    p.drawImage(files['public/apple-touch-icon.png'], ox + 20, 300, 120, 120);
    p.drawImage(files['public/favicon-32.png'], ox + 170, 300, 16, 16); p.drawImage(files['public/favicon-32.png'], ox + 200, 300, 32, 32); p.drawImage(files['public/favicon-64.png'], ox + 250, 300, 64, 64);
  }
  p.fillStyle = '#5E0B10'; p.fillRect(20, 450, 660, 150); const mk = files['src/assets/sj-mark.png']; p.drawImage(mk, 40, 470, Math.round(44 * mk.width / mk.height), 44); p.drawImage(mk, 120, 470, Math.round(110 * mk.width / mk.height), 110);
  p.fillStyle = '#2A0A0D'; p.fillRect(720, 450, 660, 150); p.drawImage(mk, 740, 470, Math.round(44 * mk.width / mk.height), 44);
  const outFiles = {}; for (const [k, v] of Object.entries(files)) outFiles[k] = v.toDataURL('image/png');
  return { box: [x0, y0, mw, mh], files: outFiles, preview: P.toDataURL('image/png') };
`);
mkdirSync(join(WEB, 'src', 'assets'), { recursive: true });
for (const [file, url] of Object.entries(out.files)) {
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(join(WEB, file), bytes);
  console.log(`apps/web/${file}: ${bytes.length} bytes`);
}
mkdirSync(join(ROOT, 'data'), { recursive: true });
writeFileSync(join(ROOT, 'data', 'brand-preview.png'), Buffer.from(out.preview.split(',')[1], 'base64'));
console.log('Preview: data/brand-preview.png');
