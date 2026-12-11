import { describe, expect, it } from 'vitest';
import {
  CANDIDATE_PACKET,
  MAIN_PACKET,
  missingPacketChecks,
  requiredPacket,
} from '../scripts/validate-proof-packet.mjs';

const sha = 'a'.repeat(40);
const manualMain = {
  AUTHORITY_PR: '0',
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REF: 'refs/heads/main',
  GITHUB_SHA: sha,
  GITHUB_REPOSITORY: 'test/chief',
  GH_TOKEN: 'fixture-token',
};
const ref = (liveSha = sha) => ({
  ok: true,
  json: async () => ({ ref: 'refs/heads/main', object: { sha: liveSha } }),
});
const check = (name, patch = {}) => ({
  name,
  head_sha: sha,
  status: 'completed',
  conclusion: 'success',
  ...patch,
});
const response = (names) => ({ check_runs: names.map((name) => check(name)) });

describe('pre-production proof packet scope', () => {
  it('requires the full packet for the authority-carrier candidate flow', async () => {
    expect(await requiredPacket({ ...manualMain, AUTHORITY_PR: '351' }, sha)).toEqual(CANDIDATE_PACKET);
    expect(CANDIDATE_PACKET).toHaveLength(9);
    expect(missingPacketChecks(response(CANDIDATE_PACKET), sha)).toEqual([]);
    expect(missingPacketChecks(response(MAIN_PACKET), sha)).toEqual([
      'Verify exact Chief runtime with Playwright',
      'Verify live Chief capability plan with Playwright',
      'Verify live ProofMode MCP with Playwright',
    ]);
  });

  it('scopes only freshly verified carrierless main dispatches', async () => {
    for (const authorityPr of ['0', '', undefined]) {
      const packet = await requiredPacket({ ...manualMain, AUTHORITY_PR: authorityPr }, sha, async (url, options) => {
        expect(url).toBe('https://api.github.com/repos/test/chief/git/ref/heads/main');
        expect(options.signal).toBeInstanceOf(globalThis.AbortSignal);
        expect(options.signal.aborted).toBe(false);
        expect(options.redirect).toBe('error');
        return ref();
      });
      expect(packet).toEqual(MAIN_PACKET);
      expect(missingPacketChecks(response(MAIN_PACKET), sha, packet)).toEqual([]);
    }
  });

  it('preserves full evidence when dispatch metadata or the current main read is unverified', async () => {
    for (const patch of [
      { GITHUB_EVENT_NAME: 'push' },
      { GITHUB_REF: 'refs/heads/candidate' },
      { GITHUB_SHA: 'b'.repeat(40) },
      { AUTHORITY_PR: 'bad' },
      { GH_TOKEN: '' },
    ]) {
      const packet = await requiredPacket({ ...manualMain, ...patch }, sha, async () => ref());
      expect(packet).toEqual(CANDIDATE_PACKET);
    }
    for (const lookup of [
      async () => ref('b'.repeat(40)),
      async () => ({ ok: false }),
      async () => { throw new Error('lookup unavailable'); },
    ]) {
      expect(await requiredPacket(manualMain, sha, lookup)).toEqual(CANDIDATE_PACKET);
    }
  });

  it('still fails closed on missing, failed, pending or wrong-head packet checks', () => {
    expect(missingPacketChecks(response(MAIN_PACKET.slice(1)), sha, MAIN_PACKET))
      .toEqual(['Typecheck']);
    const failed = {
      check_runs: MAIN_PACKET.map((name) => check(name, name === 'Lint' ? { conclusion: 'failure' } : {})),
    };
    expect(missingPacketChecks(failed, sha, MAIN_PACKET)).toEqual(['Lint']);
    const pending = {
      check_runs: MAIN_PACKET.map((name) => check(name, name === 'CodeQL' ? { status: 'in_progress', conclusion: null } : {})),
    };
    expect(missingPacketChecks(pending, sha, MAIN_PACKET)).toEqual(['CodeQL']);
    const wrongHead = {
      check_runs: MAIN_PACKET.map((name) => check(name, { head_sha: 'b'.repeat(40) })),
    };
    expect(missingPacketChecks(wrongHead, sha, MAIN_PACKET)).toEqual(MAIN_PACKET);
  });

  it('rejects malformed inputs instead of passing an empty packet', () => {
    expect(() => missingPacketChecks(response(MAIN_PACKET), 'a', MAIN_PACKET)).toThrow();
    expect(() => missingPacketChecks({}, sha, MAIN_PACKET)).toThrow();
    expect(() => missingPacketChecks(null, sha, MAIN_PACKET)).toThrow();
  });
});
