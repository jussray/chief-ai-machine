// Bounded read-only enrichment; retains original historical evidence.
export async function enrichHistoricalFailures({receipt,repository,pr,read,observe,maxRuns=8,maxRequests=96}){
 const sha=x=>typeof x==="string"&&/^[0-9a-f]{40}$/.test(x)&&x!=="0".repeat(40),pos=x=>Number.isSafeInteger(x)&&x>0;
 const fail=new Set(["failure","startup_failure","timed_out","cancelled","action_required","stale"]);
 const out={contract:"control-room/job-attempt-enrichment@v1",coverage:"INCOMPLETE",head:receipt?.head??null,observations:[],held:[],requests:0,authority:{merge:false,deploy:false,issueClosure:false}};
 if(typeof repository!=="string"||!/^jussray\/[a-z0-9_.-]+$/i.test(repository)||/\/\.{1,2}$/.test(repository)||!pos(pr)||!pos(maxRuns)||maxRuns>8||!pos(maxRequests)||maxRequests>96||typeof read!=="function"||typeof observe!=="function"||receipt?.contract!=="juss/ci-history-observation@v1"||!sha(receipt.head)||!Array.isArray(receipt.commits)||!Array.isArray(receipt.historicalNonSuccess)){out.held.push("INVALID_SCOPE");return out;}
 const prefix="/repos/"+repository,prPath=prefix+"/pulls/"+pr;
 async function bounded(path){if(out.requests>=maxRequests)throw Error("BUDGET");out.requests++;return read(path);}
 const scope=new Set(receipt.commits.map(c=>c.sha));
 if(!scope.has(receipt.head)||scope.size!==receipt.commits.length||[...scope].some(s=>!sha(s))){out.held.push("INVALID_COMMIT_SCOPE");return out;}
 const runMap=new Map(),invalid=new Set();
 for(const row of receipt.historicalNonSuccess){
  if(!row||!fail.has(row.conclusion))continue;
  if(!scope.has(row.sha)||!pos(row.id)||!pos(row.attempt)||row.status!=="completed"||typeof row.name!=="string"||!row.name.trim()){out.held.push("INVALID_FAILURE_ROW");continue;}
  const prior=runMap.get(row.id);
  if(prior&&(prior[0].sha!==row.sha||prior[0].name!==row.name||prior.some(x=>x.attempt===row.attempt&&x.conclusion!==row.conclusion))){invalid.add(row.id);out.held.push("CONFLICTING_RUN_ID");continue;}
  if(!prior)runMap.set(row.id,[row]);else if(!prior.some(x=>x.attempt===row.attempt))prior.push(row);
 }
 try{if((await bounded(prPath))?.head?.sha!==receipt.head)throw Error("HEAD");}catch{out.held.push("HEAD_UNVERIFIED");return out;}
 const ids=[...runMap.keys()].filter(id=>!invalid.has(id)).sort((a,b)=>b-a);
 if(ids.length>maxRuns)out.held.push("RUN_BUDGET");
 for(const id of ids.slice(0,maxRuns)){
  const rows=runMap.get(id);
  try{
   const runPath=prefix+"/actions/runs/"+id;
   const scopedRead=path=>{if(path!==runPath&&!path.startsWith(runPath+"/attempts/"))throw Error("OUT_OF_SCOPE");return bounded(path);};
   const r=await observe({repository,runId:id,read:scopedRead});
   if(r?.repository?.toLowerCase()!==repository.toLowerCase()||r.runId!==id||r.latest?.headSha!==rows[0].sha||r.latest?.name!==rows[0].name||!Array.isArray(r.attempts)||!rows.every(row=>r.attempts.some(a=>a.attempt===row.attempt&&a.conclusion===row.conclusion)))throw Error("IDENTITY");
   out.observations.push(r);
   if(r.complete!==true)out.held.push("ATTEMPT_INCOMPLETE");
  }catch{out.held.push("ATTEMPT_UNVERIFIED");}
 }
 try{if((await bounded(prPath))?.head?.sha!==receipt.head)throw Error("HEAD");}catch{
  out.held.push("HEAD_MOVED_OR_UNAVAILABLE");
  // Keep historical observations but no current recovery candidates on stale scope.
  out.observations=out.observations.map(r=>({...r,recoveries:[]}));
 }
 if(receipt.coverage!=="OBSERVED_SCOPE_ONLY")out.held.push("BASE_HISTORY_INCOMPLETE");
 out.held=[...new Set(out.held)];
 if(!out.held.length)out.coverage=ids.length?"OBSERVED_SCOPE_ONLY":"NOT_NEEDED";
 else out.observations=out.observations.map(r=>({...r,recoveries:[]}));
 return out;
}
