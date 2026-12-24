import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { handleAccount, accountPaths, accountIdentity } from '../worker/account.mjs';
import worker from '../worker/index.js';

const origin='https://chief.foundercontrolroom.org';
const founder='00000000-0000-4000-8000-000000000001';
const member='00000000-0000-4000-8000-000000000002';
const tester='00000000-0000-4000-8000-000000000003';
const projectRef='abcdefghijklmnopqrst';
const email='chief-test@example.test';
const token='synthetic.test.session';
const key='chief-controlled-test-v1';
const syntheticRow={owner_id:tester,record_key:key,kind:'knowledge',title:'Synthetic Chief test record',detail:'Synthetic test data only. Not customer or founder activity.',classification:'user_reported'};
const env={CHIEF_ACCOUNTS_ENABLED:'true',CHIEF_AUTH_URL:'https://'+projectRef+'.supabase.co',CHIEF_AUTH_PUBLISHABLE_KEY:'sb_publishable_fixture',
 CHIEF_FOUNDER_SUBJECT:founder,CHIEF_PUBLIC_SIGNUP_ENABLED:'false',CHIEF_TEST_ACCOUNT_ENABLED:'true',
 CHIEF_TEST_ACCOUNT_PROJECT_REF:projectRef,CHIEF_TEST_ACCOUNT_POLICY_VERIFIED:'true',CHIEF_TEST_ACCOUNT_SUBJECT:tester,CHIEF_TEST_ACCOUNT_EMAIL:email,
 CHIEF_PRIVATE_FRIEND_ENABLED:'true',CHIEF_FOUNDER_CHAT_ENABLED:'true',CHIEF_PROVIDER_RUNTIME_ENABLED:'true',OPENAI_API_KEY:'synthetic-provider-fixture'};
const identity={id:tester,email,email_confirmed_at:'2026-12-01T00:00:00Z',is_anonymous:false,app_metadata:{chief_test_account:true}};
const signedCookie='__Host-chief_session='+token;
const get=(path,signed=true)=>new Request(origin+path,{headers:signed?{cookie:signedCookie}:{}});
const post=(path,body='',signed=true,source=origin)=>new Request(origin+path,{method:'POST',headers:{origin:source,'content-type':'application/x-www-form-urlencoded',...(signed?{cookie:signedCookie}:{})},body});
const confirmation='confirm=write-synthetic-test-record';
function fixture({user=identity,initial=[],mode='normal'}={}){
 const calls=[],rows=initial.map(r=>({...r}));
 const fetcher=async(raw,init={})=>{
  const url=new URL(raw),method=init.method||'GET';
  calls.push({path:url.pathname,method});
  expect(url.origin).toBe(env.CHIEF_AUTH_URL);
  if(url.pathname==='/auth/v1/user'){
   expect(init.headers.Authorization).toBe('Bearer '+token);
   return Response.json(user);
  }
  if(url.pathname==='/auth/v1/verify')return Response.json({access_token:token,expires_in:3600});
  if(url.pathname==='/auth/v1/logout')return new Response(null,{status:204});
  if(url.pathname!=='/rest/v1/chief_business_records')throw Error('UNEXPECTED_FIXTURE_ROUTE');
  expect(init.headers.Authorization).toBe('Bearer '+token);
  expect(init.headers.apikey).toBe(env.CHIEF_AUTH_PUBLISHABLE_KEY);
  expect(init.redirect).toBe('error');
  if(method==='POST'){
   expect(url.searchParams.get('on_conflict')).toBe('owner_id,record_key');
   expect(init.headers.Prefer).toBe('resolution=ignore-duplicates,return=minimal');
   expect(JSON.parse(init.body)).toEqual([syntheticRow]);
   if(mode!=='no-readback'&&!rows.some(r=>r.owner_id===tester&&r.record_key===key))rows.push({...syntheticRow});
   return new Response(null,{status:201});
  }
  expect(method).toBe('GET');
  expect(url.searchParams.get('owner_id')).toBe('eq.'+tester);
  expect(url.searchParams.get('record_key')).toBe('eq.'+key);
  expect(url.searchParams.get('limit')).toBe('2');
  return Response.json(mode==='cross'?[{...syntheticRow,owner_id:founder}]:rows);
 };
 return {fetcher,calls,rows};
}

