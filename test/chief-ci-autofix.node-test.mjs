import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eligible, inspectJobs, runLane } from '../scripts/chief-ci-autofix.mjs';

const head = 'a'.repeat(40);
const repository = { full_name: 'jussray/chief-ai-machine' };
const run = {
  id: 123,
  workflow_id: 7,
  event: 'push',
  head_branch: 'main',
  head_repository: repository,
  repository,
  path: '.github/workflows/quality-gate.yml',
  status: 'completed',
  conclusion: 'failure',
  run_attempt: 1,
  head_sha: head,
};
const job = {
  id: 1,
  run_id: 123,
  head_sha: head,
  status: 'completed',
  conclusion: 'failure',
  steps: [],
};
const page = jobs => ({ total_count: jobs.length, jobs });
const event = { action: 'completed', workflow_run: run };

test('accepts only exact current Chief Quality Gate main failures', () => {
  assert.equal(eligible(run, head), true);
  for (const changes of [
    { head_repository: {} },
    { repository: {} },
    { event: 'pull_request' },
    { path: 'other' },
    { head_sha: 'b'.repeat(40) },
    { status: 'queued' },
  ]) {
    assert.equal(Boolean(eligible({ ...run, ...changes }, head)), false);
  }
});

test('zero-step failures are review evidence, never retry authority', () => {
  assert.equal(inspectJobs(page([job])), 'startup_review');
  assert.equal(inspectJobs({ ...page([job]), total_count: 101 }), 'evidence_missing');
  assert.equal(inspectJobs(page([])), 'evidence_missing');
});

function fake({ jobs = [job], laterHead = head, latestAttempt = 1, afterJobs = null } = {}) {
  let branchReads = 0;
  let jobsRead = false;
  const posts = [];
  return {
    posts,
    api: async (path, method = 'GET') => {
      if (method === 'POST') {
        posts.push(path);
        return;
      }
      if (path.includes('/jobs?')) {
        jobsRead = true;
        return page(jobs);
      }
      if (path.includes('/git/ref/')) {
        return { object: { sha: ++branchReads === 1 ? head : laterHead } };
      }
      return { ...run, run_attempt: branchReads ? latestAttempt : 1, ...(jobsRead ? afterJobs : null) };
    },
  };
}

test('startup evidence never causes a GitHub mutation', async () => {
  const { api, posts } = fake();
  const result = await runLane(event, api);
  assert.equal(result.state, 'startup_review');
  assert.equal(result.recurrenceFamily, 'zero_step_failure');
  assert.equal(result.retryAuthorized, false);
  assert.equal(result.mutationAuthorized, false);
  assert.deepEqual(posts, []);
});

test('executed failures remain non-mutating repair handoffs', async () => {
  const { api, posts } = fake({
    jobs: [{ ...job, steps: [{ number: 1, name: 'Run unit tests', status: 'completed', conclusion: 'failure' }] }],
  });
  const result = await runLane(event, api);
  assert.equal(result.state, 'code_review');
  assert.equal(result.recurrenceFamily, 'executed_step_failure');
  assert.equal(result.retryAuthorized, false);
  assert.equal(result.mutationAuthorized, false);
  assert.equal(result.mergeAuthorized, false);
  assert.equal(result.deployAuthorized, false);
  assert.deepEqual(posts, []);
});

test('stale head and superseded rerun remain non-mutating', async () => {
  for (const options of [{ laterHead: 'b'.repeat(40) }, { latestAttempt: 2 }]) {
    const { api, posts } = fake(options);
    assert.equal((await runLane(event, api)).state, 'stale_or_superseded');
    assert.deepEqual(posts, []);
  }
});

test('latest run is rechecked after jobs, with no family on superseded evidence', async () => {
  for (const afterJobs of [{ run_attempt: 2 }, { conclusion: 'success' }, { workflow_id: 999 }]) {
    const { api, posts } = fake({ afterJobs });
    const result = await runLane(event, api);
    assert.equal(result.state, 'stale_or_superseded');
    assert.equal(Object.hasOwn(result, 'recurrenceFamily'), false);
    assert.equal(result.mutationAuthorized, false);
    assert.deepEqual(posts, []);
  }
});

test('family labels are fixed and omitted when no failed step is observed', async () => {
  const stepName = 'Run unit tests synthetic-private-step-marker';
  const { api } = fake({
    jobs: [{ ...job, steps: [{ name: stepName, conclusion: 'failure' }] }],
  });
  const result = await runLane(event, api);
  assert.equal(result.recurrenceFamily, 'executed_step_failure');
  assert.doesNotMatch(JSON.stringify(result), /synthetic-private-step-marker/);
  const noFailure = fake({ jobs: [{ ...job, steps: [{ name: stepName, conclusion: 'success' }] }] });
  assert.equal(Object.hasOwn(await runLane(event, noFailure.api), 'recurrenceFamily'), false);
});

test('Chief recovery workflow is read-only and cannot rerun Actions', () => {
  const workflow = readFileSync(new URL('../.github/workflows/chief-ci-autofix.yml', import.meta.url), 'utf8');
  assert.match(workflow, /actions: read/);
  assert.doesNotMatch(workflow, /actions:\s*write|rerun-failed-jobs/);
  assert.match(workflow, /Classify exact failed attempt without mutation/);
});

const preJobRun = { ...run, conclusion: 'startup_failure' };
const preJobEvent = { action: 'completed', workflow_run: preJobRun };
function preJobApi({ observed = preJobRun, jobPage = page([]), latest = null } = {}) {
  let jobRead = false;
  return async path => {
    if (path.includes('/git/ref/')) return { object: { sha: head } };
    if (path.includes('/jobs?')) { jobRead = true; return jobPage; }
    return jobRead && latest ? latest : observed;
  };
}
test('classify explicit startup_failure with complete zero-job inventory without granting authority', async () => {
  const result = await runLane(preJobEvent, preJobApi());
  assert.equal(result.state, 'startup_review');
  assert.equal(result.recurrenceFamily, 'zero_step_failure');
  for (const key of ['retryAuthorized','mutationAuthorized','mergeAuthorized','deployAuthorized']) assert.equal(result[key], false);
});
test('do not classify incomplete inventory or contradictory jobs as pre-job proof', async () => {
  for (const jobPage of [{total_count: 1, jobs: []}, page([job])]) {
    assert.equal((await runLane(preJobEvent, preJobApi({jobPage}))).state, 'evidence_missing');
  }
});
test('changed conclusion invalidates exact-attempt evidence', async () => {
  assert.equal((await runLane(preJobEvent, preJobApi({latest: {...preJobRun, conclusion: 'failure'}}))).state, 'stale_or_superseded');
});
test('pull_request_target remains outside the trusted main-push lane', async () => {
  const observed = {...preJobRun, event: 'pull_request_target'};
  assert.equal((await runLane({action: 'completed',workflow_run:observed}, preJobApi({observed}))).state, 'stale_or_superseded');
});
test('trusted recovery trigger admits startup_failure without expanding the push boundary', () => {
  const workflow = readFileSync(new URL('../.github/workflows/chief-ci-autofix.yml', import.meta.url), 'utf8');
  assert.match(workflow, /github\.event\.workflow_run\.event == 'push'/);
  assert.match(workflow, /github\.event\.workflow_run\.conclusion == 'startup_failure'/);
  assert.doesNotMatch(workflow, /actions:\s*write/);
});
