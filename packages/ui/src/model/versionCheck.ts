/**
 * Version-drift check for the harness management page: compare the installed
 * CLI version with the one the contract tests / probes verified (carried on
 * HarnessInfo.verifiedVersion). Any mismatch is an "unverified combination" —
 * newer means untested, older means worth upgrading.
 */

export type VersionCheck =
  | { kind: 'match'; tested: string }
  | { kind: 'newer'; tested: string }
  | { kind: 'older'; tested: string }
  /** Nothing pinned, or the installed version could not be read. */
  | { kind: 'none' };

function splitVersion(v: string): { main: number[]; pre: string[] } {
  const dash = v.indexOf('-');
  const main = (dash === -1 ? v : v.slice(0, dash))
    .split('.')
    .map((seg) => Number.parseInt(seg, 10) || 0);
  const pre = dash === -1 ? [] : v.slice(dash + 1).split('.');
  return { main, pre };
}

/** Semver-style compare: numeric triple, then prerelease ("0.2.2-rc.5"). */
export function compareVersions(a: string, b: string): number {
  const va = splitVersion(a);
  const vb = splitVersion(b);
  for (let i = 0; i < Math.max(va.main.length, vb.main.length); i++) {
    const diff = (va.main[i] ?? 0) - (vb.main[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  // A release outranks its own prereleases: 1.0.0 > 1.0.0-rc.1.
  if (va.pre.length === 0) return vb.pre.length === 0 ? 0 : 1;
  if (vb.pre.length === 0) return -1;
  for (let i = 0; ; i++) {
    const sa = va.pre[i];
    const sb = vb.pre[i];
    if (sa === undefined && sb === undefined) return 0;
    if (sa === undefined) return -1;
    if (sb === undefined) return 1;
    if (sa === sb) continue;
    const aNumeric = /^\d+$/.test(sa);
    const bNumeric = /^\d+$/.test(sb);
    if (aNumeric && bNumeric) return Number(sa) < Number(sb) ? -1 : 1;
    // Numeric identifiers rank below alphanumeric ones (semver §11).
    if (aNumeric) return -1;
    if (bNumeric) return 1;
    return sa < sb ? -1 : 1;
  }
}

export function checkVersion(version: string | null, verifiedVersion: string | null): VersionCheck {
  if (!version || !verifiedVersion) return { kind: 'none' };
  const cmp = compareVersions(version, verifiedVersion);
  if (cmp === 0) return { kind: 'match', tested: verifiedVersion };
  return cmp > 0
    ? { kind: 'newer', tested: verifiedVersion }
    : { kind: 'older', tested: verifiedVersion };
}
