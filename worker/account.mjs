/* global URL, Response, fetch, URLSearchParams, crypto, btoa, Headers, TextEncoder */
import { founderChatAvailable, founderChatCss, founderChatPage } from './account-chat.mjs';
import { privateFriendPage } from './account-friend.mjs';
import { workspaceAction } from './workspace.mjs';
import { controlledTestWorkspace } from './account-test-workspace.mjs';
import { accountScene, accountPresence, accountSceneCss, accountPageCss } from './account-visual.mjs';
const ORIGIN='https://chief.foundercontrolroom.org';
const COOKIE='__Host-chief_session';
const OAUTH_COOKIE='__Host-chief_oauth';
const CHATGPT_PROVIDER='custom:chatgpt';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN=/^[\w-]+\.[\w-]+\.[\w-]+$/;
export const accountPaths=new Set(['/login','/signup','/workspace','/account/request-code','/account/verify','/account/logout','/account/me','/account/start','/account/record','/account/council','/account/chatgpt/start','/account/chatgpt/callback','/account/test-record']);
const friendPaths=new Set(['/account/friend','/account/friend/resolve']);
for(const path of friendPaths)accountPaths.add(path);
const chatPaths=new Set(['/account/chat','/account/chat/ask']);
for(const path of chatPaths)accountPaths.add(path);
const accountHome=(role,env)=>role==='founder'&&founderChatAvailable(env)?'/account/chat':'/workspace';
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function page(title,body,status=200,workspaceView=false,chatView=false){
 return new Response('<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>'+escape(title)+' | CHIEF</title><style>'+accountSceneCss+accountPageCss+(chatView?founderChatCss:'')+'</style></head><body class="chief-brand-workspace chief-account-page">'+accountScene+'<header class="chief-account-bar"><a href="/" aria-label="Chief home">' +(chatView?'CHIEF':'CHIEF · Founder Intelligence OS')+'</a><label class="chief-scene-control"><input type="checkbox" id="chief-scene-pause"> Pause scenery motion</label></header><main><h1>'+escape(title)+'</h1>'+(workspaceView&&!chatView?accountPresence:'')+body+'</main></body></html>',{status,headers:{...headers,...(chatView?{'Referrer-Policy':'same-origin'}:{}),'Content-Type':'text/html; charset=utf-8'}});
}
function redirect(to,cookie){const h=new Headers({...headers,Location:to});for(const value of Array.isArray(cookie)?cookie:cookie?[cookie]:[])h.append('Set-Cookie',value);return new Response(null,{status:303,headers:h});}
function sessionCookie(value,maxAge){return COOKIE+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+maxAge;}
function config(env){
 const u=String(env?.CHIEF_AUTH_URL||'');const key=String(env?.CHIEF_AUTH_PUBLISHABLE_KEY||'');
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(u)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return null;
 return {url:u,key};
}
function readToken(request){const list=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+'='));const t=list.length===1?list[0].slice(COOKIE.length+1):'';return t.length<4096&&TOKEN.test(t)?t:null;}
async function call(c,path,fetchImpl,data,token){
 /** @type {Record<string,string>} */
 const h={apikey:c.key,Accept:'application/json'};
 if(token)h.Authorization='Bearer '+token;
 if(data!==undefined)h['Content-Type']='application/json';
 return fetchImpl(c.url+path,{method:data===undefined?'GET':'POST',headers:h,...(data===undefined?{}:{body:JSON.stringify(data)}),redirect:'error'});
}
async function verifiedAccount(c,token,fetchImpl){
 if(!token)return null;
 const r=await call(c,'/auth/v1/user',fetchImpl,undefined,token);
 if(r.status===401||r.status===403)return null;
 if(!r.ok)throw Error('IDENTITY_PROVIDER_UNAVAILABLE');
 const u=await r.json();
 if(!UUID.test(u?.id||'')||!u.email_confirmed_at||u.is_anonymous!==false)return null;
 return u;
}
// Supabase app_metadata is provider-admin managed; user_metadata is never authority.
// An enrolled or provider-marked test subject cannot fall through to member/founder.
const testMarkerPresent=u=>u?.app_metadata&&Object.hasOwn(u.app_metadata,'chief_test_account');
const testMarked=u=>testMarkerPresent(u)&&u.app_metadata.chief_test_account===true;
const sameSubject=(a,b)=>UUID.test(a||'')&&UUID.test(b||'')&&a.toLowerCase()===b.toLowerCase();
const testCandidate=(u,env)=>(testMarkerPresent(u)&&u.app_metadata.chief_test_account!==false)||sameSubject(u.id,env.CHIEF_TEST_ACCOUNT_SUBJECT);
function testEnrollment(c,env){
 const subject=String(env.CHIEF_TEST_ACCOUNT_SUBJECT||''),email=String(env.CHIEF_TEST_ACCOUNT_EMAIL||'');
 const project=String(env.CHIEF_TEST_ACCOUNT_PROJECT_REF||'');
 if(env.CHIEF_TEST_ACCOUNT_ENABLED!=='true'||env.CHIEF_TEST_ACCOUNT_POLICY_VERIFIED!=='true'||
    !UUID.test(subject)||subject!==subject.toLowerCase()||!UUID.test(env.CHIEF_FOUNDER_SUBJECT||'')||sameSubject(subject,env.CHIEF_FOUNDER_SUBJECT)||
    !validEmail(email)||email!==email.toLowerCase().trim()||
    !/^[a-z0-9]{20}$/.test(project)||c.url!=='https://'+project+'.supabase.co')return null;
 return {subject,email};
}
async function verifyIdentity(c,token,env,fetchImpl){
 const u=await verifiedAccount(c,token,fetchImpl);
 if(!u)return null;
 if(testCandidate(u,env)){
  const enrolled=testEnrollment(c,env);
  if(!enrolled||!testMarked(u)||u.id!==enrolled.subject||typeof u.email!=='string'||u.email.toLowerCase().trim()!==enrolled.email||typeof u.email_confirmed_at!=='string'||!Number.isFinite(Date.parse(u.email_confirmed_at)))return null;
  return {id:u.id,role:'test'};
 }
 return {id:u.id,role:UUID.test(env.CHIEF_FOUNDER_SUBJECT||'')&&u.id===env.CHIEF_FOUNDER_SUBJECT?'founder':'member'};
}
export async function accountIdentity(request,env,fetchImpl=fetch){const c=config(env);return c?verifyIdentity(c,readToken(request),env,fetchImpl):null;}
function form(mode,social=false){return page(mode==='signup'?'Create your account':'Sign in','<p>Use your email to receive a one-time verification code.</p><form method="post" action="/account/request-code"><input type="hidden" name="mode" value="'+mode+'"><label>Email<input type="email" name="email" maxlength="254" autocomplete="email" required></label><button>Send code</button></form>'+(social?'<form method="post" action="/account/chatgpt/start"><button data-oai-siwc-button>Continue with ChatGPT</button></form>':'')+'<p><a href="'+(mode==='signup'?'/login':'/signup')+'">'+(mode==='signup'?'Already have an account? Sign in':'New to CHIEF? Create an account')+'</a></p>');}
function codeForm(email){return page('Verification code','<p>If the address is eligible, a code will arrive by email. Enter the code to continue.</p><form method="post" action="/account/verify"><label>Email<input name="email" type="email" autocomplete="email" value="'+escape(email)+'" required></label><label>Code<input name="token" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,8}" maxlength="8" required></label><button>Verify and sign in</button></form><a href="/login">Start again</a>');}
// The approved broker must bind the actual OpenAI issuer/client/subject; never
// activate this pilot based on an email match or a caller-supplied role.
async function chatgptReady(c,env,fetchImpl){
 if(env.CHIEF_CHATGPT_AUTH_ENABLED!=='true'||env.CHIEF_PUBLIC_SIGNUP_ENABLED==='true'||
    !UUID.test(env.CHIEF_FOUNDER_SUBJECT||'')||!UUID.test(env.CHIEF_CHATGPT_FOUNDER_IDENTITY_ID||''))return false;
 try{const r=await call(c,'/auth/v1/settings',fetchImpl);return r.ok&&(await r.json())?.external?.[CHATGPT_PROVIDER]===true;}catch{return false;}
}
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const pendingCookie=(value,age)=>OAUTH_COOKIE+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
function pendingVerifier(request){
 const found=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(OAUTH_COOKIE+'='));
 const value=found.length===1?found[0].slice(OAUTH_COOKIE.length+1):'';
 return /^[A-Za-z0-9_-]{43}$/.test(value)?value:null;
}
async function chatgptStart(c,env,fetchImpl){
 if(!await chatgptReady(c,env,fetchImpl))return page('ChatGPT sign-in unavailable','<a href="/login">Return to sign in</a>',503);
 const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));
 const challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 const target=new URL(c.url+'/auth/v1/authorize');
 target.searchParams.set('provider',CHATGPT_PROVIDER);
 target.searchParams.set('redirect_to',ORIGIN+'/account/chatgpt/callback');
 target.searchParams.set('code_challenge',challenge);target.searchParams.set('code_challenge_method','s256');
 return redirect(target.href,pendingCookie(verifier,600));
}
async function chatgptCallback(request,url,c,env,fetchImpl){
 const clear=pendingCookie('',0);
 const deny=()=>redirect('/login',clear);
 const verifier=pendingVerifier(request),code=url.searchParams.get('code');
 if(!verifier||!code||code.length>1024||url.searchParams.getAll('code').length!==1||
    url.searchParams.has('error')||!await chatgptReady(c,env,fetchImpl))return deny();
 try{
  const r=await call(c,'/auth/v1/token?grant_type=pkce',fetchImpl,{auth_code:code,code_verifier:verifier});
  if(!r.ok)return deny();
  const s=await r.json();
  if(typeof s.access_token!=='string'||s.access_token.length>=4096||!TOKEN.test(s.access_token)||
     !Number.isFinite(s.expires_in)||s.expires_in<1)return deny();
  const u=await verifiedAccount(c,s.access_token,fetchImpl);
  if(!u||testCandidate(u,env)||u.id!==env.CHIEF_FOUNDER_SUBJECT||!Array.isArray(u.identities)||
     !u.identities.some(i=>i?.provider===CHATGPT_PROVIDER&&i.user_id===u.id&&i.identity_id===env.CHIEF_CHATGPT_FOUNDER_IDENTITY_ID))return deny();
  return redirect(accountHome('founder',env),[clear,sessionCookie(s.access_token,Math.min(900,Math.floor(s.expires_in)))]);
 }catch{return deny();}
}
const validEmail=email=>typeof email==='string'&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export async function handleAccount(request,env,fetchImpl=fetch){
 const url=new URL(request.url);
 if(url.origin!==ORIGIN||!accountPaths.has(url.pathname))return page('Not found','',404);
 // Explicit activation is required after identity, delivery and tenant isolation proof.
 if(env?.CHIEF_ACCOUNTS_ENABLED!=='true')return page('Account service unavailable','<p>CHIEF account service is not activated.</p>',503);
 const c=config(env);
 if(!c)return page('Account service unavailable','<p>CHIEF account service has not been configured.</p>',503);
 const p=url.pathname;const isFriend=friendPaths.has(p);const isChat=chatPaths.has(p);
 if(isChat&&!founderChatAvailable(env))return page('Not found','',404);
 if(isFriend&&env.CHIEF_PRIVATE_FRIEND_ENABLED!=='true')return page('Not found','',404);
 const isPost=p.startsWith('/account/')&&!['/account/me','/account/friend','/account/chat','/account/chatgpt/callback'].includes(p);
 if(request.method!==(isPost?'POST':'GET'))return page('Method not allowed','',405);
 if(isPost&&request.headers.get('origin')!==ORIGIN)return page('Request rejected','',403);
 try{
  // Existing signed-in test sessions cannot enter pre-auth flows that may send
  // another OTP or start an identity-linking challenge. Anonymous login is unchanged.
  const preAdmissionPaths=['/login','/signup','/account/request-code','/account/verify','/account/chatgpt/start','/account/chatgpt/callback'];
  if(preAdmissionPaths.includes(p)){
   const token=readToken(request);
   if(token){const current=await verifiedAccount(c,token,fetchImpl);
    if(current&&testCandidate(current,env))return page('Dedicated test session restricted','<a href="/workspace">Return to test workspace</a>',403);
   }
  }
  if(p==='/signup'&&env.CHIEF_PUBLIC_SIGNUP_ENABLED!=='true')return page('Registration not open','<a href="/login">Sign in</a>',403);
  if(p==='/login'||p==='/signup')return form(p.slice(1),p==='/login'&&await chatgptReady(c,env,fetchImpl));
  if(p==='/account/chatgpt/start')return await chatgptStart(c,env,fetchImpl);
  if(p==='/account/chatgpt/callback')return await chatgptCallback(request,url,c,env,fetchImpl);
  if(p==='/account/request-code'||p==='/account/verify'){
   if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return page('Invalid request','',415);
   const text=await request.text();if(text.length>2048)return page('Invalid request','',413);
   const f=new URLSearchParams(text);const email=f.get('email')?.trim().toLowerCase();if(!validEmail(email))return page('Invalid email','<a href="/login">Try again</a>',400);
   if(p.endsWith('request-code')){
    const mode=f.get('mode');if(mode!=='login'&&mode!=='signup')return page('Invalid request','',400);
    // Enrollment remains founder-only/closed until the separate signup release is approved.
    if(mode==='signup'&&env.CHIEF_PUBLIC_SIGNUP_ENABLED!=='true')return page('Registration not open','<a href="/login">Sign in</a>',403);
    const r=await call(c,'/auth/v1/otp',fetchImpl,{email,create_user:mode==='signup'});
    if(r.status===429)return page('Please try again later','<a href="/login">Return to sign in</a>',429);
    if(r.status>=500||r.status===401||r.status===403)return page('Account service unavailable','',503);
    return codeForm(email);
   }
   const otp=f.get('token');if(!/^\d{6,8}$/.test(otp||''))return page('Invalid code','<a href="/login">Start again</a>',400);
   const r=await call(c,'/auth/v1/verify',fetchImpl,{email,token:otp,type:'email'});
   if(!r.ok)return page(r.status>=500?'Account service unavailable':'Code rejected','<a href="/login">Start again</a>',r.status>=500?503:400);
   const s=await r.json();
   if(typeof s.access_token!=='string'||s.access_token.length>=4096||!TOKEN.test(s.access_token)||!Number.isFinite(s.expires_in)||s.expires_in<1)return page('Account service unavailable','',503);
   const identity=await verifyIdentity(c,s.access_token,env,fetchImpl);
   if(!identity||(identity.role==='test'&&email!==testEnrollment(c,env)?.email)||
      (identity.role!=='founder'&&identity.role!=='test'&&env.CHIEF_PUBLIC_SIGNUP_ENABLED!=='true'))return page('Account not admitted','',403);
   return redirect(accountHome(identity.role,env),sessionCookie(s.access_token,Math.min(900,Math.floor(s.expires_in))));
  }
  if(p==='/account/logout'){
   const token=readToken(request);
   if(token){try{await call(c,'/auth/v1/logout?scope=local',fetchImpl,{},token);}catch{/* Local cookie expires even if provider revocation fails. */}}
   return redirect('/login',sessionCookie('',0));
  }
  const identity=await accountIdentity(request,env,fetchImpl);
  if(!identity)return p==='/account/me'?Response.json({error:'authentication_required'},{status:401,headers}):redirect('/login');
  if(identity.role==='test'){
   if(url.search)return page('Test account request rejected','',400);
   if(p==='/account/me')return Response.json({id:identity.id,role:identity.role},{headers});
   if(p!=='/workspace'&&p!=='/account/test-record')return page('Dedicated test account restricted','',403);
   const result=await controlledTestWorkspace(p,request,c,readToken(request),identity,fetchImpl);
   if(result.redirect)return redirect(result.redirect);
   return page(result.title,result.body||'',result.status||200);
  }
  if(p==='/account/test-record')return page('Dedicated test account required','',403);
  if(identity.role!=='founder'&&env.CHIEF_PUBLIC_SIGNUP_ENABLED!=='true')return page('Account not admitted','',403);
  if(p==='/account/me')return Response.json({id:identity.id,role:identity.role},{headers});
  if(isChat){
   if(identity.role!=='founder')return page('Founder access required','',403);
   const chat=await founderChatPage(p,request,env,fetchImpl);
   return page(chat.title,chat.body,chat.status||200,true,true);
  }
  if(isFriend){
   const friend=await privateFriendPage(request);
   return page(friend.title,friend.body||'',friend.status||200);
  }
  const result=await workspaceAction(p,request,c,readToken(request),identity,fetchImpl);
  if(p==='/workspace'&&identity.role==='founder'&&founderChatAvailable(env)&&!result.status&&!result.redirect)
   result.body='<p><a href="/account/chat">Chat with Chief</a></p>'+result.body;
  if(p==='/workspace'&&env.CHIEF_PRIVATE_FRIEND_ENABLED==='true'&&!result.status&&!result.redirect)
   result.body='<p><a href="/account/friend">Tell Tales · private Friend Mode</a></p>'+result.body;
  if(result.redirect)return redirect(result.redirect);
  return page(result.title,result.body||'',result.status||200,(!result.status||result.status===200)&&(p==='/workspace'||p==='/account/council'));
 }catch{return page('Account service unavailable','<a href="/login">Return to sign in</a>',503);}
}
