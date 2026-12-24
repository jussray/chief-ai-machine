import { describe, it, expect } from 'vitest';
import { classifyWitness, runWitness } from '../scripts/witness-production-identity.mjs';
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
  it('runWitness reads matching identity and refuses to follow redirects', async () => {
    const url = 'https://example.invalid/identity';
    const result = await runWitness({
      url, expectedSha: MAIN,
      fetchImpl: async (actualUrl, options) => {
        expect(actualUrl).toBe(url);
        expect(options.redirect).toBe('manual');
        expect(options.headers.accept).toBe('application/json');
        return { status: 200, text: async () => JSON.stringify({ release_sha: MAIN }) };
      },
    });
    expect(result).toMatchObject({ verdict: 'pass', http_status: 200, expected_sha: MAIN, url });
    const redirect = await runWitness({
      url, expectedSha: MAIN,
      fetchImpl: async () => ({ status: 302, text: async () => '<html>Access</html>' }),
    });
    expect(redirect).toMatchObject({ verdict: 'withheld', reason: 'access_or_redirect_wall_unknown' });
  });
  it('runWitness withholds on transport or body-read failures', async () => {
    const url = 'https://example.invalid/identity';
    for (const fetchImpl of [
      async () => { throw new Error('transport'); },
      async () => ({ status: 200, text: async () => { throw new Error('body'); } }),
    ]) {
      expect(await runWitness({ url, expectedSha: MAIN, fetchImpl })).toEqual({
        verdict: 'withheld', reason: 'runtime_transport_error', url,
      });
    }
  });
});
