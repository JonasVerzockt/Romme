// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Which app versions this server works with. Set deliberately with each
 * release, only in code (not configurable by the operator):
 * - MIN_APP_VERSION: older apps are refused on account and online functions
 *   (HTTP 426, error "app_outdated"). Raise it only when the API changes in a
 *   way older apps cannot handle.
 * - RECOMMENDED_APP_VERSION: older apps keep working but show a hint.
 */
import { APP_VERSION_HEADER, compareVersions, VERSION_PATTERN } from '@romme/api';

export const MIN_APP_VERSION = '1.0.0';
export const RECOMMENDED_APP_VERSION = '4.0.0';
/**
 * Online play (socket) needs at least this app: 3.2.0 brought the ready check,
 * 3.3.0 leisurely tables, invitations and friends. Older apps keep account,
 * statistics and rankings (MIN_APP_VERSION).
 */
export const MIN_LIVE_APP_VERSION = '3.3.0';
// 3.4.0 (search) is an addition: 3.3.0 apps keep playing online without it.

/** Apps before 1.6.0 do not send their version; they count as this one. */
export const VERSION_WITHOUT_HEADER = '1.5.0';

/** The app version a request comes from (see APP_VERSION_HEADER). */
export function requestAppVersion(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers[APP_VERSION_HEADER];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
  return VERSION_PATTERN.test(value) ? value : VERSION_WITHOUT_HEADER;
}

export function isAppTooOld(appVersion: string, min = MIN_APP_VERSION): boolean {
  return compareVersions(appVersion, min) < 0;
}
