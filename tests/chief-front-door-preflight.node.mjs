import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyScope, verifyHead, verifyJourney } from '../scripts/chief-front-door-preflight.mjs';
import { scanWorkflowText } from '../scripts/verify-operational-authority.mjs';
import worker from '../front-door/worker.mjs';

const config = JSON.parse(readFileSync(new URL('../wrangler.front-door.jsonc', import.meta.url), 'utf8'));
const sha = 'a'.repeat(40);

test('only the existing Chief presentation worker and five routes are accepted', () => {
  assert.doesNotThrow(() => verifyScope(config));
  const variants = [
    {...config, name: 'chief-ai'},
    {...config, main: 'worker/index.js'},
    {...config, preview_urls: true},
    {...config, routes: [...config.routes, {pattern: '*chief.jussco.company/*', zone_name: 'jussco.company'}]},
    {...config, routes: config.routes.slice(1)},
    {...config, routes: [{...config.routes[0], zone_name: 'jussco.company'}, ...config.routes.slice(1)]},
    {...config, env: {production: {name: 'chief-ai'}}},
    {...config, vars: {SECRET: 'unexpected'}},
  ];
  for (const bad of variants) assert.throws(() => verifyScope(bad));
});

test('stale, malformed and mismatched SHA fail closed', () => {
  assert.doesNotThrow(() => verifyHead(sha, sha, sha));
  assert.throws(() => verifyHead(sha, 'b'.repeat(40), sha));
  assert.throws(() => verifyHead(sha, sha, 'b'.repeat(40)));
  assert.throws(() => verifyHead('main', sha));
  assert.throws(() => verifyHead(undefined, sha));
});

test('local exact worker serves branded Chief and fixed native Site CTAs without granting access', async () => {
  const witness = await verifyJourney(worker);
  assert.match(witness.standaloneBodySha256, /^[a-f0-9]{64}$/);
  assert.notEqual(witness.standaloneBodySha256, witness.embeddedBodySha256);
});

test('stale redirect or wrong CTA fails the local release witness', async () => {
  await assert.rejects(() => verifyJourney({ fetch: () => new Response(null, {status: 302}) }));
  await assert.rejects(() => verifyJourney({ fetch: () => new Response('<h1>Static preview</h1>') }));
});

test('prepare workflow cancels superseded PR candidates without cancelling manual packages', () => {
  const workflow = readFileSync(new URL('../.github/workflows/chief-front-door-prepare.yml', import.meta.url), 'utf8');
  assert.match(workflow, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/);
  const path = '.github/workflows/chief-front-door-prepare.yml';
  assert.deepEqual(scanWorkflowText(workflow, path).filter(result => !result.ok), []);
  const stale = workflow.replace(/cancel-in-progress:.*/, 'cancel-in-progress: false');
  assert.ok(scanWorkflowText(stale, path).some(result => result.classification === 'superseded-pr-runs-not-cancelled'));
});
