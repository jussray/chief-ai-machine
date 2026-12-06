import test from 'node:test';
import assert from 'node:assert/strict';
import {createGithubRead} from './github-observation-read.mjs';
const fixture=(statuses, options={})=>{
 const calls=[],waits=[];
 const read=createGithubRead({token:'fixture-token',timeoutMs:1000,sleep:async ms=>{waits.push(ms);},fetchImpl:async(url,init)=>{calls.push({url,init});const status=statuses.shift();if(status instanceof Error)throw status;return new globalThis.Response(status===200?'{}':'private response',{status});},...options});
 return {read,calls,waits};
};
test('temporary GET errors recover within the backoff limit',async()=>{
 const {read,calls,waits}=fixture([502,503,200]);assert.deepEqual(await read('/repos/example/repo'),{});assert.deepEqual(waits,[250,500]);assert.equal(calls.length,3);assert(calls.every(c=>c.init.method==='GET'&&c.init.redirect==='error'&&c.init.signal instanceof globalThis.AbortSignal));
});
test('temporary failures exhaust after three attempts without exposing response bodies',async()=>{
 const {read,calls,waits}=fixture([504,504,504]);await assert.rejects(read('/repos/example/repo'),{message:'github_http_504'});assert.equal(calls.length,3);assert.deepEqual(waits,[250,500]);
});
test('credential, rate-limit and ordinary provider failures never retry',async()=>{
 for(const status of [401,403,404,429,500]){const {read,calls,waits}=fixture([status]);await assert.rejects(read('/repos/example/repo'),{message:'github_http_'+status});assert.equal(calls.length,1);assert.equal(waits.length,0);}
});
test('ambiguous network failure is not replayed',async()=>{
 const {read,calls}=fixture([new Error('network')]);await assert.rejects(read('/repos/example/repo'),/network/);assert.equal(calls.length,1);
});
test('the whole observation has a finite extra-attempt budget',async()=>{
 const {read,calls,waits}=fixture([502,200,503,503],{retryBudget:1});assert.deepEqual(await read('/repos/example/repo'),{});await assert.rejects(read('/repos/example/repo'),{message:'github_http_503'});assert.equal(calls.length,3);assert.deepEqual(waits,[250]);
});
test('rejects off-origin, malformed paths and missing credentials without fetching',async()=>{
 const {read,calls}=fixture([]);for(const path of ['https://other.example/','//other.example/','/\\other.example','/other'])await assert.rejects(read(path),/invalid_github_path/);assert.equal(calls.length,0);assert.throws(()=>createGithubRead({token:''}),/missing_read_token/);
});

test('rejects ASCII controls, spaces, backslashes and fragments before transport',async()=>{
 const {read,calls}=fixture([]);for(const code of [0,9,10,13,31,32,35,92])await assert.rejects(read('/repos/example/repo'+String.fromCharCode(code)),/invalid_github_path/);assert.equal(calls.length,0);
});
