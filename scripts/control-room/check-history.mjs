async function history(get,{repo,head,pr=0,prior=null}){
 const receipt={schema:"juss/control-room-check-history@v1",repository:repo,head,pullRequest:pr||null,priorHead:prior||null,verdict:"UNKNOWN",reason:null,current:[],historical:[],priorChecks:[],authorizesMerge:false,authorizesMutation:false,productionVerified:false};
 const fail=(verdict,reason)=>({...receipt,verdict,reason,current:[],historical:[],priorChecks:[]});
 const sha=/^[0-9a-f]{40}$/;
 if(typeof repo!=="string"||!/^[-A-Za-z0-9_.]+\/[-A-Za-z0-9_.]+$/.test(repo)||!sha.test(head||"")||!Number.isSafeInteger(pr)||pr<0||(prior!==null&&(!sha.test(prior)||prior===head)))return fail("UNKNOWN","INVALID_SUBJECT");
 const root="/repos/"+repo;
 const subject=async()=>{if(!pr){const r=await get(root+"/git/ref/heads/main");return r?.ref==="refs/heads/main"&&r.object?.sha===head?`main:${head}`:null;}const p=await get(root+"/pulls/"+pr);return p?.number===pr&&p.state==="open"&&p.head?.sha===head&&p.head?.repo?.full_name===repo&&p.base?.repo?.full_name===repo&&sha.test(p.base?.sha||"")?`pr:${pr}:${head}:${p.base.sha}`:null;};
 const list=async(h,filter)=>{let total=null;const rows=[];for(let page=1;page<=30;page++){const b=await get(root+"/commits/"+h+"/check-runs?filter="+filter+"&per_page=100&page="+page);if(!Number.isSafeInteger(b?.total_count)||b.total_count<0||!Array.isArray(b.check_runs)||(total!==null&&total!==b.total_count))throw Error("inventory");total=b.total_count;rows.push(...b.check_runs);if(rows.length===total)break;if(rows.length>total||b.check_runs.length<100)throw Error("partial");}if(rows.length!==total||new Set(rows.map(c=>c.id)).size!==rows.length||rows.some(c=>!Number.isSafeInteger(c.id)||c.id<1||c.head_sha!==h))throw Error("invalid inventory");return rows;};
 const row=c=>{const k=c.conclusion;const state=c.status!=="completed"?"pending":k==="success"?"passed":k==="skipped"||k==="neutral"?k:"failed";return {id:c.id,head:c.head_sha,state,route:state==="failed"?(c.app?.slug==="gitguardian"?"SECURITY_ADJUDICATION_REQUIRED":c.app?.slug==="cloudflare-workers-and-pages"?"PROVIDER_DIAGNOSTIC_REQUIRED":"INSPECT_CAUSAL_LOG"):state==="pending"?"WAIT_FOR_COMPLETION":state==="passed"?"PRESERVE_EVIDENCE":"REVIEW_APPLICABILITY"};};
 try{
 const before=await subject();if(!before)return fail("STALE","SUBJECT_CHANGED");
 const latest=await list(head,"latest"),all=await list(head,"all");
 const byId=new Map(all.map(c=>[c.id,c]));
 if(latest.some(c=>!byId.has(c.id)||byId.get(c.id).status!==c.status||byId.get(c.id).conclusion!==c.conclusion))return fail("UNKNOWN","CHECK_INVENTORY_CHANGED");
 if(prior){const cmp=await get(root+"/compare/"+prior+"..."+head);if(cmp?.status!=="ahead"||cmp.base_commit?.sha!==prior||cmp.merge_base_commit?.sha!==prior)return fail("UNKNOWN","PRIOR_NOT_PROVEN_ANCESTOR");receipt.priorChecks=(await list(prior,"all")).map(row);}
 const again=await list(head,"latest");
 const signature=a=>JSON.stringify(a.map(row).sort((x,y)=>x.id-y.id));
 if(signature(latest)!==signature(again)||await subject()!==before)return fail("STALE","SUBJECT_OR_CHECKS_CHANGED");
 const ids=new Set(latest.map(c=>c.id));receipt.current=latest.map(row);receipt.historical=all.filter(c=>!ids.has(c.id)).map(row);
 const count=rows=>rows.filter(c=>c.state==="failed").length;
 receipt.counts={currentFailures:count(receipt.current),historicalFailures:count(receipt.historical),priorFailures:count(receipt.priorChecks)};
 receipt.verdict=!latest.length?"UNKNOWN":receipt.counts.currentFailures?"CURRENT_FAILURES":receipt.current.some(c=>c.state==="pending")?"PENDING":receipt.current.some(c=>c.state!=="passed")?"APPLICABILITY_REVIEW":"CHECK_RUNS_OBSERVED_PASS";
 return receipt;
 }catch{return fail("UNKNOWN","PROVIDER_READ_OR_VALIDATION_FAILED");}
}
export { history };
