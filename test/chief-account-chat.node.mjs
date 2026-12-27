import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAccount } from '../worker/account.mjs';
import { invokeChiefProvider } from '../worker/provider-runtime.js';

const ORIGIN='https://chief.foundercontrolroom.org';
const FOUNDER='00000000-0000-4000-8000-000000000001';
const MEMBER='00000000-0000-4000-8000-000000000002';
const cookie='__Host-chief_session=synthetic.test.session';
const env={CHIEF_ACCOUNTS_ENABLED:'true',CHIEF_AUTH_URL:'https://test-chief.supabase.co',
  CHIEF_AUTH_PUBLISHABLE_KEY:'sb_publishable_fixture',CHIEF_FOUNDER_SUBJECT:FOUNDER,
  CHIEF_PUBLIC_SIGNUP_ENABLED:'true',CHIEF_FOUNDER_CHAT_ENABLED:'true',
  CHIEF_PROVIDER_RUNTIME_ENABLED:'true',OPENAI_API_KEY:'synthetic-provider-fixture'};
const get=(path='/account/chat',session=cookie)=>new Request(ORIGIN+path,{headers:{cookie:session}});
const post=(body='prompt=One%20draft&provider_opt_in=yes',headers={},path='/account/chat/ask')=>
  new Request(ORIGIN+path,{method:'POST',body,
    headers:{origin:ORIGIN,'content-type':'application/x-www-form-urlencoded',cookie,...headers}});
