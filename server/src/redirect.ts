// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Plain HTTP on the HTTPS port: someone types http://host:7843 in the browser.
 * Every new connection is looked at once: a TLS connection starts with a
 * handshake record (first byte 22 = 0x16, RFC 8446 section 5.1) and goes to
 * the HTTPS server as before; anything else gets a 308 redirect to the same
 * address with https:// – and nothing else is ever served without TLS.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Server as HttpsServer } from 'node:https';
import type { Socket } from 'node:net';

const TLS_HANDSHAKE = 0x16;
/** host or host:port; IPv6 in brackets. No user info, no path. */
const HOST = /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(:\d{1,5})?$/i;

/** The https:// URL for a plain-HTTP request, or null if the Host header is unusable. */
export function httpsLocation(host: string | undefined, url: string | undefined): string | null {
  const h = (host ?? '').trim();
  if (!HOST.test(h)) return null;
  const path = url && url.startsWith('/') ? url : '/';
  return `https://${h}${path}`;
}

function redirect(req: IncomingMessage, res: ServerResponse) {
  const location = httpsLocation(req.headers.host, req.url);
  if (!location) {
    res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', connection: 'close' });
    res.end('Bad Request\n');
    return;
  }
  res.writeHead(308, { location, 'content-type': 'text/plain; charset=utf-8', connection: 'close' });
  res.end(`Moved to ${location}\n`);
}

/** Lets `server` (HTTPS) answer plain HTTP on the same port with a redirect. Call before listen. */
export function redirectPlainHttp(server: HttpsServer): void {
  const plain = createServer({ requestTimeout: 10_000, headersTimeout: 10_000 }, redirect);
  const tlsListeners = server.listeners('connection') as ((socket: Socket) => void)[];
  server.removeAllListeners('connection');
  server.on('connection', (socket: Socket) => {
    socket.setTimeout(10_000, () => socket.destroy());
    socket.once('readable', () => {
      const first: Buffer | null = socket.read(1);
      if (!first) return socket.destroy();
      socket.unshift(first);
      socket.setTimeout(0);
      if (first[0] === TLS_HANDSHAKE) {
        for (const l of tlsListeners) l.call(server, socket);
      } else {
        plain.emit('connection', socket);
      }
    });
  });
}
