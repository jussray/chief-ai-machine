import test from 'node:test';
import assert from 'node:assert/strict';
import { probe } from './cloudflare-browser-proof.mjs';
const accountId = 'a'.repeat(32), token = 'fixture-secret';
const png = Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
test('missing configuration blocks before network', async () => {
  let calls = 0;
  const r = await probe({accountId, token: '', fetcher: async () => { calls++; }});
  assert.equal(calls, 0); assert.equal(r.state, 'BLOCKED');
});
test('one fixed synthetic request returns only a hash and narrow evidence', async () => {
  let calls = 0;
  const r = await probe({accountId, token, fetcher: async (url, init) => {
    calls++; assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/${accountId}/browser-rendering/screenshot`);
    assert.equal(init.redirect, 'error'); assert.equal(init.headers.Authorization, `Bearer ${token}`);
    const body = JSON.parse(init.body); assert.equal(body.url, undefined); assert.equal(body.setJavaScriptEnabled, false);
    return new globalThis.Response(png, {headers: {'content-type':'image/png'}});
  }});
  assert.equal(calls, 1); assert.equal(r.state, 'VERIFIED'); assert.match(r.screenshotSha256, /^[a-f0-9]{64}$/);
  assert.equal(r.liveSiteVerified, false); assert.ok(!JSON.stringify(r).includes(token));
});
test('provider failure is sanitized and not retried', async () => {
  let calls = 0; const r = await probe({accountId, token, fetcher: async () => {calls++; return new globalThis.Response(token,{status:401});}});
  assert.equal(calls, 1); assert.equal(r.state, 'BLOCKED'); assert.equal(r.httpStatus, 401); assert.ok(!JSON.stringify(r).includes(token));
});
test('non-PNG and transport errors are blocked', async () => {
  for (const fetcher of [async () => new globalThis.Response('{}',{headers:{'content-type':'image/png'}}), async () => {throw Error(token); }]) {
    const r = await probe({accountId,token,fetcher}); assert.equal(r.state,'BLOCKED'); assert.ok(!JSON.stringify(r).includes(token));
  }
});
