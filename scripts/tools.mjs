// The programs the shop PC needs besides Node.js and PostgreSQL, fetched into data/tools (git-ignored).
// The shop installer (M5) bundles the same files, at these versions.
//
//   npm run tools
//
// - WinSW: runs the Node.js server as a Windows service (Windows 10 Home has no other way to).
//   The self-contained build, so nothing depends on which .NET the PC has.
// - restic: encrypted, checked backups to the PC, the USB drive and online storage (BAK-1…5, M5).
//
// Each download is checked against the SHA-256 published with the release; a mismatch is never used.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
export const TOOLS_DIR = join(ROOT, 'data', 'tools');

export const TOOLS = [
  {
    name: 'WinSW',
    version: '2.14.2',
    url: 'https://github.com/winsw/winsw/releases/download/v2.14.2/WinSW-x64.exe',
    sha256: '77bc980a0ad882ada588d7682ad4281fcdf4a540e6dd599e35d3a28d1f622448',
    file: join('winsw', 'WinSW-x64.exe'),
  },
  {
    name: 'restic',
    version: '0.20.0',
    url: 'https://github.com/restic/restic/releases/download/v0.20.0/restic_0.20.0_windows_amd64.zip',
    sha256: 'bba9061c3dce081701ab353ec8cb73a78be73b71a538aad560f2d1067602b7fe',
    file: join('restic', 'restic.exe'),
    unzipped: 'restic_0.20.0_windows_amd64.exe',
  },
];

export const toolPath = (name) => join(TOOLS_DIR, TOOLS.find((t) => t.name === name).file);

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

async function fetchTool(tool) {
  const target = join(TOOLS_DIR, tool.file);
  const stamp = `${target}.version`;
  if (existsSync(target) && existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === tool.version) {
    return console.log(`✓ ${tool.name} ${tool.version} already there`);
  }
  const dir = join(target, '..');
  mkdirSync(dir, { recursive: true });
  console.log(`Downloading ${tool.name} ${tool.version}…`);
  const response = await fetch(tool.url);
  if (!response.ok) throw new Error(`${tool.name}: download failed, HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const got = sha256(bytes);
  if (got !== tool.sha256) throw new Error(`${tool.name}: checksum mismatch (expected ${tool.sha256}, got ${got}). Not used.`);

  if (tool.unzipped) {
    const zip = join(dir, 'download.zip');
    writeFileSync(zip, bytes);
    const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
    const r = spawnSync(tar, ['-xf', zip, '-C', dir], { stdio: 'inherit' });
    rmSync(zip);
    if (r.status !== 0 || !existsSync(join(dir, tool.unzipped))) throw new Error(`${tool.name}: unpacking failed`);
    rmSync(target, { force: true });
    renameSync(join(dir, tool.unzipped), target);
    for (const f of readdirSync(dir)) if (!f.endsWith('.exe') && !f.endsWith('.version')) rmSync(join(dir, f), { recursive: true, force: true });
  } else {
    writeFileSync(target, bytes);
  }
  writeFileSync(stamp, tool.version);
  console.log(`✓ ${tool.name} ${tool.version} (checksum verified) → data/tools/${tool.file.replace(/\\/g, '/')}`);
}

// Run as a command; scripts/service.mjs only imports toolPath.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const tool of TOOLS) await fetchTool(tool);
  // Show that each one runs.
  // WinSW only runs next to its settings file (made by scripts/service.mjs), so read the version stamped in the file.
  const winsw = spawnSync('powershell.exe', ['-NoProfile', '-Command', `(Get-Item '${toolPath('WinSW')}').VersionInfo.FileVersion`], { encoding: 'utf8', windowsHide: true });
  const restic = spawnSync(toolPath('restic'), ['version'], { encoding: 'utf8', windowsHide: true });
  console.log(`  WinSW reports: ${(winsw.stdout || winsw.stderr).trim().split('\n')[0]}`);
  console.log(`  restic reports: ${(restic.stdout || restic.stderr).trim().split('\n')[0]}`);
}
