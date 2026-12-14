import { resolve } from 'node:path';

export interface Config {
  host: string;
  port: number;
  version: string;
  /** Folder holding the shop certificates (tls/certificates.ts). HTTPS is on when this is set. */
  tlsDir: string | undefined;
  /** Fixed private addresses always put in the certificate: the shop PC's address on the router. */
  tlsIps: string[];
  /** The built screens (apps/web/dist). Served by this server when set; in development Vite serves them. */
  webDir: string | undefined;
  /** PostgreSQL. On the laptop it comes from data/dev.env (npm run db:setup). */
  databaseUrl: string | undefined;
  /**
   * Backups (BAK-1…3, D34): the folder holding the restic repository and its password, restic.exe,
   * and the folder with pg_dump and pg_restore. Backups are off unless all three are set.
   */
  backup: { dir: string; restic: string; pgBin: string } | undefined;
}

/**
 * Settings come from environment variables only (no hard-coded paths). Relative paths
 * are taken from the folder the server starts in.
 * - Development (`npm run dev:server`): plain HTTP on this PC only, for Vite to pass /api to.
 * - Like the shop (`npm run shop`, apps/server/laptop-shop.env): HTTPS and the built screens.
 */
export function loadConfig(env: NodeJS.ProcessEnv, cwd = process.cwd()): Config {
  const port = Number(env.JCOMS_PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`JCOMS_PORT must be a port number, got "${env.JCOMS_PORT}"`);
  }
  const path = (value: string | undefined) => (value ? resolve(cwd, value) : undefined);
  return {
    host: env.JCOMS_HOST ?? '127.0.0.1',
    port,
    // The shop package writes JCOMS_VERSION into its settings; npm scripts give the package version.
    version: env.JCOMS_VERSION ?? env.npm_package_version ?? '0.0.0',
    tlsDir: path(env.JCOMS_TLS_DIR),
    tlsIps: (env.JCOMS_TLS_IPS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    webDir: path(env.JCOMS_WEB_DIR),
    databaseUrl: env.JCOMS_DATABASE_URL || undefined,
    backup:
      env.JCOMS_BACKUP_DIR && env.JCOMS_RESTIC && env.JCOMS_PG_BIN
        ? { dir: path(env.JCOMS_BACKUP_DIR)!, restic: path(env.JCOMS_RESTIC)!, pgBin: path(env.JCOMS_PG_BIN)! }
        : undefined,
  };
}
