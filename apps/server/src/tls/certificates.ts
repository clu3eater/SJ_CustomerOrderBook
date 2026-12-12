// The shop's own HTTPS certificates (M0 laptop check; installed for real in M5).
//
// Edge only installs the app, and the iPad only keeps it on the home screen, over HTTPS
// with a certificate the device trusts. There is no public name for a PC on the shop's
// network, so the shop PC makes its own certificate authority (CA) once, each device
// trusts that CA once, and the CA issues the server's certificate. The server certificate
// is reissued automatically, from the same CA, when it gets near its end date or the
// PC's address changes, so devices never have to be set up again.
//
// The CA is limited (name constraints) to this PC and private network addresses, so even
// if its key were copied it could not be used to pretend to be a real website.
import { createPrivateKey, type webcrypto, X509Certificate } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { hostname, networkInterfaces } from 'node:os';
import { isIPv4, isIPv6 } from 'node:net';
import { join } from 'node:path';
import 'reflect-metadata'; // needed by @peculiar/x509 (its tsyringe dependency), before it loads
import * as x509 from '@peculiar/x509';

const DAY = 86_400_000;
const CA_DAYS = 3653; // 10 years: devices trust it once
const SERVER_DAYS = 397; // within every browser's and Apple's limits for server certificates
const RENEW_DAYS = 30; // reissue when fewer days than this are left
const BACKDATE_DAYS = 1; // a device whose clock runs a little behind still accepts a new certificate

const ALG = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' } as const;

export const FILES = { caCert: 'ca.crt', caKey: 'ca.key', cert: 'server.crt', key: 'server.key' } as const;

/** The names a device may use to reach the server. Only localhost and IP addresses (see the CA's limits). */
export interface ServerNames {
  dns: string[];
  ips: string[];
}

export interface ShopCertificates {
  /** PEM, for the HTTPS server. */
  key: string;
  cert: string;
  /** PEM of the CA, for devices to trust and for tests to connect with. */
  caCert: string;
  /** SHA-256 fingerprint of the CA, to compare by eye on a device that is being set up. */
  caFingerprint: string;
  /** What happened on this start, for the log. */
  created: { ca: boolean; server: boolean };
}

