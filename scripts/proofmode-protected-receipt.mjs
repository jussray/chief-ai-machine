import { pathToFileURL } from 'node:url';

export async function verifyProtectedReceipt(env, fetchImpl=globalThis.fetch) {
  const { EXPECTED_HEAD_SHA: head, TRUSTED_EVALUATOR_SHA: main, PROOFMODE_BASE_URL: origin,
    GITHUB_REPOSITORY: repo, REPOSITORY_OWNER: owner, GITHUB_TOKEN: token }=env;
  if(!/^[a-f0-9]{40}$/.test(head||'')||!/^[a-f0-9]{40}$/.test(main||'')||
    !/^https:\/\/[a-f0-9]{8}-chief-ai\.mcgill-raylene\.workers\.dev$/.test(origin||'')||
    !owner||repo!==owner+'/chief-ai-machine'||!token) throw Error('Invalid protected proof identity');
  const read=async path=>{
    const r=await fetchImpl('https://api.github.com/repos/'+repo+path,{redirect:'error',
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'}});
    if(!r.ok)throw Error('Protected proof API unavailable');
    return r.json();
  };
  const [checks,workflow,current]=await Promise.all([
    read('/commits/'+head+'/check-runs?per_page=100&filter=all'),
    read('/actions/workflows/proofmode-protected-preview-proof.yml'),read('/branches/main')]);
  if(current.commit?.sha!==main||!Number.isSafeInteger(workflow.id))throw Error('Trusted main moved');
  const builds=checks.check_runs.filter(c=>c.name==='Workers Builds: chief-ai'&&c.head_sha===head&&
    c.app?.id===85455&&c.status==='completed'&&c.conclusion==='success');
  if(!builds.length)throw Error('Missing provider proof');
  const versions=builds.map(c=>{
    const summary=String(c.output?.summary||'');
    const v=[...summary.matchAll(/^Version ID:[ \t]*([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})[ \t]*$/gm)];
    const p=[...summary.matchAll(/^Preview URL:[ \t]*(\S+)[ \t]*$/gm)];
    if(v.length!==1||p.length!==1||p[0][1]!==origin||!origin.startsWith('https://'+v[0][1].slice(0,8)+'-'))
      throw Error('Provider receipt mismatch');
    return v[0][1];
  });
  if(new Set(versions).size!==1)throw Error('Conflicting provider versions');
  const prefix='https://github.com/'+repo+'/actions/runs/';
  const candidates=checks.check_runs.filter(c=>c.name==='ProofMode protected preview receipt'&&c.head_sha===head&&
    c.app?.id===15368&&c.status==='completed'&&c.conclusion==='success'&&
    c.output?.summary===[main,head,versions[0],origin].join('\n')&&typeof c.details_url==='string'&&
    c.details_url.startsWith(prefix)&&/^[1-9]\d*$/.test(c.details_url.slice(prefix.length)));
  for(const c of candidates){
    const id=c.details_url.slice(prefix.length),run=await read('/actions/runs/'+id);
    if(String(run.id)===id&&run.workflow_id===workflow.id&&run.event==='workflow_dispatch'&&
      run.head_branch==='main'&&run.head_sha===main&&run.run_attempt===1&&run.status==='completed'&&
      run.conclusion==='success'&&run.actor?.login===owner&&run.triggering_actor?.login===owner){
      // The Actions API binds this artifact to the authenticated workflow run.
      // A check writer cannot substitute a successful proof for a different candidate.
      const listing=await read('/actions/runs/'+id+'/artifacts?per_page=100');
      const name='proofmode-protected-safe-'+head+'-'+versions[0];
      const matches=(listing.artifacts||[]).filter(a=>a.name===name);
      if(matches.length!==1)continue;
      const a=matches[0];
      if(Number.isSafeInteger(a.id)&&a.id>0&&a.expired===false&&
        Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&
        (!a.workflow_run||String(a.workflow_run.id)===id))return true;
    }
  }
  throw Error('No completed founder-authorized exact-head ProofMode receipt');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  verifyProtectedReceipt(process.env).then(()=>console.log('Verified protected exact-head ProofMode receipt')).catch(()=>{
    console.error('Protected ProofMode receipt unavailable or invalid');process.exitCode=1;
  });
}
