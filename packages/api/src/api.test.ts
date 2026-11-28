import { describe, expect, it } from 'vitest';
import { API_PREFIX, DEFAULT_PORT, InfoResponse, RegistrationMode } from './index';

describe('api contract', () => {
  it('uses v1 and the agreed default port', () => {
    expect(API_PREFIX).toBe('/api/v1');
    expect([443, 8443, 4443]).not.toContain(DEFAULT_PORT);
  });

  it('validates info responses', () => {
    expect(
      InfoResponse.parse({ name: 'romme-server', version: '1.0.2', apiVersion: 1, registration: 'open' }),
    ).toBeTruthy();
    expect(() => RegistrationMode.parse('public')).toThrow();
  });
});
