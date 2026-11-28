// SPDX-License-Identifier: AGPL-3.0-only
// Used by the Docker HEALTHCHECK: asks the server on the loopback interface.
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { DEFAULT_PORT } from '@romme/api';

const port = Number(process.env.ROMME_LISTEN_PORT ?? DEFAULT_PORT);
const useTls = Boolean(process.env.ROMME_TLS_CERT_FILE);
const request = useTls ? httpsRequest : httpRequest;

const req = request(
  {
    host: '127.0.0.1',
    port,
    path: '/health',
    timeout: 4000,
    // Loopback only: the certificate is issued for the public domain name.
    rejectUnauthorized: false,
  },
  (res) => process.exit(res.statusCode === 200 ? 0 : 1),
);
req.on('error', () => process.exit(1));
req.on('timeout', () => {
  req.destroy();
  process.exit(1);
});
req.end();
