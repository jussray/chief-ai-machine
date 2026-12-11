import { describe, expect, it } from 'vitest';
import {
  CANDIDATE_PACKET,
  MAIN_PACKET,
  missingPacketChecks,
  requiredPacket,
} from '../scripts/validate-proof-packet.mjs';

const sha = 'a'.repeat(40);
const check = (name, patch = {}) => ({
  name,
  head_sha: sha,
  status: 'completed',
  conclusion: 'success',
  ...patch,
});
const response = (names) => ({ check_runs: names.map((name) => check(name)) });

describe('pre-production proof packet scope', () => {
  it('requires the full packet for the authority-carrier candidate flow', () => {
    expect(requiredPacket('351')).toEqual(CANDIDATE_PACKET);
    expect(CANDIDATE_PACKET).toHaveLength(9);
    expect(missingPacketChecks(response(CANDIDATE_PACKET), sha, '351')).toEqual([]);
    expect(missingPacketChecks(response(MAIN_PACKET), sha, '351')).toEqual([
      'Verify exact Chief runtime with Playwright',
      'Verify live Chief capability plan with Playwright',
      'Verify live ProofMode MCP with Playwright',
    ]);
  });

  it('scopes exact-main verbal dispatch to checks main pushes produce', () => {
    for (const authorityPr of ['0', '', undefined]) {
      expect(requiredPacket(authorityPr)).toEqual(MAIN_PACKET);
      expect(missingPacketChecks(response(MAIN_PACKET), sha, authorityPr)).toEqual([]);
    }
  });

  it('still fails closed on missing, failed, pending or wrong-head packet checks', () => {
    expect(missingPacketChecks(response(MAIN_PACKET.slice(1)), sha, '0'))
      .toEqual(['Typecheck']);
    const failed = {
      check_runs: MAIN_PACKET.map((name) => check(name, name === 'Lint' ? { conclusion: 'failure' } : {})),
    };
    expect(missingPacketChecks(failed, sha, '0')).toEqual(['Lint']);
    const pending = {
      check_runs: MAIN_PACKET.map((name) => check(name, name === 'CodeQL' ? { status: 'in_progress', conclusion: null } : {})),
    };
    expect(missingPacketChecks(pending, sha, '0')).toEqual(['CodeQL']);
    const wrongHead = {
      check_runs: MAIN_PACKET.map((name) => check(name, { head_sha: 'b'.repeat(40) })),
    };
    expect(missingPacketChecks(wrongHead, sha, '0')).toEqual(MAIN_PACKET);
  });

  it('rejects malformed inputs instead of passing an empty packet', () => {
    expect(() => missingPacketChecks(response(MAIN_PACKET), 'a', '0')).toThrow();
    expect(() => missingPacketChecks({}, sha, '0')).toThrow();
    expect(() => missingPacketChecks(null, sha, '0')).toThrow();
  });
});
