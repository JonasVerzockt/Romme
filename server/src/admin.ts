// SPDX-License-Identifier: AGPL-3.0-only
/**
 * romme-admin – operator commands, run inside the server container:
 *   docker compose exec server romme-admin reset-password <account-id>
 *   docker compose exec server romme-admin set-owner <account-id>
 */
import { AccountId } from '@romme/api';
import type { Kysely } from 'kysely';
import { createDb, type Database } from './db';
import { findOwner, nameConflicts } from './owner';
import { hashSecret } from './secrets';
import { deleteAllSessions } from './sessions';
import { generateTemporaryPassword } from './temporary-password';

const HELP = `romme-admin – Rommé server administration

Usage:
  romme-admin reset-password <account-id>   set a temporary password and sign out everywhere
  romme-admin set-owner <account-id>        mark the account as the server's owner (badge "Betreiber");
                                            its display name is then reserved for it
  romme-admin set-owner <account-id> --replace
                                            the same, replacing the current owner
  romme-admin show-owner                    show the owner account
  romme-admin remove-owner                  remove the owner mark (the account stays)
  romme-admin help                          show this help

Needs DATABASE_URL (set automatically inside the container).`;

export interface AdminResult {
  exitCode: number;
  output: string;
}

/** Runs one admin command; separated from process handling for tests. */
export async function runAdmin(db: Kysely<Database>, args: string[]): Promise<AdminResult> {
  const [command, ...rest] = args;
  switch (command) {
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