/** True for 10/8, 172.16/12, 192.168/16 and 127/8: the addresses the CA may issue for. */
export function isPrivateIPv4(ip: string): boolean {
  if (!isIPv4(ip)) return false;
  const [a = 0, b = 0] = ip.split('.').map(Number);
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** localhost, loopback, every private IPv4 address this PC has now, plus any fixed ones from settings. */
export function localServerNames(extraIps: string[] = []): ServerNames {
  const lan = Object.values(networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal && isPrivateIPv4(a.address))
    .map((a) => a!.address);
  for (const ip of extraIps) {
    if (!isPrivateIPv4(ip)) throw new Error(`JCOMS_TLS_IPS: "${ip}" is not a private IPv4 address (10.x, 172.16–31.x or 192.168.x)`);
  }
  return { dns: ['localhost'], ips: unique(['127.0.0.1', '::1', ...extraIps, ...lan]) };
}

/**
 * Loads the certificates from `dir`, creating or reissuing what is needed.
 * Never replaces a CA that devices may already trust: if its key is lost it stops with an error.
 */
export async function ensureCertificates(dir: string, names: ServerNames, now = new Date()): Promise<ShopCertificates> {
  mkdirSync(dir, { recursive: true });
  const path = (name: keyof typeof FILES) => join(dir, FILES[name]);
  const created = { ca: false, server: false };

  // 1. The CA.
  if (existsSync(path('caCert')) && !existsSync(path('caKey'))) {
    throw new Error(
      `${path('caKey')} is missing but ${path('caCert')} exists. Devices may trust this CA, so it is not replaced. ` +
        'Restore ca.key from a backup, or delete ca.crt to start again (every device then has to trust the new CA).',
    );
  }
  if (!existsSync(path('caCert'))) {
    // A key without a certificate was never handed to any device: safe to start again.
    const ca = await createCa(now);
    writeAtomic(path('caKey'), ca.keyPem);
    writeAtomic(path('caCert'), ca.certPem);
    created.ca = true;
  }
  const caCertPem = readFileSync(path('caCert'), 'utf8');
  const caKeyPem = readFileSync(path('caKey'), 'utf8');
  const caNode = new X509Certificate(caCertPem);
  if (!caNode.checkPrivateKey(createPrivateKey(caKeyPem))) {
    throw new Error(`${path('caKey')} does not belong to ${path('caCert')}. Restore the matching pair from a backup.`);
  }

  // 2. The server certificate.
  let wanted = names;
  if (existsSync(path('cert')) && existsSync(path('key'))) {
    const certPem = readFileSync(path('cert'), 'utf8');
    const keyPem = readFileSync(path('key'), 'utf8');
    if (serverCertificateIsGood(certPem, keyPem, caNode, names, now)) {
      return { key: keyPem, cert: certPem, caCert: caCertPem, caFingerprint: caNode.fingerprint256, created };
    }
    // Keep the names the old certificate had, so an address that was missing at start-up
    // (network not up yet) is never dropped once it has been seen.
    wanted = mergeNames(names, namesIn(certPem));
  }
  const server = await issueServerCertificate({ certPem: caCertPem, keyPem: caKeyPem }, wanted, now);
  writeAtomic(path('key'), server.keyPem);
  writeAtomic(path('cert'), server.certPem);
  created.server = true;
  return { key: server.keyPem, cert: server.certPem, caCert: caCertPem, caFingerprint: caNode.fingerprint256, created };
}

function serverCertificateIsGood(certPem: string, keyPem: string, ca: X509Certificate, names: ServerNames, now: Date): boolean {
  try {
    const cert = new X509Certificate(certPem);
    if (!cert.verify(ca.publicKey)) return false; // issued by another CA
    if (!cert.checkPrivateKey(createPrivateKey(keyPem))) return false; // half-written pair
    if (cert.validFromDate.getTime() > now.getTime()) return false;
    if (cert.validToDate.getTime() - now.getTime() < RENEW_DAYS * DAY) return false;
    return names.dns.every((n) => cert.checkHost(n) !== undefined) && names.ips.every((ip) => cert.checkIP(ip) !== undefined);
  } catch {
    return false;
  }
}

async function createCa(now: Date): Promise<{ certPem: string; keyPem: string }> {
  const keys = (await crypto.subtle.generateKey(ALG, true, ['sign', 'verify'])) as webcrypto.CryptoKeyPair;
  const cert = await x509.X509CertificateGenerator.createSelfSigned({
    serialNumber: randomSerial(),
    name: `CN=JCOMS shop certificate for ${safeHostname()} made ${now.toISOString().slice(0, 10)}, O=JCOMS`,
    notBefore: new Date(now.getTime() - BACKDATE_DAYS * DAY),
    notAfter: new Date(now.getTime() + CA_DAYS * DAY),
    signingAlgorithm: ALG,
    keys,
    extensions: [
      new x509.BasicConstraintsExtension(true, 0, true),
      new x509.KeyUsagesExtension(x509.KeyUsageFlags.keyCertSign | x509.KeyUsageFlags.cRLSign, true),
      await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
      new x509.Extension('2.5.29.30', true, nameConstraintsDer()),
    ],
  });
  return { certPem: cert.toString('pem'), keyPem: await privateKeyPem(keys.privateKey) };
}

/** Exported for tests, which also use it to prove the CA refuses names outside its limits. */
export async function issueServerCertificate(
  ca: { certPem: string; keyPem: string },
  names: ServerNames,
  now = new Date(),
): Promise<{ certPem: string; keyPem: string }> {
  const caCert = new x509.X509Certificate(ca.certPem);
  const caKey = await crypto.subtle.importKey('pkcs8', x509.PemConverter.decodeFirst(ca.keyPem), ALG, false, ['sign']);
  const keys = (await crypto.subtle.generateKey(ALG, true, ['sign', 'verify'])) as webcrypto.CryptoKeyPair;
  const cert = await x509.X509CertificateGenerator.create({
    serialNumber: randomSerial(),
    subject: 'CN=JCOMS server, O=JCOMS',
    issuer: caCert.subject,
    notBefore: new Date(now.getTime() - BACKDATE_DAYS * DAY),
    notAfter: new Date(now.getTime() + SERVER_DAYS * DAY),
    signingAlgorithm: ALG,
    signingKey: caKey,
    publicKey: keys.publicKey,
    extensions: [
      new x509.BasicConstraintsExtension(false, undefined, true),
      new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true),
      new x509.ExtendedKeyUsageExtension([x509.ExtendedKeyUsage.serverAuth], false),
      new x509.SubjectAlternativeNameExtension(
        [...names.dns.map((value) => ({ type: 'dns' as const, value })), ...names.ips.map((value) => ({ type: 'ip' as const, value }))],
        false,
      ),
      await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
      await x509.AuthorityKeyIdentifierExtension.create(caCert),
    ],
  });
  return { certPem: cert.toString('pem'), keyPem: await privateKeyPem(keys.privateKey) };
}

