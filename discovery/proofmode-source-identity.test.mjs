import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPublicRepositoryEvidence } from '../plugins/proofmode/src/github.js';

const SHA = 'a'.repeat(40);
const TREE = 'b'.repeat(40);
const request = { owner: 'jussray', repo: 'Sekret-Bip', ref: SHA };
const metadata = { full_name: 'jussray/Sekret-Bip', id: 1251880174, visibility: 'public', default_branch: 'main', html_url: 'https://github.com/jussray/Sekret-Bip' };
const reply = body => new Response(JSON.stringify(body), { status: 200 });
test('rejects redirected or missing repository identity before reading source', async () => {
  for (const value of [{ ...metadata, full_name: 'jussray/Sekret-Bip-Parents' }, { ...metadata, full_name: undefined }]) {
    let calls = 0;
    await assert.rejects(loadPublicRepositoryEvidence(request, { fetchImpl: async () => { calls++; return reply(value); } }), { code: 'repository_identity_mismatch' });
    assert.equal(calls, 1);
  }
});
test('rejects an exact SHA request resolving to a different commit', async () => {
  let calls = 0;
  await assert.rejects(loadPublicRepositoryEvidence(request, { fetchImpl: async () => ++calls === 1 ? reply(metadata) : reply({ sha: 'c'.repeat(40), commit: { tree: { sha: TREE } } }) }), { code: 'source_revision_mismatch' });
  assert.equal(calls, 2);
});
test('pins README lookup to resolved commit for moving branch', async () => {
  const fetchImpl = async url => {
    if (url.endsWith('/repos/jussray/Sekret-Bip')) return reply(metadata);
    if (url.includes('/commits/')) return reply({ sha: SHA, commit: { tree: { sha: TREE } } });
    if (url.includes('/git/trees/')) return reply({ tree: [] });
    if (url.includes('/readme?')) { assert.ok(url.endsWith('ref=' + SHA)); return reply({}); }
    if (url.includes('/actions/runs?')) return reply({ workflow_runs: [] });
    if (url.includes('/deployments?')) return reply([]);
    throw Error('unexpected request');
  };
  assert.equal((await loadPublicRepositoryEvidence({ ...request, ref: 'main' }, { fetchImpl })).headSha, SHA);
});

test('archive without canonical metadata cannot certify the requested repository', async () => {
  const { classifyRepositoryEvidence } = await import('../plugins/proofmode/src/audit.js');
  const { createProofModeReceipt } = await import('../plugins/proofmode/src/proof-receipt.js');
  const report = classifyRepositoryEvidence({ owner: request.owner, repo: request.repo, ref: SHA, headSha: SHA, repositoryIdentityVerified: false, readme: 'production ready', paths: ['package.json', 'src/a.js', 'src/b.js', 'src/c.js'] });
  assert.equal(report.readiness, 'evidence_incomplete');
  assert.equal(report.repositoryIdentityVerified, false);
  assert.ok(report.layers.every(layer => layer.state === 'not_proven'));
  const receipt = createProofModeReceipt(report, { receiptId: '11111111-1111-4111-8111-111111111111', issuedAt: '2026-12-04T00:00:00.000Z' });
  assert.equal(receipt.state, 'unknown');
  assert.equal(receipt.evidence.find(item => item.type === 'repository_snapshot').state, 'unknown');
});


test('standalone ProofMode tests delegate to the root Vitest runner', () => {
  const readPackage = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const plugin = readPackage('../plugins/proofmode/package.json');
  const root = readPackage('../package.json');
  assert.equal(plugin.scripts.test, 'npm --prefix ../.. run test -- plugins/proofmode/test');
  assert.match(root.scripts.test, /vitest run --exclude support\\/support-agent\\.test\\.mjs$/);
  assert.ok(root.devDependencies.vitest);
});

test('retains exact-head failed attempts without promoting stale or unfinished workflow evidence', async () => {
  const fetchImpl = async url => {
    if (url.endsWith('/repos/jussray/Sekret-Bip')) return reply(metadata);
    if (url.includes('/commits/')) return reply({ sha: SHA, commit: { tree: { sha: TREE } } });
    if (url.includes('/git/trees/')) return reply({ tree: [] });
    if (url.includes('/readme?')) return reply({});
    if (url.includes('/actions/runs?')) return reply({ workflow_runs: [
      { name: 'Stale CI', head_sha: TREE, status: 'completed', conclusion: 'success' },
      { name: 'Unknown CI', status: 'completed', conclusion: 'success' },
      { name: 'Pending CI', head_sha: SHA, status: 'queued', conclusion: 'success' },
      { name: 'Failed CI', head_sha: SHA, status: 'completed', conclusion: 'failure' },
      { name: 'Live CI', head_sha: SHA, status: 'completed', conclusion: 'success' },
    ] });
    if (url.includes('/deployments?')) return reply([]);
    throw Error('unexpected request');
  };
  const result = await loadPublicRepositoryEvidence(request, { fetchImpl });
  assert.deepEqual(result.workflows.map(({name, conclusion}) => ({name, conclusion})), [
    { name: 'Pending CI', conclusion: 'unknown' },
    { name: 'Failed CI', conclusion: 'failure' },
    { name: 'Live CI', conclusion: 'success' },
  ]);
});
