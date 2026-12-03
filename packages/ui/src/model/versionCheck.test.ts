import { describe, expect, it } from 'vitest';
import { checkVersion, compareVersions } from './versionCheck';

describe('compareVersions', () => {
  it('orders numeric triples', () => {
    expect(compareVersions('2.1.319', '2.1.319')).toBe(0);
    expect(compareVersions('2.1.333', '2.1.319')).toBe(1);
    expect(compareVersions('0.84.1', '0.84.2')).toBe(-1);
    expect(compareVersions('0.154.0', '1.0.0')).toBe(-1);
  });

  it('ranks a release above its prereleases', () => {
    expect(compareVersions('0.2.2', '0.2.2-rc.5')).toBe(1);
    expect(compareVersions('0.2.2-rc.5', '0.2.2-rc.4')).toBe(1);
    expect(compareVersions('0.2.2-rc.5', '0.2.2-rc.5')).toBe(0);
    expect(compareVersions('0.2.2-rc.5', '0.2.3')).toBe(-1);
  });

  it('follows semver ordering between prerelease identifiers', () => {
    // Numeric identifiers rank below alphanumeric ones.
    expect(compareVersions('1.0.0-1', '1.0.0-alpha')).toBe(-1);
    expect(compareVersions('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1);
  });
});

describe('checkVersion', () => {
  it('matches the verified version exactly', () => {
    expect(checkVersion('2.1.319', '2.1.319')).toEqual({ kind: 'match', tested: '2.1.319' });
  });

  it('flags newer and older versions as drift', () => {
    expect(checkVersion('2.1.333', '2.1.319')).toEqual({ kind: 'newer', tested: '2.1.319' });
    expect(checkVersion('0.150.0', '0.154.0')).toEqual({ kind: 'older', tested: '0.154.0' });
  });

  it('compares prereleases against the pin', () => {
    expect(checkVersion('0.2.2-rc.6', '0.2.2-rc.5')).toEqual({
      kind: 'newer',
      tested: '0.2.2-rc.5',
    });
  });

  it('stays quiet when there is nothing to compare', () => {
    expect(checkVersion(null, '2.1.319')).toEqual({ kind: 'none' });
    expect(checkVersion('2.1.319', null)).toEqual({ kind: 'none' });
  });
});
