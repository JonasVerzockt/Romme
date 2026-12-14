// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Notifications (phase 3.4): Web Push (RFC 8030, VAPID RFC 8292) for browsers
 * and UnifiedPush for the Android app – UnifiedPush endpoints take the same
 * encrypted Web Push messages. No Firebase.
 *
 * Since 4.5.2 also topics on the operator's own ntfy server (ROMME_NTFY_URL), shown by the
 * ntfy app – e.g. on iPhones without the web app on the Home Screen. ntfy messages are not
 * end-to-end encrypted: the server writes the text and the operator's ntfy server sees it.
 *
 * Messages carry as little as possible: the kind, the table and a first name;
 * the app writes the text in its own language. Leisurely games hold back
 * notifications during the night rest (22–08 in the player's time zone).
 */
import { API_PREFIX, NOTIFY_KINDS, NTFY_TOPIC_PATTERN, PushSubscriptionRequest, pushText, type NotifyKind, type NotifySettings } from '@romme/api';
import { isNight, nextMorning, safeTimeZone } from '@romme/core';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import type { Kysely } from 'kysely';
import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push';
import type { Database } from './db';
import { hashToken } from './secrets';

export interface PushPayload {
  kind: NotifyKind;
  tableId: string;
  /** Host of the table, or who invites. */
  name: string;
}

interface Vapid {
  publicKey: string;
  privateKey: string;
}

/** Push subscriptions per account at most (old ones are replaced). */
const MAX_SUBSCRIPTIONS = 10;
/** Contact in the VAPID token (RFC 8292): the project page, unless the operator has a privacy URL. */
const DEFAULT_CONTACT = 'https://github.com/JonasVerzockt/Romme';

export async function vapidKeys(db: Kysely<Database>): Promise<Vapid> {
  const row = await db.selectFrom('server_keys').select('value').where('name', '=', 'vapid').executeTakeFirst();
  if (row) return (typeof row.value === 'string' ? JSON.parse(row.value) : row.value) as Vapid;
  const keys = generateVAPIDKeys();
  await db
    .insertInto('server_keys')
    .values({ name: 'vapid', value: JSON.stringify(keys) })
    .onConflict((oc) => oc.column('name').doNothing())
    .execute();
  // Another start may have won the race: read back what is stored.
  return vapidKeys(db);
}

/** One ntfy message (JSON publishing: POST to the server's root, https://docs.ntfy.sh/publish/#publish-as-json). */
export interface NtfyRequest {
  url: string;
  body: { topic: string; title: string; message: string; priority: number; click?: string };
}

/** Builds the ntfy message for a subscription (endpoint = ntfy URL + "/" + topic). */
export function ntfyRequest(sub: { endpoint: string; lang: string | null; open_url: string | null }, payload: PushPayload): NtfyRequest | null {
  const cut = sub.endpoint.lastIndexOf('/');
  const topic = sub.endpoint.slice(cut + 1);
  if (cut < 'https://'.length || !NTFY_TOPIC_PATTERN.test(topic)) return null;
  const lang = sub.lang === 'de' ? 'de' : 'en';
  const body: NtfyRequest['body'] = {
    topic,
    title: 'Rommé',
    message: pushText(lang, payload.kind, payload.name),
    priority: payload.kind === 'turn' || payload.kind === 'warn' ? 4 : 3,
  };
  if (sub.open_url) {
    const open = new URL(sub.open_url);
    open.searchParams.set('open', payload.tableId);
    body.click = open.toString();
  }
  return { url: sub.endpoint.slice(0, cut) + '/', body };
}

export function notifySettings(raw: unknown): NotifySettings {
  const stored = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(NOTIFY_KINDS.map((k) => [k, stored[k] !== false])) as NotifySettings;
}

export class Notifier {
  private vapid: Vapid | null = null;
  private queueTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly db: Kysely<Database>,
    private readonly log: FastifyInstance['log'],
    private readonly contact: string = DEFAULT_CONTACT,
    /** Tests: collect instead of sending. */
    private readonly deliver?: (endpoint: string, payload: PushPayload) => void,
    /** Access token for the operator's ntfy server, if it requires one (ROMME_NTFY_TOKEN). */
    private readonly ntfyToken: string | null = null,
  ) {}

  start() {
    this.queueTimer = setInterval(() => void this.flushQueue(Date.now()), 60_000);
    this.queueTimer.unref();
  }

  stop() {
    if (this.queueTimer) clearInterval(this.queueTimer);
  }

  /**
   * Sends a notification if the player wants this kind. With `nightRest`
   * (leisurely games) it waits until 08:00 in the player's time zone.
   */
  async notify(userId: string, payload: PushPayload, nightRest: boolean, now = Date.now()): Promise<void> {
    const user = await this.db.selectFrom('users').select(['notify', 'time_zone']).where('id', '=', userId).executeTakeFirst();
    if (!user || !notifySettings(user.notify)[payload.kind]) return;
    const tz = safeTimeZone(user.time_zone);
    if (nightRest && isNight(now, tz)) {
      await this.db
        .insertInto('push_queue')
        .values({ user_id: userId, payload: JSON.stringify(payload), due_at: new Date(nextMorning(now, tz)) })
        .execute();
      return;
    }
    await this.send(userId, payload);
  }

  /** Sends a diagnostic push directly, bypassing notification preferences and night rest. */
  async sendTestPush(userId: string): Promise<number> {
    const subscriptions = await this.db
      .selectFrom('push_subscriptions')
      .select('endpoint')
      .where('user_id', '=', userId)
      .execute();
    if (!subscriptions.length) return 0;
    await this.send(userId, { kind: 'started', tableId: 'online', name: 'Push-Test' });
    return subscriptions.length;
  }


  async flushQueue(now: number): Promise<void> {
    const due = await this.db.selectFrom('push_queue').selectAll().where('due_at', '<=', new Date(now)).execute();
    for (const row of due) {
      await this.db.deleteFrom('push_queue').where('id', '=', row.id).execute();
      const payload = (typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload) as PushPayload;
      // The "1 hour left" warning is stale by morning; the night rest paused the turn anyway.
      if (payload.kind !== 'warn') await this.send(row.user_id, payload).catch(() => {});
    }
  }

  private async send(userId: string, payload: PushPayload) {
    const subs = await this.db.selectFrom('push_subscriptions').selectAll().where('user_id', '=', userId).execute();
    if (!subs.length) return;
    for (const s of subs) {
      if (this.deliver) {
        this.deliver(s.endpoint, payload);
        continue;
      }
      if (s.kind === 'ntfy') {
        await this.sendNtfy(s, payload);
        continue;
      }
      this.vapid ??= await vapidKeys(this.db);
      const keys = typeof s.keys === 'string' ? JSON.parse(s.keys) : s.keys;
      if (!keys) continue;
      try {
        await sendNotification({ endpoint: s.endpoint, keys }, JSON.stringify(payload), {
          vapidDetails: { subject: this.contact, ...this.vapid },
          TTL: 24 * 3600,
          urgency: payload.kind === 'turn' || payload.kind === 'warn' ? 'high' : 'normal',
          timeout: 10_000,
        });
      } catch (err) {
        // Gone or unknown at the push service: forget this subscription.
        if (err instanceof WebPushError && (err.statusCode === 404 || err.statusCode === 410)) {
          await this.db.deleteFrom('push_subscriptions').where('endpoint', '=', s.endpoint).execute();
        } else {
          this.log.warn({ err: (err as Error).message, kind: s.kind }, 'Push failed');
        }
      }
    }
  }

  private async sendNtfy(s: { endpoint: string; lang: string | null; open_url: string | null }, payload: PushPayload) {
    const req = ntfyRequest(s, payload);
    if (!req) return;
    try {
      const res = await fetch(req.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(this.ntfyToken ? { Authorization: `Bearer ${this.ntfyToken}` } : {}) },
        body: JSON.stringify(req.body),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) this.log.warn({ status: res.status, kind: 'ntfy' }, 'Push failed');
    } catch (err) {
      this.log.warn({ err: (err as Error).message, kind: 'ntfy' }, 'Push failed');
    }
  }
}

