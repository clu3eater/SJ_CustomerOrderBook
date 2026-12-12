import { buildApp } from './app';
import { loadConfig } from './config';
import { ensureCertificates, localServerNames } from './tls/certificates';

const config = loadConfig(process.env);

// HTTPS with the shop's own certificate, made or renewed here if needed.
const certificates = config.tlsDir
  ? await ensureCertificates(config.tlsDir, localServerNames(config.tlsIps))
  : undefined;

const app = buildApp({
  logger: true,
  version: config.version,
  https: certificates && { key: certificates.key, cert: certificates.cert },
  caCert: certificates?.caCert,
  webDir: config.webDir,
});

if (certificates) {
  const { created, caFingerprint } = certificates;
  if (created.ca) app.log.warn('Made a new shop certificate authority. Every device has to trust it once (see docs/DEVELOPMENT_PLAN.md).');
  if (created.server) app.log.info('Issued a new server certificate from the shop certificate authority');
  app.log.info({ caFingerprint }, 'HTTPS with the shop certificate');
}

const shutdown = async (signal: string) => {
  app.log.info(`${signal} received, closing`);
  await app.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ host: config.host, port: config.port });
  if (config.webDir) {
    const scheme = certificates ? 'https' : 'http';
    const host = config.host === '0.0.0.0' || config.host === '127.0.0.1' ? 'localhost' : config.host;
    app.log.info(`Open ${scheme}://${host}:${config.port}/`);
  }
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