/** The names in an existing server certificate. */
function namesIn(certPem: string): ServerNames {
  const san = new X509Certificate(certPem).subjectAltName ?? '';
  const dns: string[] = [];
  const ips: string[] = [];
  for (const part of san.split(', ')) {
    if (part.startsWith('DNS:')) dns.push(part.slice(4));
    else if (part.startsWith('IP Address:')) ips.push(normaliseIp(part.slice(11)));
  }
  return { dns, ips };
}

function mergeNames(a: ServerNames, b: ServerNames): ServerNames {
  return {
    dns: unique([...a.dns, ...b.dns]),
    ips: unique([...a.ips, ...b.ips].map(normaliseIp)).filter((ip) => ip === '::1' || isPrivateIPv4(ip)),
  };
}

function normaliseIp(ip: string): string {
  return isIPv6(ip) ? new URL(`http://[${ip}]/`).hostname.slice(1, -1) : ip;
}

/**
 * NameConstraints (RFC 5280 §4.2.1.10), DER-encoded by hand because the library has no class
 * for it: permitted names are localhost, 127/8, 10/8, 172.16/12, 192.168/16 and ::1.
 * The tests check it works by having Node's TLS refuse a certificate for any other name.
 */
function nameConstraintsDer(): Uint8Array {
  const tlv = (tag: number, ...parts: Uint8Array[]): Uint8Array => {
    const body = concat(parts);
    const n = body.length;
    const head = n < 0x80 ? [tag, n] : n < 0x100 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 0xff];
    return concat([Uint8Array.from(head), body]);
  };
  const subtree = (generalName: Uint8Array) => tlv(0x30, generalName); // GeneralSubtree ::= SEQUENCE { base }
  const dnsName = (name: string) => tlv(0x82, new TextEncoder().encode(name)); // [2] IA5String
  const ipRange = (bytes: number[]) => tlv(0x87, Uint8Array.from(bytes)); // [7] address + mask
  const v6Loopback = [...Array(15).fill(0), 1, ...Array(16).fill(0xff)];
  const permitted = [
    subtree(dnsName('localhost')),
    subtree(ipRange([127, 0, 0, 0, 255, 0, 0, 0])),
    subtree(ipRange([10, 0, 0, 0, 255, 0, 0, 0])),
    subtree(ipRange([172, 16, 0, 0, 255, 240, 0, 0])),
    subtree(ipRange([192, 168, 0, 0, 255, 255, 0, 0])),
    subtree(ipRange(v6Loopback)),
  ];
  return tlv(0x30, tlv(0xa0, ...permitted)); // NameConstraints ::= SEQUENCE { permittedSubtrees [0] }
}

async function privateKeyPem(key: CryptoKey): Promise<string> {
  return x509.PemConverter.encode(await crypto.subtle.exportKey('pkcs8', key), 'PRIVATE KEY');
}

function randomSerial(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[0] = bytes[0]! & 0x7f; // positive
  return Buffer.from(bytes).toString('hex');
}

/** The PC's name, for the CA's display name only. */
function safeHostname(): string {
  return hostname().replace(/_/g, ' ').replace(/[^A-Za-z0-9 .-]/g, '').slice(0, 40) || 'the shop PC';
}

function writeAtomic(file: string, content: string): void {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, content, { mode: 0o600 });
  renameSync(tmp, file);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}
