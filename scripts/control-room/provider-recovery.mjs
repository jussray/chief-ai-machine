async function observe(gh,cf,subject,decode){
 const {repo,head,pr,checkId,account}=subject;
 const receipt={schema:"juss/control-room-provider-recovery@v1",repository:repo,pullRequest:pr,head,checkId,verdict:"UNKNOWN",reason:null,authorizesMutation:false,authorizesMerge:false,productionVerified:false,proposal:null};
 const result=(verdict,reason)=>({...receipt,verdict,reason});
 if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||!(/^[a-f0-9]{40}$/.test(head))||!(/^[a-f0-9]{32}$/.test(account))||!Number.isSafeInteger(pr)||pr<1||!Number.isSafeInteger(checkId)||checkId<1)return result("UNKNOWN","INVALID_SUBJECT");
 const root="/repos/"+repo,prPath=root+"/pulls/"+pr;
 const [owner,name]=repo.split("/");
 const same=p=>p?.number===pr&&p.state==="open"&&p.head?.sha===head&&p.head?.repo?.full_name===repo&&p.base?.repo?.full_name===repo;
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 try{
  const before=await gh(prPath);if(!same(before))return result("STALE","PR_HEAD_MISMATCH");
  const branch=before.head.ref;
  const check=await gh(root+"/check-runs/"+checkId);
  if(check?.id!==checkId||check.head_sha!==head)return result("STALE","CHECK_IDENTITY_MISMATCH");
  if(check.app?.slug!=="cloudflare-workers-and-pages"||!/^Workers Builds: [-a-z0-9]+$/.test(check.name??""))return result("UNKNOWN","UNSUPPORTED_CHECK");
  const worker=check.name.slice("Workers Builds: ".length);
  const prefix=`https://dash.cloudflare.com/${account}/workers/services/view/${worker}/production/`;
  if(typeof check.details_url!=="string"||!check.details_url.startsWith(prefix))return result("UNKNOWN","UNTRUSTED_BUILD_LINK");
  const suffix=check.details_url.slice(prefix.length).match(/^(?:previews\/[A-Za-z0-9_.%-]+\/)?builds\/([a-f0-9-]+)$/i);
  if(!suffix||!uuid.test(suffix[1]))return result("UNKNOWN","UNTRUSTED_BUILD_LINK");
  const buildUuid=suffix[1],p="/accounts/"+account+"/builds/builds/"+buildUuid;
  const build=await cf(p),m=build?.build_trigger_metadata,t=build?.trigger;
  if(build?.build_uuid!==buildUuid||m?.commit_hash!==head||m?.branch!==branch)return result("STALE","BUILD_IDENTITY_MISMATCH");
  if(m.repo_name!==name||m.provider_account_name!==owner||m.provider_type!=="github"||t?.repo_connection?.repo_name!==name||t?.repo_connection?.provider_account_name!==owner||t?.repo_connection?.provider_type!=="github"||!uuid.test(t?.trigger_uuid??""))return result("UNKNOWN","BUILD_REPOSITORY_MISMATCH");
  Object.assign(receipt,{branch,worker,buildUuid,triggerUuid:t.trigger_uuid,buildOutcome:build.build_outcome,checkConclusion:check.conclusion});
  let verdict="BLOCKED",reason="FAILED_OR_UNVERIFIED_PROVIDER_BUILD";
  if(build.status==="stopped"&&build.build_outcome==="success"&&check.status==="completed"&&check.conclusion==="success"){
   verdict=t.deploy_command===m.deploy_command&&t.root_directory===m.root_directory?"PROVIDER_BUILD_VERIFIED":"PROVIDER_BUILD_VERIFIED_TRIGGER_DRIFT";reason=verdict==="PROVIDER_BUILD_VERIFIED"?null:"CURRENT_TRIGGER_DIFFERS_FROM_BUILD";
  }else if(build.status==="stopped"&&build.build_outcome==="fail"&&check.status==="completed"&&check.conclusion==="failure"){
   let complete=false,cursor=null,match=false;const visited=new Set();
   for(let i=0;i<20;i++){const page=await cf(p+"/logs"+(cursor?"?cursor="+encodeURIComponent(cursor):""));if(!Array.isArray(page?.lines)||typeof page.truncated!=="boolean")break;match ||=page.lines.some(line=>String(Array.isArray(line)?line[1]:line).includes("Required Worker name missing."));if(!page.truncated){complete=true;break;}if(typeof page.cursor!=="string"||!page.cursor||visited.has(page.cursor))break;visited.add(page.cursor);cursor=page.cursor;}
   const path="workers/"+worker+"/wrangler.jsonc";
   if(complete&&match&&/^(?:docs|feat|feature|fix|chore)\/[-A-Za-z0-9_.\/]+$/.test(branch)&&!branch.split("/").some(s=>s==="."||s===".."||!s)){
    const file=await gh(root+"/contents/"+path+"?ref="+head);
    if(file?.encoding==="base64"&&typeof file.content==="string"){
     const config=JSON.parse(decode(file.content));
     if(config?.name===worker&&m.deploy_command==="npx wrangler preview"&&t.deploy_command===m.deploy_command&&t.root_directory==="/"&&m.root_directory==="/"&&Array.isArray(t.branch_includes)&&t.branch_includes.length===1&&t.branch_includes[0]===branch){
      receipt.proposal={configPath:path,oldCommand:t.deploy_command,command:"npx wrangler preview --config "+path+" --worker-name "+worker,requiresFreshApproval:true,requiresProviderReadback:true,requiresExactHeadRebuild:true,authorizesMutation:false};verdict="REPAIR_PROPOSED";reason="WORKER_CONFIG_NOT_SELECTED";
     }
    }
   }
  }else if(build.status!=="stopped"||check.status!=="completed"){verdict="PENDING";reason="BUILD_OR_CHECK_IN_PROGRESS";}
  const after=await gh(prPath);
  if(!same(after)||after.base?.sha!==before.base?.sha||after.head?.ref!==branch){receipt.proposal=null;return result("STALE","PR_CHANGED_DURING_OBSERVATION");}
  return result(verdict,reason);
 }catch{receipt.proposal=null;return result("UNKNOWN","PROVIDER_READ_OR_VALIDATION_FAILED");}
}
export { observe };
