// SPDX-License-Identifier: AGPL-3.0-only
import { DEFAULT_PORT, RegistrationMode } from '@romme/api';

export interface TlsConfig {
  certFile: string;
  keyFile: string;
  /** How often the certificate files are checked for changes. */
  pollIntervalMs: number;
}

export interface ServerConfig {
  host: string;
  port: number;
  databaseUrl: string;
  /** null = plain HTTP, only allowed with ROMME_ALLOW_HTTP=true (local testing). */
  tls: TlsConfig | null;
  registration: RegistrationMode;
  /** Trust X-Forwarded-For (only behind your own reverse proxy). */
  trustProxy: boolean;
  /** Link to the operator's privacy policy, shown in the app. */
  privacyUrl: string | null;
  /** Directory with the built web app (served at /), or null to serve only the API. */
  webDir: string | null;
  /** Downloadable background music (3.5.5), served at /music/ if present (Docker image: /app/music). */
  musicDir: string | null;
  /** Send Strict-Transport-Security (only with TLS). */
  hsts: boolean;
  /** Contact for push services (VAPID, RFC 8292): mailto: or https:, null = project page. */
  pushContact: string | null;
  /** Public address, e.g. https://romme.example.de:7843 – needed for crossplay (null = crossplay off). */
  publicUrl: string | null;
  /** Trust every server of the public list servers.json (besides the operator's own partners). */
  trustPublicList: boolean;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  /** Network of the expert bots: null = the one shipped with the server, "off" = no expert level, else a file. */
  expertWeights?: string | null;
  /** The operator's ntfy server for notifications via the ntfy app (4.5.2), e.g. https://ntfy.example.de; null = off. */
  ntfyUrl?: string | null;
  /** Access token for publishing to that ntfy server, if it requires one. */
  ntfyToken?: string | null;
}

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid configuration:\n- ${problems.join('\n- ')}`);
  }
}

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

/** Reads the configuration from environment variables (see deploy/.env.example). */
export function loadConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const problems: string[] = [];

  const port = Number(env.ROMME_LISTEN_PORT ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('ROMME_LISTEN_PORT must be 1–65535');

  const databaseUrl = env.DATABASE_URL ?? '';
  if (!databaseUrl) problems.push('DATABASE_URL is required');

  const certFile = env.ROMME_TLS_CERT_FILE;
  const keyFile = env.ROMME_TLS_KEY_FILE;
  const allowHttp = env.ROMME_ALLOW_HTTP === 'true';
  let tls: TlsConfig | null = null;
  if (certFile && keyFile) {
    const poll = Number(env.ROMME_TLS_POLL_MS ?? 60_000);
    tls = { certFile, keyFile, pollIntervalMs: Number.isFinite(poll) && poll > 0 ? poll : 60_000 };
  } else if (certFile || keyFile) {
    problems.push('Set both ROMME_TLS_CERT_FILE and ROMME_TLS_KEY_FILE');
  } else if (!allowHttp) {
    problems.push('TLS is required: set ROMME_TLS_CERT_FILE and ROMME_TLS_KEY_FILE (or ROMME_ALLOW_HTTP=true for local testing)');
  }

  const registration = RegistrationMode.safeParse(env.ROMME_REGISTRATION ?? 'open');
  if (!registration.success) problems.push('ROMME_REGISTRATION must be open, invite or closed');

  const privacy = env.ROMME_PRIVACY_URL?.trim();
  if (privacy && !/^https:\/\/\S+$/.test(privacy)) problems.push('ROMME_PRIVACY_URL must be an https:// link');

  const pushContact = env.ROMME_PUSH_CONTACT?.trim() || null;
  if (pushContact && !/^(mailto:\S+@\S+|https:\/\/\S+)$/.test(pushContact)) {
    problems.push('ROMME_PUSH_CONTACT must be mailto:address or an https:// link');
  }

  let publicUrl: string | null = env.ROMME_PUBLIC_URL?.trim() || null;
  if (publicUrl) {
    try {
      const u = new URL(publicUrl);
      if (u.protocol !== 'https:' || u.pathname.replace(/\/$/, '') !== '' || u.search || u.hash) throw new Error();
      publicUrl = u.origin;
    } catch {
      problems.push('ROMME_PUBLIC_URL must be the https:// address of this server, e.g. https://romme.example.de:7843');
    }
  }

  const logLevel = (env.ROMME_LOG_LEVEL ?? 'info') as ServerConfig['logLevel'];
  const ntfyUrl = env.ROMME_NTFY_URL?.trim().replace(/\/+$/, '') || null;
  if (ntfyUrl && !/^https:\/\/[^\s/?#]+(\/[^\s?#]*)?$/.test(ntfyUrl)) {
    problems.push('ROMME_NTFY_URL must be the https:// address of an ntfy server, e.g. https://ntfy.example.de');
  }
  if (!LOG_LEVELS.includes(logLevel)) problems.push(`ROMME_LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}`);

  if (problems.length) throw new ConfigError(problems);
  return {
    host: env.ROMME_HOST ?? '0.0.0.0',
    port,
    databaseUrl,
    tls,
    registration: registration.data!,
    trustProxy: env.ROMME_TRUST_PROXY === 'true',
    privacyUrl: env.ROMME_PRIVACY_URL?.trim() || null,
    webDir: env.ROMME_WEB_DIR?.trim() || null,
    musicDir: env.ROMME_MUSIC_DIR?.trim() || null,
    hsts: env.ROMME_HSTS !== 'false',
    pushContact,
    publicUrl,
    trustPublicList: env.ROMME_TRUST_PUBLIC_LIST === 'true',
    logLevel,
    expertWeights: env.ROMME_EXPERT_WEIGHTS?.trim() || null,
    ntfyUrl,
    ntfyToken: env.ROMME_NTFY_TOKEN?.trim() || null,
  };
}
