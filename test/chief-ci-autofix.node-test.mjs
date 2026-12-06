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
  assert.equal(inspectJobs(page([job, { ...job }]), run), 'evidence_missing');
  assert.equal(inspectJobs(page([])), 'evidence_missing');
});

function fake({ jobs = [job], laterHead = head, latestAttempt = 1, afterJobsRetry = null } = {}) {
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
      if (path.includes('/attempts/')) return { ...run };
      if (path.includes('/git/ref/')) {
        return { object: { sha: ++branchReads === 1 ? head : laterHead } };
      }
      return jobsRead && afterJobsRetry ? { ...run, ...afterJobsRetry } : { ...run, run_attempt: latestAttempt };
    },
  };
}

test('startup evidence never causes a GitHub mutation', async () => {
  const { api, posts } = fake();
  const result = await runLane(event, api);
  assert.equal(result.state, 'startup_review');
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

test('same-head retry starting during job collection invalidates the receipt', async () => {
  for (const afterJobsRetry of [
    { run_attempt: 2, status: 'in_progress', conclusion: null },
    { run_attempt: 2, status: 'completed', conclusion: 'failure' },
  ]) {
    const { api, posts } = fake({ afterJobsRetry });
    assert.deepEqual(await runLane(event, api), {
      state: 'stale_or_superseded',
      retryAuthorized: false,
      mutationAuthorized: false,
      mergeAuthorized: false,
      deployAuthorized: false,
    });
    assert.deepEqual(posts, []);
  }
});

test('Chief recovery workflow is read-only and cannot rerun Actions', () => {
  const workflow = readFileSync(new URL('../.github/workflows/chief-ci-autofix.yml', import.meta.url), 'utf8');
  assert.match(workflow, /actions: read/);
  assert.doesNotMatch(workflow, /actions:\s*write|rerun-failed-jobs/);
  assert.match(workflow, /Classify exact failed attempt without mutation/);
});
