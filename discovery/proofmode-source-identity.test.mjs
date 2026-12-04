import test from 'node:test';
import assert from 'node:assert/strict';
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
