// Offline decision record. This module does not execute, authorize, or publish.
const actionAliases = Object.freeze({
  build:'build', review:'review', test:'test', verify:'verify',
  'verify skipped ci checks':'verify-skips', 'skipped ci checks':'verify-skips',
  'skipped check too':'verify-skips', 'skipped checks':'verify-skips',
  'merge':'merge', deploy:'deploy', 'update ecosystem cards':'update-cards',
  'integrate jusspay':'integrate-jusspay', 'intergrate jusspay':'integrate-jusspay',
  'audit project emails':'audit-project-email'
});
const stageKinds = Object.freeze({
  source:'source-inspected', ci:'hosted-check', review:'independent-review',
  deploy:'provider-deployment', live:'live-observation', payment:'payment-receipt'
});
const statusMap = Object.freeze({
  success:'passed', passed:'passed', failure:'failed', failed:'failed',
  skipped:'skipped', cancelled:'cancelled', canceled:'cancelled', timed_out:'failed',
  in_progress:'pending', queued:'pending', pending:'pending', requested:'pending',
  neutral:'unverified', completed:'unverified', unknown:'unverified'
});
const fullSHA = /^[0-9a-f]{40}$/;
const max = 200;
const evidenceSources = Object.freeze({
  source:'repository', ci:'ci-provider', review:'review-provider',
  deploy:'deployment-provider', live:'runtime-probe', payment:'payment-provider'
});
function freshDate(v) {
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v)) return NaN;
  const n=Date.parse(v);
  return Number.isFinite(n)&&new Date(n).toISOString()===v.replace(/(?<![.][0-9]{3})Z$/,'.000Z')?n:NaN;
}
const own=(record,k)=>Object.hasOwn(record,k)?record[k]:undefined;
const bounded = v => Array.isArray(v) && v.length<=max ? v : null;
const safeId = v => typeof v==='string' && /^[a-z0-9][a-z0-9_.:/-]{0,129}$/i.test(v);
const environments = Object.freeze({
  source:new Set(['source']), ci:new Set(['pr','ci','main','merge-queue']),
  review:new Set(['review']), deploy:new Set(['staging','production']),
  live:new Set(['staging','production']), payment:new Set(['sandbox','production'])
});

export function classifyRequests(items, {capabilities={}, glossary={}}={}) {
  if (!bounded(items)) throw new TypeError('INVALID_REQUEST_LIST');
  return items.map(item => {
    if (!item || typeof item.text!=='string' || item.text.length>160)
      return {state:'invalid',executionAuthorized:false};
    if (item.origin!=='current-user')
      return {state:'reference-only',executionAuthorized:false};
    const key=item.text.trim().toLowerCase().replace(/^\//,'').replace(/\s+/g,' ');
    const correction=/^(?:integrate|intergrate) (.+)$/.exec(key);
    const action=own(actionAliases,key)??(correction?'integrate':undefined);
    if (!action) {
      const definition=own(glossary,key);
      return {state:typeof definition==='string' && definition.trim()?'defined-term':'undefined-term',executionAuthorized:false};
    }
    return {state:'understood', action, capability:own(capabilities,action)===true?'available':'unverified',executionAuthorized:false};
  });
}

function validTarget(target) {
  return target && safeId(target.repo) && typeof target.sha==='string' && fullSHA.test(target.sha) &&
    Number.isFinite(freshDate(target.notBefore));
}
function stageResult(target, gate, receipts, now) {
  const kind=own(stageKinds,gate.stage);
  if (!kind || !safeId(gate.id) || !own(environments,gate.stage)?.has(gate.environment))
    throw new TypeError('INVALID_GATE');
  const matches=receipts.filter(r=>r && r.repo===target.repo && r.sha===target.sha &&
    r.environment===gate.environment && r.check===gate.id && r.kind===kind &&
    r.source===own(evidenceSources,gate.stage) && r.synthetic===false &&
    safeId(r.receiptId) && Number.isFinite(freshDate(r.observedAt)) &&
    freshDate(r.observedAt)>=freshDate(target.notBefore) && freshDate(r.observedAt)<=now);
  if (matches.length===0) return {stage:gate.stage,environment:gate.environment,check:gate.id,state:'unverified'};
  const last=Math.max(...matches.map(v=>freshDate(v.observedAt)));
  const matching=matches.filter(v=>freshDate(v.observedAt)===last);
  const states=new Set(matching.map(r=>own(statusMap,r.status)??'unverified'));
  if (states.size!==1) return {stage:gate.stage,environment:gate.environment,check:gate.id,state:'conflicting'};
  return {stage:gate.stage,environment:gate.environment,check:gate.id,state:[...states][0],receiptIds:[...new Set(matching.map(r=>r.receiptId))]};
}

export function evaluateEvidence({target,gates,receipts,asOf}={}) {
  const now=freshDate(asOf);
  if (!validTarget(target)||!Number.isFinite(now)||now<freshDate(target.notBefore)||
      !bounded(gates)||!gates.length||!bounded(receipts)) throw new TypeError('INVALID_EVIDENCE_INPUT');
  if (new Set(gates.map(g=>JSON.stringify([g?.stage,g?.environment,g?.id]))).size!==gates.length)
    throw new TypeError('DUPLICATE_GATE');
  const checks=gates.map(g=>stageResult(target,g,receipts,now));
  const failures=checks.filter(x=>x.state!=='passed');
  return {subject:{repo:target.repo,sha:target.sha},checks,
    observedEvidenceResult:failures.length?'blocked':'selected-checks-passed',
    executionAuthorized:false, productionReadinessEstablished:false};
}

// The caller authenticates the conversation envelope and supplies already
// segmented spans; this layer never guesses that a quoted span is an order.
export function anchorRequest({current,references=[],standing=[]}={}) {
  if (!current||current.role!=='user'||!safeId(current.id)||!bounded(current.spans)||
      !bounded(references)||!bounded(standing)) throw new TypeError('INVALID_ANCHOR');
  const marker=typeof current.marker==='string' && /^FCR-ANCHOR-[0-9]{1,16}$/.test(current.marker)
    ? current.marker : null;
  const approvedContext=new Set(Array.isArray(current.referenceIds)?current.referenceIds.filter(safeId):[]);
  return {
    marker,
    requestId:current.id,
    activeStandingIds:standing.filter(x=>x?.active===true&&safeId(x.id)).map(x=>x.id),
    references:references.filter(x=>x&&safeId(x.id)&&approvedContext.has(x.id)).map(x=>({id:x.id,executionAuthorized:false})),
    requests:current.spans.map(s=>({
      text:s?.text,origin:s?.kind==='instruction'?'current-user':'quoted'
    }))
  };
}

export function reportMaterial(result) {
  return {
    understood:result.requests.filter(x=>x.state==='understood').length,
    blockers:result.evidence.checks.filter(x=>x.state!=='passed').map(x=>({check:x.check,state:x.state})),
    executed:0,
    productionReadinessEstablished:false
  };
}
