// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'node:crypto';
import { readFileSync, unwatchFile, watchFile } from 'node:fs';
import { createSecureContext } from 'node:tls';
import type { TlsConfig } from './config';

export interface TlsCredentials {
  cert: Buffer;
  key: Buffer;
}

/** Reads certificate and key and checks that they belong together. */
export function readTls(config: TlsConfig): TlsCredentials {
  const creds = { cert: readFileSync(config.certFile), key: readFileSync(config.keyFile) };
  createSecureContext(creds); // throws if the key does not match the certificate
  return creds;
}

function fingerprint(c: TlsCredentials): string {
  return createHash('sha256').update(c.cert).update(c.key).digest('hex');
}

/**
 * Watches the certificate files (e.g. after a renewal by the operator's ACME
 * tool) and calls `onChange` with the new credentials. Half-written or
 * mismatching files are skipped until both files fit together.
 * Returns a function that stops watching.
 */
export function watchTls(
  config: TlsConfig,
  initial: TlsCredentials,
  onChange: (creds: TlsCredentials) => void,
  onError: (err: unknown) => void,
): () => void {
  let current = fingerprint(initial);
  const check = () => {
    try {
      const next = readTls(config);
      const fp = fingerprint(next);
      if (fp !== current) {
        current = fp;
        onChange(next);
      }
    } catch (err) {
      onError(err);
    }
  };
  const opts = { interval: config.pollIntervalMs, persistent: false };
  watchFile(config.certFile, opts, check);
  watchFile(config.keyFile, opts, check);
  return () => {
    unwatchFile(config.certFile, check);
    unwatchFile(config.keyFile, check);
  };
}
