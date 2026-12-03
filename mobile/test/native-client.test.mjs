import test from 'node:test';
import assert from 'node:assert/strict';
import { createChiefClient } from '../src/chief-client.mjs';
import { handleMobileAccount } from '../../worker/mobile-account.mjs';
const url='https://chief-test.supabase.co', key='sb_publishable_fixture';
const env={CHIEF_ACCOUNTS_ENABLED:'true',CHIEF_MOBILE_READ_ENABLED:'true'};
const token='a.b.c';
function fixture({role='founder',deny=false,foreign=false,invalid=false,logoutFails=false}={}) {
 const calls=[];let now=1000;
 const client=createChiefClient({url,key,now:()=>now,fetchImpl:async (uri,opts)=>{
  calls.push({uri,opts});
  if(uri===url+'/auth/v1/otp') return Response.json({});
  if(uri===url+'/auth/v1/verify') return Response.json({access_token:token,expires_in:900});
  if(uri===url+'/auth/v1/logout?scope=local'){if(logoutFails)throw Error('offline');return new Response(null,{status:204});}
  if(invalid)return Response.json({role,executionAuthorized:true,records:[]});
  return handleMobileAccount(new Request(uri,opts),env,{verify:async t=>deny?null:{id:'own',role},records:async()=>[{owner_id:foreign?'other':'own',record_key:'r1',kind:'objective',title:'Goal',detail:'Plan',classification:'proposed'}]});
 }});return {client,calls,advance:ms=>now+=ms};
}
test('reject arbitrary or insecure provider configuration',()=>{for(const u of ['http://chief-test.supabase.co','https://chief-test.supabase.co.evil.org','https://chief-test.supabase.co/path'])assert.throws(()=>createChiefClient({url:u,key}));assert.throws(()=>createChiefClient({url,key:'sb_secret_fixture'}));});
test('OTP cannot create accounts',async()=>{const f=fixture();await f.client.requestCode('user@example.test');assert.deepEqual(JSON.parse(f.calls[0].opts.body),{email:'user@example.test',create_user:false});});
test('native email code exchanges token and verifies real candidate route before returning records',async()=>{const f=fixture();const result=await f.client.signIn('user@example.test','123456');assert.equal(result.role,'founder');assert.equal(result.records[0].title,'Goal');assert.equal(result.executionAuthorized,false);assert.equal(f.calls[1].uri,'https://chief.foundercontrolroom.org/account/mobile/records');assert.equal(f.calls[1].opts.headers.Authorization,'Bearer '+token);assert.equal(f.calls[1].opts.redirect,'error');});
test('denied identity never leaves a usable client session',async()=>{const f=fixture({deny:true});await assert.rejects(f.client.signIn('user@example.test','123456'));await assert.rejects(f.client.refresh(),/SIGN_IN_REQUIRED/);assert.equal(f.calls.at(-1).uri,url+'/auth/v1/logout?scope=local');});
test('foreign row, closed member, or execution authority response rejects login',async()=>{for(const options of [{foreign:true},{role:'member'},{invalid:true}]){const f=fixture(options);await assert.rejects(f.client.signIn('user@example.test','123456'));await assert.rejects(f.client.refresh(),/SIGN_IN_REQUIRED/);}});
test('expiration clears local session before any additional account request',async()=>{const f=fixture();await f.client.signIn('user@example.test','123456');f.advance(901000);const n=f.calls.length;await assert.rejects(f.client.refresh(),/SIGN_IN_REQUIRED/);assert.equal(f.calls.length,n);});
test('signout clears session even when revocation is unavailable',async()=>{const f=fixture({logoutFails:true});await f.client.signIn('user@example.test','123456');await f.client.signOut();await assert.rejects(f.client.refresh(),/SIGN_IN_REQUIRED/);});
test('invalid OTP never reaches provider',async()=>{const f=fixture();await assert.rejects(f.client.signIn('user@example.test','abc'));assert.equal(f.calls.length,0);});
