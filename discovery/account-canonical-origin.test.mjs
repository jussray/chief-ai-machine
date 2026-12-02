import test from 'node:test';
import assert from 'node:assert/strict';
import {handleAccount,selectedAccountOrigin} from '../worker/account.mjs';
const legacy='https://chief.foundercontrolroom.org';
const standalone='https://chief.jussco.company';
const neverFetch=()=>{throw Error('provider must not be called')};
test('legacy default and explicit standalone remain mutually exclusive',()=>{
 assert.equal(selectedAccountOrigin({}),legacy);
 assert.equal(selectedAccountOrigin({CHIEF_ACCOUNT_ORIGIN:standalone}),standalone);
 assert.equal(selectedAccountOrigin({CHIEF_ACCOUNT_ORIGIN:legacy}),legacy);
 for(const invalid of ['',null,'https://chief.jussco.company/','http://chief.jussco.company','https://www.chief.jussco.company','https://example.org'])assert.equal(selectedAccountOrigin({CHIEF_ACCOUNT_ORIGIN:invalid}),null);
});
test('account activation is still required and only configured host is accepted',async()=>{
 const env={CHIEF_ACCOUNT_ORIGIN:standalone};
 assert.equal((await handleAccount(new Request(standalone+'/login'),env,neverFetch)).status,503);
 assert.equal((await handleAccount(new Request(legacy+'/login'),env,neverFetch)).status,404);
 assert.equal((await handleAccount(new Request(legacy+'/login'),{},neverFetch)).status,503);
 assert.equal((await handleAccount(new Request(standalone+'/login'),{},neverFetch)).status,404);
 assert.equal((await handleAccount(new Request(standalone+'/login'),{CHIEF_ACCOUNT_ORIGIN:'invalid'},neverFetch)).status,404);
});
test('cross-origin POST is rejected and signup stays closed',async()=>{
 const env={CHIEF_ACCOUNT_ORIGIN:standalone,CHIEF_ACCOUNTS_ENABLED:'true',CHIEF_AUTH_URL:'https://example.supabase.co',CHIEF_AUTH_PUBLISHABLE_KEY:'sb_publishable_synthetic'};
 assert.equal((await handleAccount(new Request(standalone+'/account/request-code',{method:'POST',headers:{origin:legacy}}),env,neverFetch)).status,403);
 assert.equal((await handleAccount(new Request(standalone+'/signup'),env,neverFetch)).status,403);
});
