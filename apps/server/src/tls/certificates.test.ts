import { X509Certificate } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from 'node:tls';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureCertificates, FILES, isPrivateIPv4, issueServerCertificate, localServerNames, type ServerNames } from './certificates';

const NAMES: ServerNames = { dns: ['localhost'], ips: ['127.0.0.1', '::1', '192.168.1.50'] };
const DAY = 86_400_000;

/** Serves `cert` on 127.0.0.1 and connects to it trusting only `caCert`. Resolves on success, rejects with the TLS error. */
async function handshake(caCert: string, key: string, cert: string, servername?: string): Promise<void> {
  const server = createServer({ key, cert }, (_req, res) => res.end('ok'));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await new Promise<void>((resolve, reject) => {
      const socket = connect({ host: '127.0.0.1', port, ca: caCert, servername }, () => {
        socket.end();
        resolve();
      });
      socket.on('error', reject);
    });
  } finally {
    server.close();
  }
}

describe('shop certificates', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'jcoms-tls-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('creates a CA and a server certificate that a device trusting the CA accepts', async () => {
    const c = await ensureCertificates(dir, NAMES);
    expect(c.created).toEqual({ ca: true, server: true });
    for (const f of Object.values(FILES)) expect(existsSync(join(dir, f))).toBe(true);

    await handshake(c.caCert, c.key, c.cert, 'localhost'); // by name
    await handshake(c.caCert, c.key, c.cert); // by IP address, 127.0.0.1

    const ca = new X509Certificate(c.caCert);
    expect(ca.ca).toBe(true);
    expect(ca.subject).toContain('JCOMS shop certificate');
    expect(c.caFingerprint).toBe(ca.fingerprint256);
    const server = new X509Certificate(c.cert);
    expect(server.ca).toBe(false);
    expect(server.checkIP('192.168.1.50')).toBe('192.168.1.50');
    expect(server.checkIP('::1')).toBeDefined();
  });

  it('is refused by a device that does not trust the CA', async () => {
    const c = await ensureCertificates(dir, NAMES);
    const other = await ensureCertificates(join(dir, 'other'), NAMES);
    await expect(handshake(other.caCert, c.key, c.cert, 'localhost')).rejects.toThrow();
  });

  it('reuses the certificates on the next start', async () => {
    const first = await ensureCertificates(dir, NAMES);
    const second = await ensureCertificates(dir, NAMES);
    expect(second.created).toEqual({ ca: false, server: false });
    expect(second.cert).toBe(first.cert);
    expect(second.caCert).toBe(first.caCert);
  });

  it('reissues from the same CA when the address changes, keeping the old address too', async () => {
    const first = await ensureCertificates(dir, NAMES);
    const moved = await ensureCertificates(dir, { ...NAMES, ips: ['127.0.0.1', '::1', '10.0.0.7'] });
    expect(moved.created).toEqual({ ca: false, server: true });
    expect(moved.caCert).toBe(first.caCert);
    const cert = new X509Certificate(moved.cert);
    expect(cert.checkIP('10.0.0.7')).toBe('10.0.0.7');
    expect(cert.checkIP('192.168.1.50')).toBe('192.168.1.50');
    await handshake(first.caCert, moved.key, moved.cert, 'localhost'); // devices set up before still trust it
  });

  it('reissues 30 days before the end date, and not before', async () => {
    const first = await ensureCertificates(dir, NAMES);
    const end = new X509Certificate(first.cert).validToDate.getTime();
    expect((end - Date.now()) / DAY).toBeGreaterThan(390);
    expect((await ensureCertificates(dir, NAMES, new Date(end - 31 * DAY))).created.server).toBe(false);
    expect((await ensureCertificates(dir, NAMES, new Date(end - 29 * DAY))).created.server).toBe(true);
  });

  it('reissues a certificate whose key does not match (a half-written pair)', async () => {
    await ensureCertificates(dir, NAMES);
    const other = await ensureCertificates(join(dir, 'other'), NAMES);
    writeFileSync(join(dir, FILES.key), other.key);
    expect((await ensureCertificates(dir, NAMES)).created.server).toBe(true);
  });

  it('never replaces a CA whose key is missing, because devices may trust it', async () => {
    const first = await ensureCertificates(dir, NAMES);
    rmSync(join(dir, FILES.caKey));
    await expect(ensureCertificates(dir, NAMES)).rejects.toThrow(/ca\.key is missing/);
    expect(readFileSync(join(dir, FILES.caCert), 'utf8')).toBe(first.caCert);
  });

  it('starts again when only a CA key was left behind (no device can trust it yet)', async () => {
    await ensureCertificates(dir, NAMES);
    rmSync(join(dir, FILES.caCert));
    expect((await ensureCertificates(dir, NAMES)).created).toEqual({ ca: true, server: true });
  });

  describe('the CA is limited to this PC and private addresses', () => {
    it.each([
      ['a real website name', { dns: ['bank.example.com'], ips: [] }, 'bank.example.com'],
      ['a public IP address', { dns: [], ips: ['8.8.8.8'] }, undefined],
    ])('a certificate it issues for %s is refused', async (_label, names, servername) => {
      const c = await ensureCertificates(dir, NAMES);
      const caKey = readFileSync(join(dir, FILES.caKey), 'utf8');
      const forged = await issueServerCertificate({ certPem: c.caCert, keyPem: caKey }, names);
      // Connecting by IP to 127.0.0.1 would fail on the name anyway, so check the chain itself:
      // OpenSSL must reject the certificate for breaking the CA's name constraints.
      await expect(handshake(c.caCert, forged.keyPem, forged.certPem, servername)).rejects.toThrow(/subtree|violation/i);
    });
  });

  it('knows which addresses are private', () => {
    expect(['10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.0.10', '127.0.0.1'].every(isPrivateIPv4)).toBe(true);
    expect(['8.8.8.8', '172.32.0.1', '192.169.0.1', '169.254.1.1', '::1', 'shop'].some(isPrivateIPv4)).toBe(false);
  });

  it('collects this PC\'s names and refuses a public fixed address', () => {
    const names = localServerNames(['192.168.1.50']);
    expect(names.dns).toEqual(['localhost']);
    expect(names.ips).toEqual(expect.arrayContaining(['127.0.0.1', '::1', '192.168.1.50']));
    expect(() => localServerNames(['8.8.8.8'])).toThrow(/not a private/);
  });
});
