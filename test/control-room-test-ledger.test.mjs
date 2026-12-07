import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  aggregateTestLedger,
  buildTestLedger,
  enforceTestLedgerPolicy,
  mapCheckState,
  selectLatestChecks,
} from '../scripts/control-room-test-ledger.mjs';
import {
  buildPolicyLedger,
  classifyChecks,
  enforcePolicyLedger,
  observePolicyChecks,
} from '../scripts/control-room-test-ledger-v2.mjs';

const SHA = '79b4f386f362087c9c965560fc906edc226cf6f7';
const run = (overrides = {}) => ({
  id: 1,
  name: 'Quality Gate',
  status: 'completed',
  conclusion: 'success',
  head_sha: SHA,
  started_at: '2026-08-05T20:00:00Z',
  completed_at: '2026-08-05T20:01:00Z',
  details_url: 'https://github.com/jussray/chief-ai-machine/actions/runs/1',
  app: { slug: 'github-actions' },
  ...overrides,
});

const policyLedger = (states, observerState = 'stable') => buildTestLedger({
  repository: 'jussray/chief-ai-machine',
  sha: SHA,
  branch: 'main',
  runId: '1',
  checks: states.map((state) => ({ state })),
  observerState,
});

describe('Control Room exact-head test ledger', () => {
  it('maps check states without false green', () => {
    expect(mapCheckState(run())).toBe('passed');
    expect(mapCheckState(run({ conclusion: 'neutral' }))).toBe('skipped');
    expect(mapCheckState(run({ conclusion: 'failure' }))).toBe('failed');
    expect(mapCheckState(run({ status: 'in_progress', conclusion: null }))).toBe('running');
    expect(mapCheckState(run({ status: 'completed', conclusion: null }))).toBe('unknown');
  });

  it('keeps every latest exact-head lane while marking the Cloudflare app signal observational', () => {
    const checks = selectLatestChecks(
      [
        run({ id: 1, completed_at: '2026-08-05T20:01:00Z' }),
        run({ id: 2, conclusion: 'failure', completed_at: '2026-08-05T20:02:00Z' }),
        run({ id: 3, name: 'Freestyle Save Playwright' }),
        run({ id: 4, name: 'Cloudflare Pages', app: { slug: 'cloudflare-pages' } }),
        run({ id: 5, name: 'Publish exact-head test ledger' }),
        run({
          id: 6,
          name: 'Workers Builds: chief-ai',
          conclusion: 'failure',
          app: { slug: 'cloudflare-workers-and-pages' },
        }),
      ],
      SHA,
      'Publish exact-head test ledger',
    );

    expect(checks.map((item) => item.name)).toEqual([
      'Cloudflare Pages',
      'Freestyle Save Playwright',
      'Quality Gate',
      'Workers Builds: chief-ai',
    ]);
    expect(checks.find((item) => item.name === 'Quality Gate')?.state).toBe('failed');
    expect(checks.find((item) => item.name === 'Quality Gate')?.blocking).toBe(true);
    expect(checks.find((item) => item.name === 'Workers Builds: chief-ai')).toMatchObject({
      state: 'failed',
      authority: 'observational',
      blocking: false,
    });
  });

  it('preserves distinct aggregate states without false-failing on observational provider signals', () => {
    expect(aggregateTestLedger([]).state).toBe('unknown');
    expect(aggregateTestLedger([{ state: 'passed' }]).state).toBe('passed');
    expect(aggregateTestLedger([{ state: 'skipped' }]).state).toBe('warning');
    expect(aggregateTestLedger([{ state: 'queued' }]).state).toBe('pending');
    expect(aggregateTestLedger([{ state: 'failed' }]).state).toBe('failed');
    expect(aggregateTestLedger([
      { state: 'passed' },
      { state: 'failed', blocking: false },
    ])).toMatchObject({
      state: 'warning',
      counts: { blockingFailed: 0, observationalFailed: 1 },
    });
  });

  it('builds sanitized exact-SHA evidence', () => {
    const ledger = buildTestLedger({
      repository: 'jussray/chief-ai-machine',
      sha: SHA,
      branch: 'main',
      runId: '1',
      checks: selectLatestChecks([run()], SHA),
    });
    expect(ledger.commitSha).toBe(SHA);
    expect(ledger.source.includesAllDiscoveredChecks).toBe(true);
    expect(ledger.source.preservesObservationalProviderSignals).toBe(true);
    expect(JSON.stringify(ledger)).not.toContain('token');
  });

  it('fails closed on blocking evidence while allowing observational and skipped warnings', () => {
    const evidencePath = 'artifacts/control-room-test-ledger.json';
    const observationalWarning = buildTestLedger({
      repository: 'jussray/chief-ai-machine',
      sha: SHA,
      branch: 'main',
      runId: '1',
      checks: [
        { state: 'passed' },
        { state: 'failed', blocking: false, authority: 'observational' },
      ],
      observerState: 'stable',
    });

    expect(() => enforceTestLedgerPolicy(policyLedger(['passed']), evidencePath)).not.toThrow();
    expect(() => enforceTestLedgerPolicy(policyLedger(['passed', 'skipped']), evidencePath)).not.toThrow();
    expect(() => enforceTestLedgerPolicy(observationalWarning, evidencePath)).not.toThrow();
    expect(() => enforceTestLedgerPolicy(policyLedger([]), evidencePath))
      .toThrow(/no exact-head checks were discovered/);
    expect(() => enforceTestLedgerPolicy(policyLedger(['failed']), evidencePath))
      .toThrow(/1 failed check/);
    expect(() => enforceTestLedgerPolicy(policyLedger(['queued', 'running']), evidencePath))
      .toThrow(/2 pending checks/);
    expect(() => enforceTestLedgerPolicy(policyLedger(['unknown']), evidencePath))
      .toThrow(/1 unknown check/);
    expect(() => enforceTestLedgerPolicy(policyLedger(['passed'], 'window-expired'), evidencePath))
      .toThrow(/did not reach a stable terminal state/);
  });

  it('keeps unlisted discovered checks visible without granting authority', () => {
    const checks = [
      { name: 'Unit Tests', state: 'passed', app: 'github-actions' },
      { name: 'SonarQube – Founder Intelligence', state: 'queued', app: 'github-actions' },
      { name: 'Workers Builds: chief-ai', state: 'passed', app: 'cloudflare-workers-and-pages' },
    ];
    const classified = classifyChecks(checks, ['Unit Tests']);
    expect(classified.find((check) => check.name === 'Unit Tests')?.authority).toBe('required');
    expect(classified.find((check) => check.name === 'SonarQube – Founder Intelligence')?.authority).toBe('advisory');
    expect(classified.find((check) => check.name === 'Workers Builds: chief-ai')?.authority).toBe('advisory');
  });

  it('blocks only on repository-required checks while preserving advisory discovery evidence', () => {
    const ledger = buildPolicyLedger({
      repository: 'jussray/chief-ai-machine',
      sha: SHA,
      branch: 'main',
      runId: '1',
      observerState: 'stable',
      policyPath: '.control-room/test-ledger.manifest.json',
      requiredNames: ['Typecheck', 'Unit Tests'],
      checks: [
        { name: 'Typecheck', state: 'passed', app: 'github-actions' },
        { name: 'Unit Tests', state: 'passed', app: 'github-actions' },
        { name: 'SonarQube – Founder Intelligence', state: 'queued', app: 'github-actions' },
      ],
    });

    expect(ledger.aggregate).toEqual(expect.objectContaining({ state: 'passed' }));
    expect(ledger.discoveryAggregate).toEqual(expect.objectContaining({ state: 'pending' }));
    expect(ledger.missingRequiredChecks).toEqual([]);
    expect(() => enforcePolicyLedger(ledger)).not.toThrow();
  });

  it('fails closed when a repository-required check is missing or non-terminal', () => {
    const missing = buildPolicyLedger({
      repository: 'jussray/chief-ai-machine',
      sha: SHA,
      branch: 'main',
      runId: '1',
      observerState: 'window-expired',
      policyPath: '.control-room/test-ledger.manifest.json',
      requiredNames: ['Typecheck', 'Unit Tests'],
      checks: [{ name: 'Typecheck', state: 'passed', app: 'github-actions' }],
    });
    expect(() => enforcePolicyLedger(missing)).toThrow(/missing required checks: Unit Tests/);

    const pending = buildPolicyLedger({
      repository: 'jussray/chief-ai-machine',
      sha: SHA,
      branch: 'main',
      runId: '1',
      observerState: 'window-expired',
      policyPath: '.control-room/test-ledger.manifest.json',
      requiredNames: ['Typecheck', 'Unit Tests'],
      checks: [
        { name: 'Typecheck', state: 'passed', app: 'github-actions' },
        { name: 'Unit Tests', state: 'queued', app: 'github-actions' },
      ],
    });
    expect(() => enforcePolicyLedger(pending)).toThrow(/1 pending required check/);
  });

  it.each([0, 1])('retains a blocked receipt when GitHub observation fails after %s successful polls', async (successfulPolls) => {
    const dir = mkdtempSync(join(tmpdir(), 'chief-ledger-observation-'));
    const policyPath = join(dir, 'policy.json');
    const outputPath = join(dir, 'ledger.json');
    writeFileSync(policyPath, JSON.stringify({ policy: { requiredChecks: ['Quality Gate'] } }));
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      if (calls <= successfulPolls) return { ok: true, json: async () => ({ check_runs: [run()] }) };
      return { ok: false, status: 403, text: async () => 'sensitive-provider-response' };
    };
    await expect(observePolicyChecks({
      GITHUB_REPOSITORY: 'jussray/chief-ai-machine',
      EXPECTED_HEAD_SHA: SHA,
      GITHUB_TOKEN: 'fixture-token',
      CONTROL_ROOM_LEDGER_POLICY_PATH: policyPath,
      CONTROL_ROOM_TEST_LEDGER_PATH: outputPath,
      CONTROL_ROOM_LEDGER_TIMEOUT_MS: '5000',
      CONTROL_ROOM_LEDGER_POLL_MS: '1',
    }, { fetchImpl })).rejects.toThrow(/GitHub check observation unavailable/);
    const raw = readFileSync(outputPath, 'utf8');
    const receipt = JSON.parse(raw);
    expect(receipt.commitSha).toBe(SHA);
    expect(receipt.runner.observerState).toBe('provider-unavailable');
    expect(receipt.runner.authoritativeForMerge).toBe(false);
    expect(receipt.source.includesAllDiscoveredChecks).toBe(false);
    expect(receipt.aggregate.state).toBe('unknown');
    expect(receipt.checks).toEqual([]);
    expect(receipt.lastObservedChecks).toHaveLength(successfulPolls);
    expect(receipt.missingRequiredChecks).toEqual(['Quality Gate']);
    expect(raw).not.toContain('fixture-token');
    expect(raw).not.toContain('sensitive-provider-response');
    expect(() => enforcePolicyLedger(receipt)).toThrow();
    expect(calls).toBe(successfulPolls + 1);
  });
});
