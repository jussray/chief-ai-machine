import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const expectedConfig = {
  name: 'chief-public-front-door',
  main: 'front-door/worker.mjs',
  compatibility_date: '2026-10-16',
  preview_urls: false,
  routes: [
    { pattern: 'chief.foundercontrolroom.org/', zone_name: 'foundercontrolroom.org' },
    { pattern: 'chief.foundercontrolroom.org/__frontdoor_home*', zone_name: 'foundercontrolroom.org' },
    { pattern: 'chief.jussco.company/*', zone_name: 'jussco.company' },
    { pattern: 'chief.jussco.company/login*', zone_name: 'jussco.company' },
    { pattern: 'chief.jussco.company/signup*', zone_name: 'jussco.company' },
  ],
};

export function verifyScope(config) {
  // No extra properties, alternate hosts, routes, binding or environment overrides.
  assert.deepEqual(config, expectedConfig, 'Unexpected Chief front-door config or routing scope');
}

export function verifyHead(expected, checkout, main = undefined) {
  assert.match(expected ?? '', /^[a-f0-9]{40}$/, 'Exact expected SHA required');
  assert.equal(checkout, expected, 'Unexpected checkout SHA');
  if (main !== undefined) assert.equal(main, expected, 'Canonical main moved; prepare again');
}

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export async function verifyJourney(worker) {
  const standalone = 'https://chief.jussco.company';
  const legacy = 'https://chief.foundercontrolroom.org';
  const site = 'https://chief.jussco.chatgpt.site';
  const request = (url, method = 'GET') => worker.fetch(new globalThis.Request(url, {method}));
  const root = await request(standalone + '/?next=https://example.com/');
  assert.equal(root.status, 200);
  const body = await root.text();
  assert.ok(body.includes('<link rel="canonical" href="' + standalone + '/">'));
  assert.ok(body.includes(site + '/chief-lion.webp'));
  assert.ok(body.includes('href="' + site + '/signup">Get started'));
  assert.ok(body.includes('href="' + site + '/login"'));
  assert.ok(body.includes(site + '/signin-with-chatgpt?return_to=%2Fapp%2F'));
  assert.ok(!body.includes('example.com'));
  assert.ok(!body.includes('chief.foundercontrolroom.org'));
  for (const path of ['/signup', '/login']) {
    const redirect = await request(standalone + path + '?next=https://example.com/');
    assert.equal(redirect.status, 307);
    assert.equal(redirect.headers.get('Location'), site + path);
    assert.equal(redirect.headers.get('Cache-Control'), 'no-store');
    assert.equal(redirect.headers.get('Set-Cookie'), null);
    assert.equal((await request(standalone + path, 'POST')).status, 404);
  }
  for (const path of ['/app', '/admin', '/api/chief/runtime-proof', '/signup/child']) {
    assert.equal((await request(standalone + path)).status, 404);
  }
  assert.equal((await request('https://example.com/')).status, 404);
  assert.equal((await request(standalone + '/', 'POST')).status, 404);
  const embedded = await request(legacy + '/');
  assert.equal(embedded.status, 200);
  const embeddedBody = await embedded.text();
  assert.ok(embeddedBody.includes('<link rel="canonical" href="' + legacy + '/"'));
  assert.equal((await request(legacy + '/signup')).status, 404);
  assert.equal((await request(legacy + '/api/chief/runtime-proof')).status, 404);
  return { standaloneBodySha256: digest(body), embeddedBodySha256: digest(embeddedBody) };
}

async function main() {
  const output = process.argv[2];
  assert.ok(output, 'Supply receipt output path');
  const checkout = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
  verifyHead(process.env.EXPECTED_HEAD_SHA, checkout);
  const configBytes = readFileSync('wrangler.front-door.jsonc');
  const workerBytes = readFileSync('front-door/worker.mjs');
  verifyScope(JSON.parse(configBytes.toString('utf8')));
  const worker = (await import(new URL('../front-door/worker.mjs', import.meta.url))).default;
  const witness = await verifyJourney(worker);
  writeFileSync(output, JSON.stringify({
    repository: 'jussray/chief-ai-machine',
    sourceSha: checkout,
    worker: expectedConfig.name,
    routes: expectedConfig.routes,
    configSha256: digest(configBytes),
    workerSha256: digest(workerBytes),
    localResponseWitness: witness,
    deploymentAuthorized: false,
    providerDeploymentVerified: false,
    anonymousRuntimeVerified: false,
  }, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
