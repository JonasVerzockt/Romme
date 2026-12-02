import { describe, expect, it } from 'vitest';
import { compareCompat } from './compat';

const info = (version: string, min?: string, rec?: string) => ({
  name: 'romme-server' as const,
  version,
  apiVersion: 1 as const,
  registration: 'open' as const,
  minAppVersion: min,
  recommendedAppVersion: rec,
});

describe('app/server compatibility', () => {
  it('flags an app below the server minimum', () => {
    const c = compareCompat('1.6.0', 'https://s', info('1.8.0', '1.7.0', '1.8.0'));
    expect(c).toMatchObject({ appTooOld: true, updateRecommended: false, serverTooOld: false });
  });

  it('recommends an update between minimum and recommendation', () => {
    const c = compareCompat('1.6.0', 'https://s', info('1.7.0', '1.0.0', '1.7.0'));
    expect(c).toMatchObject({ appTooOld: false, updateRecommended: true });
  });

  it('is quiet when everything fits', () => {
    const c = compareCompat('1.6.0', 'https://s', info('1.6.0', '1.0.0', '1.6.0'));
    expect(c).toMatchObject({ appTooOld: false, updateRecommended: false, serverTooOld: false });
  });

  it('accepts older servers that do not report versions, unless they are too old', () => {
    expect(compareCompat('1.6.0', 'https://s', info('1.5.0'))).toMatchObject({ appTooOld: false, serverTooOld: false, minAppVersion: null });
    expect(compareCompat('1.6.0', 'https://s', info('1.1.0')).serverTooOld).toBe(true);
    // Online play (3.3.0) needs a server from 3.3.0.
    expect(compareCompat('3.3.0', 'https://s', info('3.2.0')).liveServerTooOld).toBe(true);
    expect(compareCompat('3.3.0', 'https://s', info('3.3.0')).liveServerTooOld).toBe(false);
    expect(compareCompat('3.5.5', 'https://s', info('3.4.9')).serverOlder).toBe(true);
    expect(compareCompat('3.5.5', 'https://s', info('3.5.0')).serverOlder).toBe(false);
    expect(compareCompat('3.5.5', 'https://s', info('3.6.0')).serverOlder).toBe(false);
  });
});
