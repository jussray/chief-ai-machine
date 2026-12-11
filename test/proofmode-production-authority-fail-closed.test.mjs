import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  assertAuthoritySnapshot,
  consumeAuthority,
  loadAuthoritySnapshot,
  validateAuthority,
  consumptionMarker,
} from '../scripts/proofmode-production-authority.mjs';

const sha = 'a'.repeat(40);
const env = {
  EXPECTED_HEAD_SHA: sha, REPOSITORY_OWNER: 'jussray',
  GITHUB_ACTOR: 'jussray', TRIGGERING_ACTOR: 'jussray',
  GITHUB_RUN_ATTEMPT: '1', AUTHORIZE_PRODUCTION: 'true',
  AUTHORITY_PR: '145', AUTHORITY_RECEIPT: 'founder-verbal-authorization',
  GITHUB_REPOSITORY: 'jussray/chief-ai-machine', GH_TOKEN: 'test-token',
};
const pr = { number: 145, state: 'open', user: { login: 'jussray' },
  head: { sha, repo: { full_name: 'jussray/chief-ai-machine' } } };
const snapshot = { pr, review: null, comments: [], env };

test('verbal founder authorization skips review lookup but still loads current PR and consumption comments', async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    if (url.includes('/pulls/145')) {
      return new Response(JSON.stringify(pr), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.includes('/issues/145/comments')) {
      return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`unexpected fetch: ${url}`);
  };
  const loaded = await loadAuthoritySnapshot(env, fakeFetch);
  assert.equal(loaded.review, null);
  assert.equal(loaded.pr.head.sha, sha);
  assert.equal(calls.some((url) => url.includes('/reviews/')), false);
});

test('direct founder verbal authorization is accepted only at the exact current head', () => {
  const receipt = assertAuthoritySnapshot(snapshot);
  assert.deepEqual(receipt, {
    expectedSha: sha,
    authorityPr: '145',
    authorityReceipt: 'founder-verbal-authorization',
    consumedMarker: consumptionMarker('founder-verbal-authorization', sha),
    authenticatedBy: 'direct-founder',
  });
  assert.throws(() => assertAuthoritySnapshot({
    ...snapshot, comments: [{ body: receipt.consumedMarker }],
  }), /already been consumed/);
});
test('wrong actor fails closed', () => {
  assert.throws(() => assertAuthoritySnapshot({
    ...snapshot, env: { ...env, GITHUB_ACTOR: 'other' },
  }), /authenticated/);
});
test('rerun fails closed', () => {
  assert.throws(() => assertAuthoritySnapshot({
    ...snapshot, env: { ...env, GITHUB_RUN_ATTEMPT: '2' },
  }), /reruns/);
});
test('authorization flag is mandatory', () => {
  assert.throws(() => assertAuthoritySnapshot({
    ...snapshot, env: { ...env, AUTHORIZE_PRODUCTION: 'false' },
  }), /authorization flag/);
});
test('wrong head fails closed', () => {
  assert.throws(() => assertAuthoritySnapshot({
    ...snapshot, env: { ...env, EXPECTED_HEAD_SHA: 'b'.repeat(40) },
  }), /head moved/);
});
test('direct founder verbal authorization accepts authority_pr=0 without fetching a carrier PR', async () => {
  const calls = [];
  const noCarrierEnv = { ...env, AUTHORITY_PR: '0' };
  const fakeFetch = async (url) => {
    calls.push(url);
    throw new Error(`unexpected fetch: ${url}`);
  };
  const loaded = await loadAuthoritySnapshot(noCarrierEnv, fakeFetch);
  assert.deepEqual(loaded, { pr: null, review: null, comments: [], activation: null });
  const receipt = await validateAuthority(noCarrierEnv, fakeFetch);
  assert.equal(receipt.authorityPr, '0');
  assert.equal(receipt.authenticatedBy, 'direct-founder');
  assert.deepEqual(calls, []);
});
test('verbal authorization without a carrier PR rejects non-owner execution', async () => {
  const noCarrierEnv = {
    ...env,
    AUTHORITY_PR: '0',
    GITHUB_ACTOR: 'other',
    TRIGGERING_ACTOR: 'other',
  };
  await assert.rejects(
    validateAuthority(noCarrierEnv, async () => { throw new Error('unexpected fetch'); }),
    /direct founder/,
  );
});
test('review-receipt path still requires a carrier PR', async () => {
  const reviewEnv = { ...env, AUTHORITY_PR: '0', AUTHORITY_RECEIPT: '5129412189' };
  await assert.rejects(
    validateAuthority(reviewEnv, async () => { throw new Error('unexpected fetch'); }),
    /AUTHORITY_PR must be a positive integer/,
  );
});
test('consume with no carrier PR is a clean no-op', async () => {
  const calls = [];
  const receipt = await consumeAuthority(
    { ...env, AUTHORITY_PR: '0' },
    async (url) => {
      calls.push(url);
      throw new Error(`unexpected fetch: ${url}`);
    },
  );
  assert.equal(receipt.authorityPr, '0');
  assert.deepEqual(calls, []);
});
test('protected access always validates and does not expose secrets at job scope', () => {
  const yaml = readFileSync(new URL('../.github/workflows/proofmode-production-playwright.yml', import.meta.url), 'utf8');
  const job = yaml.split('  protected-access:')[1].split('  verify:')[0];
  const jobEnv = job.split('    steps:')[0];
  assert.doesNotMatch(jobEnv, /secrets\.CLOUDFLARE_ACCESS_CLIENT_/);
  assert.match(job, /node scripts\/proofmode-production-authority\.mjs validate/);
  assert.doesNotMatch(job, /AUTHORITY_RECEIPT" !=/);
});
