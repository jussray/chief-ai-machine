import test from 'node:test';
import assert from 'node:assert/strict';
import {observeWorkflowAttempts} from './observe-workflow-attempts.mjs';
async function cases(observe,test,eq){
 const fixture=(mode="normal")=>{
  const repository="jussray/example",head_sha="a".repeat(40),runId=123;let reads=0;
  const run=(a,c,s="completed")=>({id:runId,workflow_id:4,head_sha,name:"Verify",run_attempt:a,status:s,conclusion:c,repository:{full_name:repository},head_repository:{full_name:repository}});
  const step=(c,n=1,name="Verify config")=>({number:n,name,status:"completed",conclusion:c});
  const job=(a,c,steps=[step(c)])=>({id:a+10,run_id:runId,run_attempt:a,head_sha,name:"readiness",status:"completed",conclusion:c,steps});
  const read=async path=>{
   if(path.endsWith("/runs/123")){reads++;if(mode==="readback error"&&reads>1)throw Error("READ_BLOCKED");return run(mode==="drift"&&reads>1?3:2,mode==="pending"?null:"success",mode==="pending"?"queued":"completed");}
   const a=Number(path.match(/attempts\/(\d+)/)[1]);
   if(path.includes("/jobs")){
    if(mode==="missing"&&a===1)throw Error("403");
    let jobs=a===1?(mode==="runnerless"?[]:[job(1,"failure")]):[job(2,"success",mode==="skip"?[step("skipped"),step("success",2,"Other")]:[step("success")])];
    if(mode==="duplicate"&&a===1)jobs=[jobs[0],jobs[0]];
    return {total_count:jobs.length,jobs};
   }
   const r=run(a,a===1?"failure":"success");
   if(mode==="sha"&&a===1)r.head_sha="b".repeat(40);
   if(mode==="workflow"&&a===1)r.workflow_id=9;
   return r;
  };return {repository,runId,read};
 };
 await test("preserves failure and actual matching-step recovery",async()=>{const r=await observe(fixture());eq(r.complete,true);eq(r.attempts.length,2);eq(r.recoveries.length,1);eq(r.authority.issueClosure,false);eq(r.authority.deploy,false);});
 await test("pending retry preserves previous failure",async()=>{const r=await observe(fixture("pending"));eq(r.complete,false);eq(r.attempts.length,1);eq(r.recoveries.length,0);});
 await test("moving latest attempt holds recovery",async()=>{const r=await observe(fixture("drift"));eq(r.complete,false);eq(r.recoveries.length,0);});
 await test("unavailable final readback preserves failure without recovery",async()=>{const r=await observe(fixture("readback error"));eq(r.complete,false);eq(r.attempts[0].classification,"HISTORICAL_FAILURE");eq(r.recoveries.length,0);eq(r.held.includes("LATEST_CHANGED"),true);});
 for(const mode of ["sha","workflow","duplicate","missing"])await test("rejects "+mode+" evidence",async()=>{const r=await observe(fixture(mode));eq(r.complete,false);eq(r.attempts.length,1);eq(r.recoveries.length,0);});
 await test("skipped step cannot prove recovery",async()=>{const r=await observe(fixture("skip"));eq(r.complete,true);eq(r.recoveries.length,0);});
 await test("zero-job failure retained without invented recovery",async()=>{const r=await observe(fixture("runnerless"));eq(r.attempts[0].classification,"NO_JOBS_FAILURE");eq(r.recoveries.length,0);});
 await test("unapproved repository rejected",async()=>{let held=false;try{await observe({...fixture(),repository:"other/example"});}catch{held=true;}eq(held,true);});
}
await cases(observeWorkflowAttempts,test,assert.equal);

for (const mode of ["exact hundred", "multiple pages", "truncated page", "duplicate job on second page", "changing total", "over page budget"]) {
 await test("attempt jobs: " + mode, async () => {
  const repository="jussray/example", head_sha="a".repeat(40), runId=123;
  const identity={id:runId,workflow_id:4,head_sha,name:"Verify",run_attempt:1,status:"completed",conclusion:"failure",repository:{full_name:repository},head_repository:{full_name:repository}};
  const count=mode==="exact hundred"?100:mode==="over page budget"?501:101;
  const calls=[];
  const read=async path=>{
   if(!path.includes("/jobs?"))return identity;
   const page=Number(new URL(path,"https://api.github.com").searchParams.get("page")??1);
   calls.push(page);
   const start=(page-1)*100;
   const jobs=Array.from({length:Math.min(100,count-start)},(_,i)=>({id:start+i+1,run_id:runId,run_attempt:1,head_sha,name:"job-"+(start+i),status:"completed",conclusion:"failure",steps:[]}));
   if(page===2 && mode==="truncated page")jobs.pop();
   if(page===2 && mode==="duplicate job on second page")jobs[0].id=1;
   return {total_count:page===2&&mode==="changing total"?102:count,jobs};
  };
  const actual=await observeWorkflowAttempts({repository,runId,read});
  const expected=["exact hundred","multiple pages"].includes(mode);
  assert.equal(actual.complete,expected);
  assert.deepEqual(calls,mode==="exact hundred"||mode==="over page budget"?[1]:[1,2]);
  assert.equal(actual.authority.deploy,false);
  assert.equal(actual.attempts[0]?.jobs.length,expected?count:undefined);
 });
}
