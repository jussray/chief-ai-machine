// Read-only check-run reconciliation. Absence does not establish obsolete policy.
export function auditRequiredChecks({ repository, headSha, mainSha, baseSha, rulesets, checkRuns, complete }) {
  const sha = /^[0-9a-f]{40}$/;
  if (!repository || ![headSha,mainSha,baseSha].every(x=>typeof x==='string'&&sha.test(x)&&x!=='0'.repeat(40))) throw Error('exact repository and SHAs required');
  if (complete !== true || !Array.isArray(rulesets) || !Array.isArray(checkRuns)) throw Error('complete provider observations required');
  if (checkRuns.some(c=>c.head_sha!==headSha || typeof c.name!=='string' || !Number.isSafeInteger(c.id))) throw Error('unbound or malformed check evidence');
  const seenChecks=new Map();
  for(const c of checkRuns){
    const identity=JSON.stringify([c.head_sha,c.name,c.status,c.conclusion,c.app?.id??null]);
    if(seenChecks.has(c.id)&&seenChecks.get(c.id)!==identity)throw Error('conflicting check evidence');
    seenChecks.set(c.id,identity);
  }
  const observations=[];
  for(const r of rulesets){
    if(r.source!==repository||r.target!=='branch'||!['active','disabled','evaluate'].includes(r.enforcement)||!Array.isArray(r.rules)) throw Error('untrusted ruleset observation');
    if(r.enforcement!=='active'){observations.push({id:r.id,enforcement:r.enforcement,checks:[],deploymentEnvironments:[]});continue;}
    const required=r.rules.filter(x=>x.type==='required_status_checks');
    if(required.length>1)throw Error('duplicate status rule');
    const contexts=required[0]?.parameters?.required_status_checks??[];
    if(!Array.isArray(contexts)||contexts.some(c=>typeof c.context!=='string'||!c.context||!(c.integration_id==null||Number.isSafeInteger(c.integration_id))))throw Error('malformed required context');
    const checks=contexts.map(c=>{
      const matches=checkRuns.filter(x=>x.name===c.context);
      const eligible=matches.filter(x=>c.integration_id==null||x.app?.id===c.integration_id).sort((a,b)=>b.id-a.id);
      const latest=eligible[0];
      const state=!matches.length?'MISSING_CHECK_RUN':!latest?'PRODUCER_MISMATCH':latest.status!=='completed'?'PENDING':latest.conclusion==='success'?'SUCCESS': ['skipped','neutral'].includes(latest.conclusion)?'NON_SUCCESS_REQUIRES_APPLICABILITY':'FAILED';
      return {context:c.context,integrationId:c.integration_id??null,state,checkId:latest?.id??null,observedIntegrationIds:[...new Set(matches.map(x=>x.app?.id??null))]};
    });
    const deploymentEnvironments=r.rules.filter(x=>x.type==='required_deployments').flatMap(x=>x.parameters?.required_deployment_environments??[]);
    observations.push({id:r.id,enforcement:r.enforcement,checks,deploymentEnvironments});
  }
  return {contract:'control-room/ruleset-check-observation@v1',repository,headSha,mainSha,baseSha,baseCurrent:baseSha===mainSha,observations,disposition:'OBSERVATION_ONLY',deploymentEvidence:'NOT_INSPECTED',legacyCommitStatuses:'NOT_INSPECTED',authority:{providerMutation:false,merge:false,deploy:false}};
}
