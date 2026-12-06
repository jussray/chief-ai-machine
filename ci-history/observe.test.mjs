import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeHistory,collectHistory} from './observe.mjs';
async function exercise(assert, summarizeHistory, collectHistory) {
  const old='a'.repeat(40),head='b'.repeat(40);
  const fail={id:1,run_attempt:1,head_sha:old,name:'CI',status:'completed',conclusion:'failure'};
  const green={...fail,run_attempt:2,conclusion:'success'};
  const later={...fail,id:2,head_sha:head,conclusion:'success'};
  const r=summarizeHistory(head,[old,head],[fail,green,later]);
  assert(r.historicalNonSuccess.length===1&&r.historicalNonSuccess[0].attempt===1,'failed attempt retained after rerun');
  assert(r.commits[0].state==='ALL_OBSERVED_RUNS_SUCCESS'&&!r.authorizesMerge,'latest success is not release authority');
  const f=summarizeHistory(head,[old,head],[{...later,head_sha:'c'.repeat(40)}]);
  assert(f.coverage==='INCOMPLETE'&&f.commits[1].state==='UNKNOWN_NO_RUNS','foreign run excluded');
  const s=summarizeHistory(head,[head],[{...later,conclusion:'skipped'}]);
  assert(s.commits[0].state==='NON_SUCCESS_OBSERVED','skipped is non-success');
  const d=summarizeHistory(head,[head],[later,{...later,conclusion:'failure'}]);
  assert(d.coverage==='INCOMPLETE','contradictory duplicate detected');
  const p=summarizeHistory(head,[head],[{...later,status:'queued',conclusion:null}]);
  assert(p.commits[0].state==='PENDING_OBSERVED','queued is not green');
  const get=async path=>{
    if(path.endsWith('/pulls/7'))return {head:{sha:head},commits:2};
    if(path.includes('/commits?'))return [{sha:old},{sha:head}];
    if(path.includes('/attempts/1'))return fail;
    if(path.includes(`head_sha=${old}`))return {total_count:1,workflow_runs:[green]};
    if(path.includes(`head_sha=${head}`))return {total_count:1,workflow_runs:[later]};
    throw new Error('unexpected request');
  };
  const x=await collectHistory({repo:'example/repo',pr:7,head,get});
  assert(x.historicalNonSuccess.length===1&&x.coverage==='OBSERVED_SCOPE_ONLY','collector reads original attempt');
  const incomplete=await collectHistory({repo:'example/repo',pr:7,head,get,maxRequests:2});
  assert(incomplete.coverage==='INCOMPLETE'&&!incomplete.authorizesDeployment,'budget cannot hide missing observations');
  let rejected=false;try{await collectHistory({repo:'example/repo',pr:7,head,get:async path=>path.endsWith('/pulls/7')?{head:{sha:old},commits:2}:get(path)});}catch{rejected=true;}
  assert(rejected,'head mismatch rejected');
}
test('exact-head history, rerun retention, non-success and coverage boundaries',async()=>exercise((value,message)=>assert.ok(value,message),summarizeHistory,collectHistory));

const head='b'.repeat(40);
const row=id=>({id,head_sha:head,run_attempt:1,name:'CI',status:'completed',conclusion:'success'});
const first=Array.from({length:100},(_,i)=>row(i+1));
const observe=second=>collectHistory({repo:'example/repo',pr:7,head,get:async path=>{
  if(path.endsWith('/pulls/7'))return {head:{sha:head},commits:1};
  if(path.includes('/commits?'))return [{sha:head}];
  if(path.endsWith('&page=1'))return {total_count:101,workflow_runs:first};
  return second;
}});
test('duplicate provider pages cannot inflate observed coverage',async()=>{
 const result=await observe({total_count:101,workflow_runs:[first[0]]});
 assert.equal(result.coverage,'INCOMPLETE');
 assert(result.gaps.includes(`duplicate_run_page:${head}`));
 assert.equal(result.commits[0].runAttempts.length,100);
});
test('provider count drift remains incomplete even with distinct results',async()=>{
 const result=await observe({total_count:100,workflow_runs:[row(101)]});
 assert.equal(result.coverage,'INCOMPLETE');
 assert(result.gaps.includes(`run_count_changed:${head}`));
});
test('stable unique pages preserve observed scope',async()=>{
 const result=await observe({total_count:101,workflow_runs:[row(101)]});
 assert.equal(result.coverage,'OBSERVED_SCOPE_ONLY');
 assert.equal(result.commits[0].runAttempts.length,101);
 assert.equal(result.authorizesMerge,false);
});
