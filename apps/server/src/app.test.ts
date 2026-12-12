import { X509Certificate } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { loadConfig } from './config';
import { ensureCertificates } from './tls/certificates';

describe('server', () => {
  const app = buildApp({ version: '1.2.3', now: () => new Date('2026-12-10T19:00:00Z') });
  afterAll(async () => {
    await app.close();
  });

  it('reports health with the shop business date', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      version: '1.2.3',
      serverTime: '2026-12-10T19:00:00.000Z',
      businessDate: '2026-12-11',
    });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('answers unknown routes with 404', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/nothing-here' });
    expect(response.statusCode).toBe(404);
  });

  it('offers no screens or certificate unless told to', async () => {
    expect((await app.inject({ method: 'GET', url: '/' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/shop-certificate.crt' })).statusCode).toBe(404);
  });
});

describe('server, set up like the shop', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jcoms-app-'));
  const web = join(dir, 'web');
  mkdirSync(join(web, 'assets'), { recursive: true });
  writeFileSync(join(web, 'index.html'), '<!DOCTYPE html><title>JCOMS</title>');
  writeFileSync(join(web, 'assets', 'index-abc123.js'), 'console.log(1)');
  writeFileSync(join(web, 'manifest.webmanifest'), '{}');
  const certs = await ensureCertificates(join(dir, 'tls'), { dns: ['localhost'], ips: ['127.0.0.1'] });

  const app = buildApp({ webDir: web, caCert: certs.caCert, https: { key: certs.key, cert: certs.cert } });
  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('serves the screens, checking index.html on every load so updates show at once', async () => {
    const response = await app.inject({ method: 'GET', url: '/' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('<title>JCOMS</title>');
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('lets devices keep the hashed files for good', async () => {
    const response = await app.inject({ method: 'GET', url: '/assets/index-abc123.js' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('still answers the API', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v1/health' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/nothing-here' })).statusCode).toBe(404);
  });

  it('offers the shop certificate for a new device to trust', async () => {
    const response = await app.inject({ method: 'GET', url: '/shop-certificate.crt' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('application/x-x509-ca-cert');
    expect(new X509Certificate(response.rawPayload).fingerprint256).toBe(certs.caFingerprint);
  });

  it('answers over HTTPS to a device that trusts the shop certificate', async () => {
    await app.listen({ host: '127.0.0.1', port: 0 });
    const { port } = app.server.address() as { port: number };
    const { request } = await import('node:https');
    const body = await new Promise<string>((resolve, reject) => {
      request({ host: '127.0.0.1', port, path: '/api/v1/health', ca: certs.caCert, servername: 'localhost' }, (res) => {
        let text = '';
        res.on('data', (chunk) => (text += chunk));
        res.on('end', () => resolve(text));
      })
        .on('error', reject)
        .end();
    });
    expect(JSON.parse(body)).toMatchObject({ status: 'ok' });
  });
});

describe('settings', () => {
  it('defaults to plain HTTP on this PC only, port 4000', () => {
    expect(loadConfig({}, 'C:\\jcoms')).toEqual({
      host: '127.0.0.1',
      port: 4000,
      version: '0.0.0',
      tlsDir: undefined,
      tlsIps: [],
      webDir: undefined,
    });
  });

  it('takes folders relative to where the server starts, and fixed addresses as a list', () => {
    const config = loadConfig({ JCOMS_TLS_DIR: 'tls', JCOMS_WEB_DIR: 'C:\\web', JCOMS_TLS_IPS: '192.168.1.50, 10.0.0.2' }, 'C:\\jcoms');
    expect(config.tlsDir).toBe(join('C:\\jcoms', 'tls'));
    expect(config.webDir).toBe('C:\\web');
    expect(config.tlsIps).toEqual(['192.168.1.50', '10.0.0.2']);
  });

  it('refuses a port that is not a number', () => {
    expect(() => loadConfig({ JCOMS_PORT: 'shop' })).toThrow(/JCOMS_PORT/);
  });
});
