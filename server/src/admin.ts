// SPDX-License-Identifier: AGPL-3.0-only
/**
 * romme-admin – operator commands, run inside the server container:
 *   docker compose exec server romme-admin reset-password <account-id>
 *   docker compose exec server romme-admin set-owner <account-id>
 */
import { isServerId, loadIdentity } from './federation';
import { AccountId } from '@romme/api';
import type { Kysely } from 'kysely';
import { createDb, type Database } from './db';
import { findOwner, nameConflicts } from './owner';
import { hashSecret } from './secrets';
import { deleteAllSessions } from './sessions';
import { generateTemporaryPassword } from './temporary-password';
import { Notifier } from './push';

const HELP = `romme-admin – Rommé server administration

Usage:
  romme-admin reset-password <account-id>   set a temporary password and sign out everywhere
  romme-admin test-push <account-id>        send a diagnostic push (ignores notification settings)
  romme-admin set-owner <account-id>        mark the account as the server's owner (badge "Betreiber");
                                            its display name is then reserved for it
  romme-admin set-owner <account-id> --replace
                                            the same, replacing the current owner
  romme-admin show-owner                    show the owner account
  romme-admin remove-owner                  remove the owner mark (the account stays)
  romme-admin trust-add <server>            crossplay: trust a partner server, e.g. romme.example.de:7843
                                            (shows its key fingerprint – compare it with the operator)
  romme-admin trust-remove <server>         stop trusting a partner server
  romme-admin trust-list                    list the partner servers
  romme-admin show-identity                 this server's crossplay id and key fingerprint
  romme-admin help                          show this help

Needs DATABASE_URL (set automatically inside the container).`;

export interface AdminResult {
  exitCode: number;
  output: string;
}