export async function pushRoutes(app: FastifyInstance, db: Kysely<Database>, authed: RouteShorthandOptions, ntfyUrl: string | null = null) {
  app.get(`${API_PREFIX}/push/key`, async () => ({ publicKey: (await vapidKeys(db)).publicKey }));

  app.put(`${API_PREFIX}/me/push`, authed, async (req, reply) => {
    const parsed = PushSubscriptionRequest.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'validation_failed' });
    const sub = parsed.data;
    let row: { kind: string; keys: string | null; lang: string | null; open_url: string | null };
    if (sub.kind === 'ntfy') {
      // Only topics on this operator's own ntfy server.
      const topic = ntfyUrl && sub.endpoint.startsWith(`${ntfyUrl}/`) ? sub.endpoint.slice(ntfyUrl.length + 1) : '';
      if (!NTFY_TOPIC_PATTERN.test(topic)) return reply.code(400).send({ error: 'validation_failed' });
      row = { kind: 'ntfy', keys: null, lang: sub.lang, open_url: sub.openUrl ?? null };
    } else {
      row = { kind: sub.kind, keys: JSON.stringify(sub.keys), lang: null, open_url: null };
    }
    const endpoint = sub.endpoint;
    // Tied to this sign-in: signing out (here or everywhere) or its expiry removes it.
    const session_hash = hashToken(req.sessionToken!);
    await db
      .insertInto('push_subscriptions')
      .values({ endpoint, user_id: req.userId!, ...row, session_hash })
      .onConflict((oc) => oc.column('endpoint').doUpdateSet({ user_id: req.userId!, ...row, session_hash }))
      .execute();
    // Keep the newest ones only.
    const old = await db
      .selectFrom('push_subscriptions')
      .select('endpoint')
      .where('user_id', '=', req.userId!)
      .orderBy('created_at', 'desc')
      .offset(MAX_SUBSCRIPTIONS)
      .limit(100)
      .execute();
    if (old.length) await db.deleteFrom('push_subscriptions').where('endpoint', 'in', old.map((o) => o.endpoint)).execute();
    return reply.code(204).send();
  });

  app.delete(`${API_PREFIX}/me/push`, authed, async (req, reply) => {
    const endpoint = (req.body as { endpoint?: unknown } | null)?.endpoint;
    if (typeof endpoint !== 'string') return reply.code(400).send({ error: 'validation_failed' });
    await db.deleteFrom('push_subscriptions').where('user_id', '=', req.userId!).where('endpoint', '=', endpoint).execute();
    return reply.code(204).send();
  });

  app.get(`${API_PREFIX}/me/notify`, authed, async (req) => {
    const u = await db.selectFrom('users').select('notify').where('id', '=', req.userId!).executeTakeFirstOrThrow();
    return notifySettings(u.notify);
  });

  app.put(`${API_PREFIX}/me/notify`, authed, async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const settings = Object.fromEntries(NOTIFY_KINDS.map((k) => [k, body[k] !== false]));
    await db.updateTable('users').set({ notify: JSON.stringify(settings) }).where('id', '=', req.userId!).execute();
    return reply.code(204).send();
  });
}

/** For the data export: subscriptions without their keys. */
export async function pushExport(db: Kysely<Database>, userId: string) {
  const subs = await db.selectFrom('push_subscriptions').select(['kind', 'endpoint', 'created_at']).where('user_id', '=', userId).execute();
  const u = await db.selectFrom('users').select('notify').where('id', '=', userId).executeTakeFirstOrThrow();
  return {
    settings: notifySettings(u.notify),
    subscriptions: subs.map((s) => ({ kind: s.kind, endpoint: s.endpoint, createdAt: new Date(s.created_at).toISOString() })),
  };
}
