export interface Config {
  host: string;
  port: number;
  version: string;
}

/**
 * Settings come from environment variables only (no hard-coded paths).
 * Development listens on this PC only; the shop install will listen on the
 * shop network over HTTPS (milestone M0/M1).
 */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const port = Number(env.JCOMS_PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`JCOMS_PORT must be a port number, got "${env.JCOMS_PORT}"`);
  }
  return {
    host: env.JCOMS_HOST ?? '127.0.0.1',
    port,
    version: env.npm_package_version ?? '0.0.0',
  };
}
