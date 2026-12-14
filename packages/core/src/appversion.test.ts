import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The Android build and F-Droid's update check read "versionCode" from the root
// package.json. It must stay in step with "version": major*10000 + minor*100 + patch.
const pkg = JSON.parse(
  readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
) as { version: string; versionCode: number };

describe('app version', () => {
  it('has a versionCode that matches the version', () => {
    const [major = NaN, minor = NaN, patch = NaN] = pkg.version.split('.').map(Number);
    expect(Number.isInteger(pkg.versionCode)).toBe(true);
    expect(pkg.versionCode).toBe(major * 10000 + minor * 100 + patch);
  });
});
