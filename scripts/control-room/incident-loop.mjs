function classify(c){
 if(c.status!=="completed")return {state:"pending",route:"WAIT_FOR_COMPLETION"};
 const k=c.conclusion, slug=c.app?.slug;
 if(k==="success")return {state:"passed",route:"PRESERVE_EVIDENCE"};
 if(k==="skipped"||k==="neutral")return {state:k,route:"REVIEW_APPLICABILITY"};
 if(k==="cancelled"||k==="timed_out"||k==="stale")return {state:"failed",route:"INSPECT_RUN_BEFORE_RETRY"};
 if(slug==="gitguardian"||slug==="gitguardian-security-checks")return {state:"failed",route:"SECURITY_ADJUDICATION_REQUIRED"};
 if((slug==="cloudflare-workers-and-pages"||slug==="cloudflare-workers-builds"||slug==="cloudflare-pages")&&/^Workers Builds:/.test(c.name||""))return {state:"failed",route:"PROVIDER_BUILD_DIAGNOSTIC"};
 return {state:"failed",route:"INSPECT_CAUSAL_LOG"};
}

async function audit(get,{repo,pr,head}){
 if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||!Number.isSafeInteger(pr)||pr<1||!/^[a-f0-9]{40}$/.test(head))throw Error("Invalid exact target");
 const root="/repos/"+repo, route=root+"/pulls/"+pr;
 const before=await get(route);
 const matches=p=>p?.number===pr&&p.state==="open"&&p.head?.sha===head&&p.base?.repo?.full_name===repo&&p.head?.repo?.full_name===repo;
 const result={schema:"juss/control-room-incident-loop@v1",repository:repo,pullRequest:pr,head,base:before.base?.sha??null,mergeability:"UNKNOWN",verdict:"UNKNOWN",checks:[],statuses:[],counts:{passed:0,failed:0,pending:0,skipped:0,neutral:0},authorizesMerge:false,authorizesMutation:false,productionVerified:false};
 if(!matches(before)){result.verdict="STALE";return result;}
 async function pages(endpoint,field){
  const all=[];let total=null;
  for(let n=1;n<=30;n++){
   const body=await get(endpoint+(endpoint.includes("?")?"&":"?")+"per_page=100&page="+n);
   if(!Number.isSafeInteger(body.total_count)||body.total_count<0||!Array.isArray(body[field])||(total!==null&&total!==body.total_count))throw Error("Unstable provider inventory");
   total=body.total_count;all.push(...body[field]);
   if(all.length===total)return all;
   if(body[field].length<100||all.length>total)throw Error("Incomplete provider inventory");
  }throw Error("Provider inventory exceeds bounded coverage");
 }
 const checks=await pages(root+"/commits/"+head+"/check-runs?filter=latest","check_runs");
 const statuses=await pages(root+"/commits/"+head+"/status","statuses");
 if(new Set(checks.map(c=>c.id)).size!==checks.length||checks.some(c=>!Number.isSafeInteger(c.id)||c.head_sha!==head))throw Error("Wrong or duplicate check identity");
 const after=await get(route);
 if(!matches(after)||before.base?.sha!==after.base?.sha){result.verdict="STALE";return result;}
 result.mergeability=after.mergeable===true?"MERGEABLE":after.mergeable===false?"CONFLICT":"UNKNOWN";
 result.checks=checks.map(c=>({id:c.id,...classify(c)}));
 const seen=new Set();for(const s of statuses){if(typeof s.context!=="string"||seen.has(s.context))continue;seen.add(s.context);const state=s.state==="success"?"passed":s.state==="pending"?"pending":"failed";result.statuses.push({id:s.id,state,route:state==="passed"?"PRESERVE_EVIDENCE":state==="pending"?"WAIT_FOR_COMPLETION":"INSPECT_STATUS_PROVIDER"});}
 for(const c of [...result.checks,...result.statuses])result.counts[c.state]++;
 const n=result.counts;
 result.verdict=n.failed||result.mergeability==="CONFLICT"?"BLOCKED":n.pending?"PENDING":!n.passed||n.skipped||n.neutral||result.mergeability!=="MERGEABLE"?"UNKNOWN":"CHECKS_OBSERVED_PASS";
 return result;
}

function previewPlan({build,head,branch,worker,configPath,config,logs,logsComplete}){
 if(!/^[a-f0-9]{40}$/.test(head)||!/^[-A-Za-z0-9_]+(?:\/[-A-Za-z0-9_.]+)*$/.test(branch)||["main","master","production"].includes(branch)||!/^[-a-z0-9]+$/.test(worker)||configPath!==`workers/${worker}/wrangler.jsonc`||config?.name!==worker||logsComplete!==true||!String(logs).includes("Required Worker name missing."))return null;
 const t=build?.trigger,m=build?.build_trigger_metadata,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 if(!uuid.test(build?.build_uuid||"")||!uuid.test(t?.trigger_uuid||"")||build.build_outcome!=="fail"||m?.commit_hash!==head||m.branch!==branch||m.deploy_command!=="npx wrangler preview"||t.deploy_command!==m.deploy_command||t.root_directory!=="/"||t.branch_includes?.length!==1||t.branch_includes[0]!==branch)return null;
 return {schema:"juss/preview-repair-proposal@v1",head,branch,worker,buildUuid:build.build_uuid,triggerUuid:t.trigger_uuid,oldCommand:t.deploy_command,command:`npx wrangler preview --config ${configPath} --worker-name ${worker}`,authorizesMutation:false,requiresFreshApproval:true,requiresProviderReadback:true,requiresExactHeadRebuild:true};
}

export { audit, previewPlan };
