import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewPortfolioRelease } from '../src/domain/portfolio-release-handoff.mjs';
const expected = { project: 'studio', repo: 'example/studio', head: 'a'.repeat(40), artifact: 'b'.repeat(64) };
const gates = { local_test: 'pass', ci_check: 'pass', source_inspection: 'pass', deployment_observation: 'pass', runtime_observation: 'pass' };
const packet = { ...expected, gates, evidenceTrust: 'adapter_reported_only', authority: 'none', activation: false };
test('matching passing observations remain advisory', () => {
  assert.deepEqual(reviewPortfolioRelease(expected, packet), { recommendation: 'independent-review', authority: 'none', activation: false });
});
test('stale, cross-project and extra payloads are held', () => {
  for (const change of [{ head: 'c'.repeat(40) }, { repo: 'example/other' }, { artifact: 'd'.repeat(64) }, { extra: 'private' }, { authority: 'deploy' }, { activation: true }, { evidenceTrust: 'verified' }]) assert.equal(reviewPortfolioRelease(expected, { ...packet, ...change }).recommendation, 'hold');
});
test('missing or failing phases stay blocked', () => {
  for (const status of ['fail', 'blocked', 'unknown', 'fake']) assert.equal(reviewPortfolioRelease(expected, { ...packet, gates: { ...gates, ci_check: status } }).recommendation, 'hold');
  assert.equal(reviewPortfolioRelease(expected, { ...packet, gates: {} }).recommendation, 'hold');
});
test('invalid expected identity is rejected', () => {
  assert.equal(reviewPortfolioRelease({ ...expected, head: 'main' }, packet).recommendation, 'hold');
  assert.equal(reviewPortfolioRelease(null, packet).recommendation, 'hold');
});
