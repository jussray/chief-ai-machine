import {test,expect} from 'vitest';
import {handleAccount} from '../worker/account.mjs';
const origin='https://chief.foundercontrolroom.org';
const founder='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const member='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const identityId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const env={CHIEF_ACCOUNTS_ENABLED:'true',CHIEF_AUTH_URL:'https://fixture.supabase.co',CHIEF_AUTH_PUBLISHABLE_KEY:'sb_publishable_fixture',CHIEF_FOUNDER_SUBJECT:founder,CHIEF_CHATGPT_AUTH_ENABLED:'true',CHIEF_CHATGPT_FOUNDER_IDENTITY_ID:identityId};
const user={id:founder,email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false,identities:[{identity_id:identityId,user_id:founder,provider:'custom:chatgpt'}]};
function fixture(account=user){
 const state={ready:true,exchanges:0,calls:[],verifier:null};
 const fetcher=async (raw,init)=>{
  const path=new URL(raw).pathname;state.calls.push(path);
  if(path==='/auth/v1/settings')return Response.json({external:{'custom:chatgpt':state.ready}});
  if(path==='/auth/v1/token'){
   state.exchanges++;const body=JSON.parse(init.body);state.verifier=body.code_verifier;
   return Response.json({access_token:'aaa.bbb.ccc',expires_in:3600});
  }
  if(path==='/auth/v1/user')return Response.json(account);
  throw Error('UNEXPECTED_PROVIDER_CALL');
 };
 return {state,fetcher};
}
const get=(path,cookie)=>new Request(origin+path,{headers:cookie?{cookie}:{}});
const start=(source=origin)=>new Request(origin+'/account/chatgpt/start',{method:'POST',headers:{origin:source}});
test('ChatGPT remains unavailable unless the founder-pilot configuration and broker readiness agree',async()=>{
 const f=fixture();const off={...env,CHIEF_CHATGPT_AUTH_ENABLED:'false'};
 expect(await (await handleAccount(get('/login'),off,f.fetcher)).text()).not.toContain('Continue with ChatGPT');
 expect(f.state.calls).toEqual([]);
 expect((await handleAccount(start(),off,f.fetcher)).status).toBe(503);
 f.state.ready=false;
 expect(await (await handleAccount(get('/login'),env,f.fetcher)).text()).not.toContain('Continue with ChatGPT');
 expect((await handleAccount(start(),env,f.fetcher)).status).toBe(503);
 expect((await handleAccount(start('https://other.example'),env,f.fetcher)).status).toBe(403);
});
test('browser-bound PKCE exchanges a code only for the prebound verified founder',async()=>{
 const f=fixture();
 expect(await (await handleAccount(get('/login'),env,f.fetcher)).text()).toContain('Continue with ChatGPT');
 const response=await handleAccount(start(),env,f.fetcher);
 expect(response.status).toBe(303);
 const target=new URL(response.headers.get('location'));
 expect(target.origin).toBe(env.CHIEF_AUTH_URL);
 expect(target.searchParams.get('provider')).toBe('custom:chatgpt');
 expect(target.searchParams.get('redirect_to')).toBe(origin+'/account/chatgpt/callback');
 expect(target.searchParams.get('code_challenge_method')).toBe('s256');
 const set=response.headers.get('set-cookie');
 expect(set).toContain('Secure; HttpOnly; SameSite=Lax');
 const cookie=set.split(';')[0];
 const missing=await handleAccount(get('/account/chatgpt/callback?code=fixture-code'),env,f.fetcher);
 expect(missing.headers.get('location')).toBe('/login');
 expect(f.state.exchanges).toBe(0);
 const result=await handleAccount(get('/account/chatgpt/callback?code=fixture-code',cookie),env,f.fetcher);
 expect(result.status).toBe(303);expect(result.headers.get('location')).toBe('/workspace');
 const cookies=result.headers.get('set-cookie');
 expect(cookies).toContain('__Host-chief_session=aaa.bbb.ccc');
 expect(cookies).toContain('__Host-chief_oauth=;');
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(f.state.verifier));
 expect(target.searchParams.get('code_challenge')).toBe(Buffer.from(hash).toString('base64url'));
});
test('disabled provider, mismatched owner, or unbound provider identity cannot create a Chief session',async()=>{
 for(const account of [user,{...user,id:member},{...user,identities:[]},{...user,identities:[{...user.identities[0],identity_id:member}]}]){
  const f=fixture(account);
  const response=await handleAccount(start(),env,f.fetcher);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  if(account===user)f.state.ready=false;
  const denied=await handleAccount(get('/account/chatgpt/callback?code=fixture-code',cookie),env,f.fetcher);
  expect(denied.headers.get('location')).toBe('/login');
  expect(denied.headers.get('set-cookie')).not.toContain('__Host-chief_session=aaa.bbb.ccc');
  if(account===user)expect(f.state.exchanges).toBe(0);
 }
});
test('email sign-in and private Friend Mode remain independent of the disabled ChatGPT pilot',async()=>{
 const f=fixture();
 const off={...env,CHIEF_CHATGPT_AUTH_ENABLED:'false',CHIEF_PRIVATE_FRIEND_ENABLED:'true'};
 const login=await handleAccount(get('/login'),off,f.fetcher);
 expect(login.status).toBe(200);
 const html=await login.text();
 expect(html).toContain('action="/account/request-code"');
 expect(html).not.toContain('Continue with ChatGPT');
 expect(f.state.calls).toEqual([]);
 const friend=await handleAccount(get('/account/friend','__Host-chief_session=aaa.bbb.ccc'),off,f.fetcher);
 expect(friend.status).toBe(200);
 expect(await friend.text()).toContain('action="/account/friend/resolve"');
 expect(f.state.calls).toEqual(['/auth/v1/user']);
 expect((await handleAccount(start(),off,f.fetcher)).status).toBe(503);
 expect((await handleAccount(get('/account/friend','__Host-chief_session=aaa.bbb.ccc'),
   {...env,CHIEF_PRIVATE_FRIEND_ENABLED:'false'},f.fetcher)).status).toBe(404);
 expect(f.state.calls).toEqual(['/auth/v1/user']);
});
