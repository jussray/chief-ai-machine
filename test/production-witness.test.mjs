import { describe, it, expect } from 'vitest';
import { classifyWitness } from '../scripts/witness-production-identity.mjs';
const MAIN = 'a'.repeat(40); const OLD = 'b'.repeat(40);
describe('chief production witness (in-repo guard)', () => {
  it('match = pass', () => {
    expect(classifyWitness(200, JSON.stringify({ release_sha: MAIN }), MAIN).verdict).toBe('pass');
  });
  it('lag = fail loud naming manual deploy step; green merge is not proof', () => {
    const r = classifyWitness(200, JSON.stringify({ release_sha: OLD }), MAIN);
    expect(r.verdict).toBe('fail'); expect(r.action).toContain('MANUAL DEPLOY STEP');
    expect(r.action).toContain('not proof');
  });
  it('Access wall / redirect = withheld UNKNOWN, never pass', () => {
    expect(classifyWitness(302, '<html>Sign in Cloudflare Access</html>', MAIN).verdict).toBe('withheld');
    expect(classifyWitness(403, JSON.stringify({ release_sha: MAIN }), MAIN).verdict).toBe('withheld');
  });
  it('unreadable / unknown sha = withheld', () => {
    expect(classifyWitness(200, 'not json', MAIN).verdict).toBe('withheld');
    expect(classifyWitness(200, JSON.stringify({ release_sha: 'unknown' }), MAIN).verdict).toBe('withheld');
    expect(classifyWitness(200, JSON.stringify({ release_sha: MAIN }), 'nope').verdict).toBe('withheld');
  });
});
