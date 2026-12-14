import { compareVersions, type InfoResponse } from '@romme/api';

/** Oldest server this app works with (accounts with export/delete: server 1.2.0). */
export const MIN_SERVER_VERSION = '1.2.0';
/** Online play of this app (leisurely tables, friends, invitations) needs a server from 3.3.0. */
export const MIN_LIVE_SERVER_VERSION = '3.3.0';

/** Result of comparing app and server versions. */
export interface Compat {
  serverUrl: string;
  serverVersion: string;
  /** null for servers before 1.6.0, which do not report it. */
  minAppVersion: string | null;
  recommendedAppVersion: string | null;
  /** The server refuses this app: update needed. */
  appTooOld: boolean;
  /** Works, but a newer app is recommended. */
  updateRecommended: boolean;
  /** The server is older than this app needs: its operator must update it. */
  serverTooOld: boolean;
  /** Online play needs a newer server (MIN_LIVE_SERVER_VERSION). */
  liveServerTooOld: boolean;
  /** The server has an older major or minor version than this app: rules and display may differ. */
  serverOlder: boolean;
  /** Levels of computer opponents at this server's online tables (older servers: easy, medium, hard). */
  botLevels: string[];
  /** The server's ntfy server for notifications via the ntfy app (4.5.2), or null. */
  ntfyUrl: string | null;
}

/** "3.5.4" -> "3.5.0": compares only major and minor. */
const minorOf = (v: string) => v.split('.').slice(0, 2).join('.') + '.0';

export function compareCompat(appVersion: string, serverUrl: string, info: InfoResponse): Compat {
  const min = info.minAppVersion ?? null;
  const rec = info.recommendedAppVersion ?? null;
  const appTooOld = min !== null && compareVersions(appVersion, min) < 0;
  return {
    serverUrl,
    serverVersion: info.version,
    minAppVersion: min,
    recommendedAppVersion: rec,
    appTooOld,
    updateRecommended: !appTooOld && rec !== null && compareVersions(appVersion, rec) < 0,
    serverTooOld: compareVersions(info.version, MIN_SERVER_VERSION) < 0,
    liveServerTooOld: compareVersions(info.version, MIN_LIVE_SERVER_VERSION) < 0,
    serverOlder: compareVersions(minorOf(info.version), minorOf(appVersion)) < 0,
    botLevels: info.botLevels ?? ['easy', 'medium', 'hard'],
    ntfyUrl: info.ntfyUrl ?? null,
  };
}