test('closed signup stays closed; exact provider-enrolled dedicated tester can verify and enter read-only account scope',async()=>{
 const f=fixture();
 expect((await handleAccount(get('/signup',false),env,f.fetcher)).status).toBe(403);
 const verified=await handleAccount(post('/account/verify','email='+encodeURIComponent(email)+'&token=123456',false),env,f.fetcher);
 expect(verified.status).toBe(303);
 expect(verified.headers.get('location')).toBe('/workspace');
 expect(verified.headers.get('set-cookie')).toContain('HttpOnly');
 expect((await accountIdentity(get('/account/me'),env,f.fetcher))?.role).toBe('test');
 const me=await handleAccount(get('/account/me'),env,f.fetcher);
 expect(me.status).toBe(200);
 expect(await me.json()).toEqual({id:tester,role:'test'});
 expect(f.calls.filter(c=>c.path==='/auth/v1/otp')).toHaveLength(0);
});
test('dedicated role requires confirmed UUID, exact email, server-controlled flag, disjoint founder and project proof gate',async()=>{
 const cases=[
  [{...env,CHIEF_TEST_ACCOUNT_ENABLED:'false'},identity],
  [{...env,CHIEF_PUBLIC_SIGNUP_ENABLED:'true',CHIEF_TEST_ACCOUNT_ENABLED:'false'},identity],
  [{...env,CHIEF_TEST_ACCOUNT_PROJECT_REF:'bbbbbbbbbbbbbbbbbbbb'},identity],
  [{...env,CHIEF_TEST_ACCOUNT_POLICY_VERIFIED:'false'},identity],
  [{...env,CHIEF_TEST_ACCOUNT_SUBJECT:founder},identity],
  [{...env,CHIEF_FOUNDER_SUBJECT:tester},identity],
  [{...env,CHIEF_TEST_ACCOUNT_SUBJECT:'00000000-0000-4000-8000-00000000000a',CHIEF_FOUNDER_SUBJECT:'00000000-0000-4000-8000-00000000000A'},{...identity,id:'00000000-0000-4000-8000-00000000000a'}],
  [env,{...identity,id:member}],
  [env,{...identity,email:'another@example.test'}],
  [env,{...identity,email_confirmed_at:null}],
  [env,{...identity,email_confirmed_at:'invalid'}],
  [{...env,CHIEF_PUBLIC_SIGNUP_ENABLED:'true'},{...identity,id:member,app_metadata:{chief_test_account:'true'}}],
  [env,{...identity,is_anonymous:true}],
  [env,{...identity,app_metadata:{},user_metadata:{chief_test_account:true}}]
 ];
 for(const [e,u] of cases){
  const f=fixture({user:u});
  expect((await handleAccount(get('/account/me'),e,f.fetcher)).status).not.toBe(200);
  expect(f.calls.every(c=>c.path==='/auth/v1/user')).toBe(true);
 }
 const f=fixture();
 const mismatch=await handleAccount(post('/account/verify','email=another%40example.test&token=123456',false),env,f.fetcher);
 expect(mismatch.status).toBe(403);
 expect(mismatch.headers.get('set-cookie')).toBeNull();
});
test('test account workspace creates and reads one fixed synthetic row, with idempotent repeat and no customer fields',async()=>{
 const f=fixture();
 expect(accountPaths.has('/account/test-record')).toBe(true);
 let page=await handleAccount(get('/workspace'),env,f.fetcher);
 expect(page.status).toBe(200);
 let html=await page.text();
 expect(html).toContain('Dedicated test workspace');
 expect(html).toContain('not yet verified');
 expect(html).not.toContain('/account/record');
 expect(html).not.toContain('/account/council');
 expect(html).not.toContain('/account/friend');
 expect(html).not.toContain('/account/chat');
 for(let i=0;i<2;i++){
  const made=await handleAccount(post('/account/test-record',confirmation),env,f.fetcher);
  expect(made.status).toBe(303);
  expect(made.headers.get('location')).toBe('/workspace');
 }
 expect(f.rows).toEqual([syntheticRow]);
 expect(f.calls.filter(c=>c.method==='POST'&&c.path==='/rest/v1/chief_business_records')).toHaveLength(1);
 page=await handleAccount(get('/workspace'),env,f.fetcher);
 expect(await page.text()).toContain('Synthetic test record readback verified');
 expect(f.calls.every(c=>['/auth/v1/user','/rest/v1/chief_business_records'].includes(c.path))).toBe(true);
});
test('test session cannot use private chat, friend, member or founder routes or send additional OTP',async()=>{
 const f=fixture();
 const blocked=[get('/account/friend'),post('/account/friend/resolve','message=fixture'),
  get('/account/chat'),post('/account/chat/ask','prompt=fixture&provider_opt_in=yes'),
  post('/account/start'),post('/account/record','kind=knowledge&title=fixture&detail=fixture'),
  post('/account/council','decision=fixture'),post('/account/request-code','mode=login&email=another%40example.test'),
  post('/account/verify','email=another%40example.test&token=123456'),post('/account/chatgpt/start'),
  get('/account/chatgpt/callback?code=fixture'),get('/login'),get('/signup')];
 for(const request of blocked)expect((await handleAccount(request,env,f.fetcher)).status).toBe(403);
 expect((await handleAccount(get('/workspace?owner_id='+founder),env,f.fetcher)).status).toBe(400);
 expect(f.calls.every(c=>c.path==='/auth/v1/user')).toBe(true);
});
test('synthetic write rejects cross-origin, extra fields, arbitrary content and non-test identities',async()=>{
 const f=fixture();
 for(const invalid of [post('/account/test-record',''),post('/account/test-record',confirmation+'&title=customer'),
  post('/account/test-record',confirmation+'&'+confirmation),post('/account/test-record',confirmation,true,'https://other.test')]){
  expect((await handleAccount(invalid,env,f.fetcher)).status).toBeGreaterThanOrEqual(400);
 }
 expect(f.calls.every(c=>c.path==='/auth/v1/user')).toBe(true);
 for(const u of [{...identity,id:founder,app_metadata:{}},{...identity,id:member,app_metadata:{}}]){
  const other=fixture({user:u});
  expect((await handleAccount(post('/account/test-record',confirmation),{...env,CHIEF_PUBLIC_SIGNUP_ENABLED:'true'},other.fetcher)).status).toBe(403);
  expect(other.calls.every(c=>c.path==='/auth/v1/user')).toBe(true);
 }
});
test('provider mismatch, cross-owner row and acceptance without exact readback never report success',async()=>{
 for(const config of [{initial:[{...syntheticRow,detail:'unexpected'}]},{mode:'cross'},{mode:'no-readback'}]){
  const f=fixture(config);
  const res=await handleAccount(post('/account/test-record',confirmation),env,f.fetcher);
  expect(res.status).toBe(503);
  expect((await res.text())).not.toContain('readback verified');
  if(config.mode!=='no-readback')expect(f.calls.filter(c=>c.path==='/rest/v1/chief_business_records'&&c.method==='POST')).toHaveLength(0);
 }
});
test('candidate SQL retains authenticated owner boundaries and scopes provider-marked test identities to synthetic row',()=>{
 const sql=readFileSync(new URL('../supabase/chief-first-client-schema.sql',import.meta.url),'utf8');
 expect(sql).toMatch(/force row level security/i);
 expect(sql.match(/owner_id=\(select auth\.uid\(\)\)/g)).toHaveLength(2);
 expect(sql.match(/chief_test_account/g)).toHaveLength(2);
 expect(sql.match(/'false'::jsonb\)='false'::jsonb/g)).toHaveLength(2);
 for(const fixed of [key,syntheticRow.title,syntheticRow.detail])expect(sql.split(fixed).length-1).toBe(2);
 expect(sql).not.toMatch(/grant\s+(?:update|delete|all)\s/i);
});

test('dedicated test session cookie is not authority for the independent paid provider membrane',async()=>{
 let providerCalls=0;const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>{providerCalls++;throw Error('UNEXPECTED_FIXTURE_PROVIDER_CALL')};
 try{
  const request=new Request(origin+'/api/chief/provider',{method:'POST',headers:{cookie:signedCookie,origin,'content-type':'application/json'},body:JSON.stringify({provider:'openai',prompt:'fixture'})});
  const response=await worker.fetch(request,{...env,CHIEF_AI_OPERATOR_KEY:'synthetic-independent-operator-key'});
  expect(response.status).toBe(401);
  expect(providerCalls).toBe(0);
 }finally{globalThis.fetch=originalFetch;}
});
