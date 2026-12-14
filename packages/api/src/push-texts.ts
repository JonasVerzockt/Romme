/**
 * Without imports, so that the service worker build (apps/web/sw-plugin.ts) can read it too.
 */
export type PushTextKind = 'turn' | 'started' | 'finished' | 'warn' | 'invite' | 'match';

/**
 * Notification texts (one source for the service worker and the ntfy messages of the server).
 * `{name}` is the host of the table or who invites.
 */
export const PUSH_TEXTS: Record<'de' | 'en', Record<PushTextKind, string>> = {
  de: {
    turn: 'Du bist am Zug (Tisch von {name})',
    started: 'Die Partie hat begonnen (Tisch von {name})',
    finished: 'Die Partie ist zu Ende (Tisch von {name})',
    warn: 'Nur noch 1 Stunde für deinen Zug (Tisch von {name})',
    invite: '{name} lädt dich an den Tisch ein',
    match: 'Partie gefunden – jetzt annehmen',
  },
  en: {
    turn: "It's your turn ({name}'s table)",
    started: "The game has started ({name}'s table)",
    finished: "The game is over ({name}'s table)",
    warn: "Only 1 hour left for your turn ({name}'s table)",
    invite: '{name} invites you to their table',
    match: 'Game found – accept it now',
  },
};

export function pushText(lang: 'de' | 'en', kind: PushTextKind, name: string): string {
  return PUSH_TEXTS[lang][kind].replace('{name}', name.slice(0, 40));
}
