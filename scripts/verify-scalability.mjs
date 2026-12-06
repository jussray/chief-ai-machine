// Local-only synthetic route smoke. Not a Cloudflare or production capacity test.
import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { handleChiefCapabilityPlan } from '../worker/chief-capability-plan.js';
import { createCapabilityRegistry } from '../src/domain/capability-registry.js';
import { createGoalPlan } from '../src/domain/goal-plan.js';
import { sha256Hex } from '../src/domain/capability-plan.js';

const limits = Object.freeze({ requests: 128, concurrency: 8, p95Ms: 500, wallMs: 15000 });
const route = 'https://chief.example/api/chief/capability-plan';
const sha = process.env.EXPECTED_HEAD_SHA || 'a'.repeat(40);
const registrySnapshot = createCapabilityRegistry({
  registryId: 'synthetic-scale-fixture', version: '1.0', approvedBy: 'fixture',
  capabilities: [{
    id: 'synthetic-review', version: '1.0', origin: 'repo-native', owner: 'fixture',
    sourceHash: sha256Hex('synthetic-scale-fixture'), authorityCeiling: 'reason',
  }],
});
const bodies = ['alpha', 'beta'].map(label => JSON.stringify({
  goalPlan: createGoalPlan({
    goal: 'Synthetic review ' + label, project: 'chief-ai-machine',
    definitionOfDone: 'Proposal stays isolated', strategicLenses: ['ooda'],
    capabilities: ['synthetic-review'], proofRequirements: ['Synthetic fixture only'],
    rollback: 'Discard fixture', nextGate: 'Review only',
  }),
  registrySnapshot, expectedHeadSha: sha, requestedAuthority: 'reason',
}));

let outboundAttempts = 0;
const previousFetch = globalThis.fetch;
globalThis.fetch = async () => {
  outboundAttempts++;
  throw new Error('SCALABILITY_EXTERNAL_FETCH_BLOCKED');
};

const failures = new Set();
const samples = [];
const ids = new Set();
const baseline = [];
const rssBefore = process.memoryUsage().rss;
let wallMs = 0;
let completed = 0;
let recovery = false;
let peakInFlight = 0;
let inFlight = 0;

async function invoke(body) {
  const response = await handleChiefCapabilityPlan(new globalThis.Request(route, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
  }));
  return { status: response.status, payload: await response.json() };
}

function checkProposal(result, expectedHash) {
  const d = result.payload?.data;
  const hash = d?.capabilityPlan?.planHash;
  if (result.status !== 200 || result.payload?.error !== null ||
      !/^[a-f0-9]{64}$/.test(hash || '') ||
      (expectedHash && hash !== expectedHash) ||
      d?.capabilityPlan?.expectedHeadSha !== sha ||
      d?.governanceBoundary?.executionAuthorized !== false ||
      d?.trustTransition?.executionAllowed !== false ||
      d?.handoffReceipt?.actionAuthority !== false) {
    failures.add('INVALID_OR_NONDETERMINISTIC_PROPOSAL');
  }
  return hash;
}

try {
  for (const body of bodies) baseline.push(checkProposal(await invoke(body)));
  if (!baseline[0] || baseline[0] === baseline[1]) failures.add('FIXTURE_ISOLATION_FAILED');

  const start = performance.now();
  let next = 0;
  await Promise.all(Array.from({ length: limits.concurrency }, async () => {
    while (next < limits.requests) {
      const index = next++;
      const began = performance.now();
      inFlight++;
      peakInFlight = Math.max(peakInFlight, inFlight);
      try {
        const result = await invoke(bodies[index % bodies.length]);
        checkProposal(result, baseline[index % bodies.length]);
        const id = result.payload?.meta?.requestId;
        if (typeof id !== 'string' || !id || ids.has(id)) failures.add('REQUEST_ID_COLLISION');
        else ids.add(id);
      } catch {
        failures.add('REQUEST_FAILED');
      } finally {
        inFlight--;
        completed++;
        samples.push(performance.now() - began);
      }
    }
  }));
  wallMs = performance.now() - start;
  const rejected = await invoke('{');
  const after = await invoke(bodies[0]);
  recovery = rejected.status === 400 && after.status === 200 &&
    checkProposal(after, baseline[0]) === baseline[0];
  if (!recovery) failures.add('MALFORMED_REQUEST_RECOVERY_FAILED');
} catch {
  failures.add('SCALABILITY_HARNESS_FAILED');
} finally {
  globalThis.fetch = previousFetch;
}

samples.sort((a, b) => a - b);
const p95 = samples.length ? samples[Math.ceil(samples.length * 0.95) - 1] : null;
if (completed !== limits.requests || ids.size !== limits.requests) failures.add('INCOMPLETE_SAMPLE');
if (peakInFlight !== limits.concurrency) failures.add('CONCURRENCY_NOT_EXERCISED');
if (p95 === null || p95 > limits.p95Ms) failures.add('P95_BUDGET_EXCEEDED');
if (wallMs > limits.wallMs) failures.add('WALL_BUDGET_EXCEEDED');
if (outboundAttempts) failures.add('UNEXPECTED_EXTERNAL_FETCH');

writeFileSync('scalability-smoke-receipt.json', JSON.stringify({
  contract: 'synthetic-scalability-smoke/v1',
  scope: 'in-process synthetic capability proposal handler; no live services',
  expectedHeadSha: sha,
  identity: process.env.EXPECTED_HEAD_SHA ? 'CI_EXPECTED_HEAD' : 'LOCAL_FIXTURE_ONLY',
  node: process.version, limits, completed, peakInFlight, p95Ms: p95, wallMs,
  requestsPerSecond: wallMs > 0 ? completed * 1000 / wallMs : null,
  rssBeforeBytes: rssBefore, rssAfterBytes: process.memoryUsage().rss,
  recovery, outboundAttempts, failures: [...failures],
  passed: failures.size === 0,
  limitations: ['Provisional CI smoke budgets, not production SLOs', 'Single process; RSS samples are not peak memory or a leak test', 'No database, provider, network, edge, or multi-instance capacity measurement'],
}, null, 2) + '\n');
if (failures.size) {
  console.error('SCALABILITY_SMOKE_FAILED');
  process.exitCode = 1;
} else {
  console.log('SCALABILITY_SMOKE_PASSED');
}