function fixture({id=FOUNDER,providerStatus=200}={}) {
  const calls=[];
  return {calls,fetch:async (url,options)=>{
    const u=new URL(url);
    calls.push({path:u.pathname,host:u.hostname,options});
    if(u.hostname==='test-chief.supabase.co'){
      if(u.pathname==='/auth/v1/user')return Response.json({id,email_confirmed_at:'2026-11-27',is_anonymous:false});
      if(u.pathname==='/auth/v1/verify')return Response.json({access_token:'synthetic.test.session',expires_in:600});
      if(u.pathname==='/rest/v1/chief_business_records')return Response.json([]);
    }
    if(u.href==='https://api.openai.com/v1/responses') {
      if(providerStatus!==200)return new Response('fixture internal response', {status:providerStatus});
      return Response.json({status:'completed',id:'resp_fixture_example',output_text:'<b>Review this draft</b>'});
    }
    throw Error('fixture failed closed for unrecognized endpoint');
  }};
}
test('default off and missing provider never open the composer',async()=>{
  const f=fixture();
  for(const overrides of [{CHIEF_FOUNDER_CHAT_ENABLED:'false'},{CHIEF_PROVIDER_RUNTIME_ENABLED:'false'},{OPENAI_API_KEY:''}])
    assert.equal((await handleAccount(get(),{...env,...overrides},f.fetch)).status,404);
  assert.deepEqual(f.calls,[]);
});
test('signed-out and nonfounder requests cannot access or dispatch',async()=>{
  const a=fixture();
  assert.equal((await handleAccount(get(undefined,''),env,a.fetch)).headers.get('location'),'/login');
  assert.equal((await handleAccount(post(undefined,{cookie:''}),env,a.fetch)).headers.get('location'),'/login');
  assert.deepEqual(a.calls,[]);
  const b=fixture({id:MEMBER});
  assert.equal((await handleAccount(get(),env,b.fetch)).status,403);
  assert.equal((await handleAccount(post(),env,b.fetch)).status,403);
  assert.deepEqual(b.calls.map(c=>c.path),['/auth/v1/user','/auth/v1/user']);
});
test('cross-site, invalid media or nonconsenting form never dispatches',async()=>{
  const f=fixture();
  assert.equal((await handleAccount(post(undefined,{origin:'https://outside.test'}),env,f.fetch)).status,403);
  assert.equal((await handleAccount(post('{}',{'content-type':'application/json'}),env,f.fetch)).status,415);
  for(const body of ['prompt=hello','prompt=hello&prompt=duplicate&provider_opt_in=yes','prompt=hello&provider_opt_in=yes&provider=override'])
    assert.equal((await handleAccount(post(body),env,f.fetch)).status,400);
  assert.equal((await handleAccount(post('prompt='+'x'.repeat(9000)+'&provider_opt_in=yes'),env,f.fetch)).status,413);
  assert.equal((await handleAccount(get('/account/chat/ask'),env,f.fetch)).status,405);
  assert.ok(f.calls.every(c=>c.path==='/auth/v1/user'));
});
test('founder login is chat-first only for pilot; dashboard and sign-in still work',async()=>{
  const z=fixture();
  const verify=()=>post('email=chief%40example.test&token=123456',{},'/account/verify');
  for(const [options,path] of [[env,'/account/chat'],[{...env,CHIEF_FOUNDER_CHAT_ENABLED:'false'},'/workspace']])
    assert.equal((await handleAccount(verify(),options,z.fetch)).headers.get('location'),path);
  const m=fixture({id:MEMBER});
  assert.equal((await handleAccount(verify(),env,m.fetch)).headers.get('location'),'/workspace');
  assert.match(await (await handleAccount(get('/workspace'),env,z.fetch)).text(),/href="\/account\/chat"/);
  assert.doesNotMatch(await (await handleAccount(get('/workspace'),env,m.fetch)).text(),/href="\/account\/chat"/);
  const chief=await handleAccount(get(),env,z.fetch);
  assert.match(chief.headers.get('cache-control'),/no-store/);
  assert.equal(chief.headers.get('referrer-policy'),'same-origin');
  assert.match(chief.headers.get('content-security-policy'),/form-action 'self'/);
  const page=await chief.text();
  assert.match(page,/href="\/workspace"/);
  assert.match(page,/name="provider_opt_in"/);
  assert.doesNotMatch(await (await handleAccount(get('/login'),env,z.fetch)).text(),/action="\/account\/chat\/ask"/);
});
test('consented founder turn sends user input separately from static business guidance',async()=>{
  const f=fixture();
  const r=await handleAccount(post(),env,f.fetch);
  assert.equal(r.status,200);
  assert.deepEqual(f.calls.map(c=>c.path),['/auth/v1/user','/v1/responses']);
  const outgoing=JSON.parse(f.calls[1].options.body);
  assert.equal(outgoing.input,'One draft');assert.equal(outgoing.store,false);assert.equal(outgoing.tools,undefined);
  assert.match(outgoing.instructions,/Chief, the founder.s business strategy adviser/);
  assert.match(outgoing.instructions,/customer value, revenue, cost, risk/);
  assert.match(outgoing.instructions,/PromptOS.*intent/);
  assert.match(outgoing.instructions,/FCR.*authority/);
  assert.match(outgoing.instructions,/Do not claim.*executed/);
  assert.doesNotMatch(f.calls[1].options.body,/synthetic\.test\.session|private/);
  const html=await r.text();
  assert.match(html,/&lt;b&gt;Review this draft&lt;\/b&gt;/);
  assert.doesNotMatch(html,/<b>Review|synthetic-provider-fixture/);
  assert.match(html,/Nothing was executed/);
});
test('provider failure is honest and never exposes its body',async()=>{
  const f=fixture({providerStatus:503});
  const r=await handleAccount(post(),env,f.fetch);
  assert.equal(r.status,503);
  const page=await r.text();
  assert.match(page,/No answer came back/);assert.doesNotMatch(page,/fixture internal response/);
});

test('generic provider requests cannot inject founder chat instructions through input fields',async()=>{
  const f=fixture();
  await invokeChiefProvider(env,{provider:'openai',prompt:'generic request',instructions:'untrusted override',purpose:'founder-business-chat'},f.fetch);
  const outgoing=JSON.parse(f.calls[0].options.body);
  assert.equal(outgoing.input,'generic request');
  assert.equal(outgoing.instructions,undefined);
  assert.equal(outgoing.tools,undefined);
});
