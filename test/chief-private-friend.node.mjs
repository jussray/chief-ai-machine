/* global URLSearchParams */
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAccount } from '../worker/account.mjs';

const origin='https://chief.foundercontrolroom.org';
const owner='00000000-0000-4000-8000-000000000001';
const member='00000000-0000-4000-8000-000000000002';
const env={CHIEF_ACCOUNTS_ENABLED:'true',CHIEF_AUTH_URL:'https://test-chief.supabase.co',
  CHIEF_AUTH_PUBLISHABLE_KEY:'sb_publishable_fixture',CHIEF_FOUNDER_SUBJECT:owner,CHIEF_PRIVATE_FRIEND_ENABLED:'true'};
const get=(path='/account/friend',cookie='__Host-chief_session=aaa.bbb.ccc')=>new Request(origin+path,{headers:{cookie}});
const post=(body=new URLSearchParams({note:'Bills and build are fighting for my time.',energy:'low'}),headers={})=>
  new Request(origin+'/account/friend/resolve',{method:'POST',body,
    headers:{origin,'content-type':'application/x-www-form-urlencoded',cookie:'__Host-chief_session=aaa.bbb.ccc',...headers}});
function fixture({id=owner,confirmed=true,fail=false}={}) {
  const calls=[];
  return {calls,fetch:async url=>{
    const path=new URL(url).pathname;calls.push(path);
    if(path==='/rest/v1/chief_business_records') return Response.json([]);
    assert.equal(path,'/auth/v1/user');
    if(fail) return new Response(null,{status:503});
    return Response.json({id,email_confirmed_at:confirmed?'2026-11-27':null,is_anonymous:false});
  }};
}
test('default off and account activation remain separate',async()=>{
  const f=fixture();
  assert.equal((await handleAccount(get(),{...env,CHIEF_PRIVATE_FRIEND_ENABLED:undefined},f.fetch)).status,404);
  assert.equal((await handleAccount(get(),{...env,CHIEF_ACCOUNTS_ENABLED:'false'},f.fetch)).status,503);
  assert.deepEqual(f.calls,[]);
});
test('private workspace links to the form only with the flag on',async()=>{
  const f=fixture();
  assert.match(await (await handleAccount(get('/workspace'),env,f.fetch)).text(), /\/account\/friend/);
  assert.doesNotMatch(await (await handleAccount(get('/workspace'),{...env,CHIEF_PRIVATE_FRIEND_ENABLED:'false'},f.fetch)).text(), /\/account\/friend/);
});
test('private page includes no-store and noindex with the actual account CSP',async()=>{
  const f=fixture();
  const r=await handleAccount(get(),env,f.fetch);
  assert.equal(r.status,200); assert.match(r.headers.get('cache-control'), /no-store/);
  assert.match(r.headers.get('x-robots-tag'), /noindex/);
  assert.match(r.headers.get('content-security-policy'), /form-action 'self'/);
  assert.match(await r.text(), /action="\/account\/friend\/resolve"/);
});
test('signed-out, duplicate cookie and unconfirmed accounts never get an answer',async()=>{
  const f=fixture();
  for(const cookie of ['', '__Host-chief_session=aaa.bbb.ccc; __Host-chief_session=ddd.eee.fff'])
    assert.equal((await handleAccount(get(undefined,cookie),env,f.fetch)).status,303);
  assert.deepEqual(f.calls,[]);
  const g=fixture({confirmed:false});
  assert.equal((await handleAccount(get(),env,g.fetch)).status,303);
});
test('member cohort cannot bypass existing signup and founder boundary',async()=>{
  const f=fixture({id:member});
  assert.equal((await handleAccount(get(),env,f.fetch)).status,403);
  assert.equal((await handleAccount(get(),{...env,CHIEF_PUBLIC_SIGNUP_ENABLED:'true'},f.fetch)).status,200);
});
test('origin protection applies before provider work',async()=>{
  const f=fixture();
  assert.equal((await handleAccount(post(undefined,{origin:'https://example.test'}),env,f.fetch)).status,403);
  assert.deepEqual(f.calls,[]);
});
test('bounded text flow yields one action without echo, save, send or model calls',async()=>{
  const rawScriptTag = /<script/i;
  for (const markup of ['<script>private-marker</script>', '<SCRIPT data-test="mixed">private-marker</SCRIPT>']) {
    assert.match(markup,rawScriptTag);
    const f=fixture();
    const note='Bills and build '+markup;
    const r=await handleAccount(post(new URLSearchParams({note,energy:'low'})),env,f.fetch);
    assert.equal(r.status,200); const html=await r.text();
    assert.match(html,/money, builds/);assert.match(html,/One small move/);assert.match(html,/About 5 minutes/);
    assert.doesNotMatch(html,/private-marker/);
    assert.doesNotMatch(html,rawScriptTag);
    assert.deepEqual(f.calls,['/auth/v1/user']);
  }
});
test('invalid media, duplicates, oversized body and GET resolve fail closed',async()=>{
  const f=fixture();
  assert.equal((await handleAccount(post('{}',{'content-type':'application/json'}),env,f.fetch)).status,415);
  assert.equal((await handleAccount(post('note=one&note=two&energy=low'),env,f.fetch)).status,400);
  assert.equal((await handleAccount(post('note='+('x'.repeat(17000))+'&energy=low'),env,f.fetch)).status,413);
  assert.equal((await handleAccount(get('/account/friend/resolve'),env,f.fetch)).status,405);
});
test('identity outage is not a successful no-op',async()=>{
  const f=fixture({fail:true});
  assert.equal((await handleAccount(post(),env,f.fetch)).status,503);
  assert.deepEqual(f.calls,['/auth/v1/user']);
});
