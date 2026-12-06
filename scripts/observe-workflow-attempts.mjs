// Read-only exact-attempt observation; never grants release authority.
export async function observeWorkflowAttempts({repository,runId,read}) {
 const pos=x=>Number.isSafeInteger(x)&&x>0;
 const validSha=x=>typeof x==="string"&&/^[0-9a-f]{40}$/.test(x)&&x!=="0".repeat(40);
 const fail=new Set(["failure","startup_failure","timed_out","cancelled","action_required","stale"]);
 const terminal=new Set([...fail,"success","neutral","skipped"]);
 const pending=new Set(["queued","in_progress","requested","waiting","pending"]);
 if(typeof repository!=="string"||!/^jussray\/[a-z0-9_.-]+$/i.test(repository)||/\/\.{1,2}$/.test(repository)||!pos(runId)||typeof read!=="function")throw Error("INVALID_SCOPE");
 const path="/repos/"+repository+"/actions/runs/"+runId;
 const out={contract:"control-room/workflow-attempt-observation@v1",repository,runId,complete:false,latest:null,attempts:[],held:[],recoveries:[],authority:{issueClosure:false,merge:false,deploy:false,providerMutation:false}};
 function identity(r){
  if(!r||r.id!==runId||!pos(r.workflow_id)||!pos(r.run_attempt)||r.run_attempt>20||!validSha(r.head_sha)||typeof r.name!=="string"||!r.name.trim()||[r.repository,r.head_repository].some(x=>typeof x?.full_name!=="string"||x.full_name.toLowerCase()!==repository.toLowerCase())||!((r.status==="completed"&&terminal.has(r.conclusion))||(pending.has(r.status)&&r.conclusion===null)))throw Error("INVALID_RUN");
  return [r.workflow_id,r.head_sha,r.name,r.run_attempt,r.status,r.conclusion];
 }
 let first;try{first=identity(await read(path));}catch{out.held.push("LATEST_UNVERIFIED");return out;}
 const [workflowId,headSha,name,last,status,conclusion]=first;
 out.latest={workflowId,headSha,name,attempt:last,status,conclusion};
 const end=status==="completed"?last:last-1;
 const records=await Promise.all(Array.from({length:end},(_,i)=>i+1).map(async attempt=>{
  const endpoint=path+"/attempts/"+attempt;
  try{
   const r=identity(await read(endpoint));
   if(r[0]!==workflowId||r[1]!==headSha||r[2]!==name||r[3]!==attempt||r[4]!=="completed")throw Error("ATTEMPT_MISMATCH");
   // Read only bounded pages from this attempt. Incomplete or drifting pages hold the receipt.
   const readPage=page=>read(endpoint+"/jobs?per_page=100"+(page===1?"":"&page="+page));
   const firstPage=await readPage(1);
   const total=firstPage?.total_count;
   if(!Number.isSafeInteger(total)||total<0||total>500)throw Error("INCOMPLETE_JOBS");
   const ids=new Set(),jobs=[];
   const pageCount=Math.max(1,Math.ceil(total/100));
   for(let number=1;number<=pageCount;number++){
    const page=number===1?firstPage:await readPage(number);
    if(!Array.isArray(page?.jobs)||page.total_count!==total||page.jobs.length!==Math.min(100,total-(number-1)*100))throw Error("INCOMPLETE_JOBS");
    for(const j of page.jobs){
     if(!pos(j?.id)||ids.has(j.id)||j.run_id!==runId||j.head_sha!==headSha||("run_attempt" in j&&j.run_attempt!==attempt)||typeof j.name!=="string"||!j.name.trim()||j.status!=="completed"||!terminal.has(j.conclusion)||!Array.isArray(j.steps))throw Error("INVALID_JOB");
     ids.add(j.id);const nums=new Set(),steps=[];
     for(const s of j.steps){
      if(!pos(s?.number)||nums.has(s.number)||typeof s.name!=="string"||!s.name.trim()||s.status!=="completed"||!terminal.has(s.conclusion))throw Error("INVALID_STEP");
      nums.add(s.number);steps.push({number:s.number,name:s.name,conclusion:s.conclusion});
     }
     if(j.conclusion==="success"&&steps.some(s=>fail.has(s.conclusion)))throw Error("CONTRADICTORY_JOB");
     jobs.push({id:j.id,name:j.name,conclusion:j.conclusion,steps});
    }
   }
   if(r[5]==="success"&&(!jobs.length||jobs.some(j=>fail.has(j.conclusion))||!jobs.some(j=>j.conclusion==="success"&&j.steps.some(s=>s.conclusion==="success"))))throw Error("UNPROVEN_SUCCESS");
   if(JSON.stringify(identity(await read(endpoint)))!==JSON.stringify(r))throw Error("ATTEMPT_CHANGED");
   return {attempt,conclusion:r[5],jobs,classification:!jobs.length&&fail.has(r[5])?"NO_JOBS_FAILURE":fail.has(r[5])?"HISTORICAL_FAILURE":"OBSERVED_TERMINAL"};
  }catch{return {attempt,held:true};}
 }));
 out.attempts=records.filter(r=>!r.held);out.held=records.filter(r=>r.held);
 let stable;try{stable=JSON.stringify(identity(await read(path)))===JSON.stringify(first);}catch{stable=false;}
 if(!stable)out.held.push("LATEST_CHANGED");
 if(status!=="completed")out.held.push("LATEST_PENDING");
 const latest=out.attempts.find(r=>r.attempt===last);
 out.complete=stable&&status==="completed"&&!out.held.length&&out.attempts.length===last&&latest?.conclusion===conclusion;
 if(out.complete&&conclusion==="success")for(const r of out.attempts){
  if(r.attempt===last||!fail.has(r.conclusion))continue;
  const bad=r.jobs.filter(j=>fail.has(j.conclusion));
  if(!bad.length||new Set(bad.map(j=>j.name)).size!==bad.length)continue;
  if(bad.every(j=>{
   const steps=j.steps.filter(s=>fail.has(s.conclusion)),next=latest.jobs.filter(k=>k.name===j.name);
   return steps.length>0&&next.length===1&&next[0].conclusion==="success"&&steps.every(s=>j.steps.filter(t=>t.name===s.name).length===1&&next[0].steps.filter(t=>t.name===s.name).length===1&&next[0].steps.some(t=>t.name===s.name&&t.conclusion==="success"));
  }))out.recoveries.push({failedAttempt:r.attempt,successfulAttempt:last,classification:"SAME_RUN_RECOVERY_CANDIDATE",currentBranchVerified:false});
 }
 return out;
}