/** Runs one admin command; separated from process handling for tests. */
export async function runAdmin(
  db: Kysely<Database>,
  args: string[],
  /** Tests: how /.well-known/romme of a partner is fetched. */
  fetchFn: (url: string) => Promise<Response> = (url) => fetch(url, { signal: AbortSignal.timeout(10_000) }),
): Promise<AdminResult> {
  const [command, ...rest] = args;
  switch (command) {
    case 'test-push': {
      const id = AccountId.safeParse(rest[0] ?? '');
      if (!id.success) return { exitCode: 2, output: 'Please give a valid account ID, e.g. bako-tiru-57.' };
      const user = await db.selectFrom('users').select('id').where('id', '=', id.data).executeTakeFirst();
      if (!user) return { exitCode: 1, output: `No account with ID ${id.data}.` };
      const count = await db.selectFrom('push_subscriptions').select('endpoint').where('user_id', '=', user.id).execute();
      if (!count.length) return { exitCode: 1, output: `No push subscriptions for ${user.id}. Open the app and enable push notifications first.` };
      const notifier = new Notifier(db, console as never, undefined, undefined, process.env.ROMME_NTFY_TOKEN?.trim() || null);
      const sentTo = await notifier.sendTestPush(user.id);
      return { exitCode: 0, output: `Test push attempted for ${user.id} (${sentTo} subscription${sentTo === 1 ? '' : 's'}).
The existing app displays it as a game-start notification with the table name “Push-Test”.` };
    }
    case 'reset-password': {
      const id = AccountId.safeParse(rest[0] ?? '');
      if (!id.success) return { exitCode: 2, output: 'Please give a valid account ID, e.g. bako-tiru-57.' };
      const user = await db.selectFrom('users').select(['id']).where('id', '=', id.data).executeTakeFirst();
      if (!user) return { exitCode: 1, output: `No account with ID ${id.data}.` };
      const password = generateTemporaryPassword();
      const hash = await hashSecret(password);
      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('users')
          .set({ password_hash: hash, updated_at: new Date() })
          .where('id', '=', user.id)
          .execute();
        await deleteAllSessions(trx, user.id);
      });
      return {
        exitCode: 0,
        output: [
          `Temporary password for ${user.id}:`,
          '',
          `  ${password}`,
          '',
          'All sessions of this account were signed out.',
          'Give the password to the user privately; they should change it in the app.',
          'The recovery code of the account is unchanged.',
        ].join('\n'),
      };
    }
    case 'set-owner': {
      const id = AccountId.safeParse(rest[0] ?? '');
      if (!id.success) return { exitCode: 2, output: 'Please give a valid account ID, e.g. bako-tiru-57.' };
      const replace = rest.includes('--replace');
      const user = await db
        .selectFrom('users')
        .select(['id', 'display_name'])
        .where('id', '=', id.data)
        .executeTakeFirst();
      if (!user) return { exitCode: 1, output: `No account with ID ${id.data}.` };
      const current = await findOwner(db);
      if (current?.id === user.id) return { exitCode: 0, output: `${user.id} (${user.display_name}) is already the owner.` };
      if (current && !replace) {
        return {
          exitCode: 1,
          output: `${current.id} (${current.displayName}) is the owner. Add --replace to make ${user.id} the owner instead.`,
        };
      }
      await db.transaction().execute(async (trx) => {
        await trx.updateTable('users').set({ role: 'user' }).where('role', '=', 'owner').execute();
        await trx.updateTable('users').set({ role: 'owner', updated_at: new Date() }).where('id', '=', user.id).execute();
      });
      const lines = [`${user.id} (${user.display_name}) is now the owner. The name "${user.display_name}" is reserved for it.`];
      const conflicts = await nameConflicts(db, user.display_name, user.id);
      if (conflicts.length) {
        lines.push(
          '',
          'These accounts already use the same or a look-alike name; they keep it until they change it:',
          ...conflicts.map((c) => `  ${c.id}  ${c.display_name}`),
        );
      }
      return { exitCode: 0, output: lines.join('\n') };
    }
    case 'trust-add': {
      const server = (rest[0] ?? '').toLowerCase().replace(/^https:\/\//, '').replace(/\/$/, '');
      if (!isServerId(server)) return { exitCode: 2, output: 'Please give a server as host[:port], e.g. romme.example.de:7843.' };
      // Show the partner's key so the operator can compare it (out of band) before relying on it.
      let note = '';
      try {
        const res = await fetchFn(`https://${server}/.well-known/romme`);
        const info = (await res.json()) as { server?: string; fingerprint?: string; protocol?: number };
        note = info.server === server ? `\nKey fingerprint: ${info.fingerprint}\nProtocol: ${info.protocol}` : '\nWarning: the server reports another id.';
      } catch {
        note = '\nWarning: the server is not reachable right now (it is trusted anyway).';
      }
      await db.insertInto('trusted_servers').values({ server }).onConflict((oc) => oc.column('server').doNothing()).execute();
      return { exitCode: 0, output: `Trusting ${server}.${note}` };
    }
    case 'trust-remove': {
      const server = (rest[0] ?? '').toLowerCase();
      const res = await db.deleteFrom('trusted_servers').where('server', '=', server).executeTakeFirst();
      return Number(res.numDeletedRows) ? { exitCode: 0, output: `No longer trusting ${server}.` } : { exitCode: 1, output: `${server} was not trusted.` };
    }
    case 'trust-list': {
      const rows = await db.selectFrom('trusted_servers').select(['server', 'added_at']).orderBy('server').execute();
      return { exitCode: 0, output: rows.length ? rows.map((r) => `${r.server}  (since ${new Date(r.added_at).toISOString().slice(0, 10)})`).join('\n') : 'No partner servers.' };
    }
    case 'show-identity': {
      const url = process.env.ROMME_PUBLIC_URL;
      if (!url) return { exitCode: 1, output: 'Crossplay is off: set ROMME_PUBLIC_URL in .env.' };
      const id = await loadIdentity(db, url);
      return { exitCode: 0, output: `Server: ${id.server}\nKey fingerprint: ${id.fingerprint}` };
    }
    case 'show-owner': {
      const owner = await findOwner(db);
      return { exitCode: 0, output: owner ? `${owner.id}  ${owner.displayName}` : 'No owner set.' };
    }
    case 'remove-owner': {
      const owner = await findOwner(db);
      if (!owner) return { exitCode: 0, output: 'No owner set.' };
      await db.updateTable('users').set({ role: 'user' }).where('id', '=', owner.id).execute();
      return { exitCode: 0, output: `${owner.id} (${owner.displayName}) is no longer the owner.` };
    }
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      return { exitCode: 0, output: HELP };
    default:
      return { exitCode: 2, output: `Unknown command "${command}".\n\n${HELP}` };
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || ['help', '--help', '-h'].includes(args[0]!)) {
    console.log(HELP);
    return;
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is not set.');
    process.exit(2);
  }
  const db = createDb(url);
  try {
    const result = await runAdmin(db, args);
    (result.exitCode === 0 ? console.log : console.error)(result.output);
    process.exitCode = result.exitCode;
  } finally {
    await db.destroy();
  }
}

// Only run when executed directly (not when imported by tests).
if (process.argv[1] && /admin\.(js|ts)$/.test(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
