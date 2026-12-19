import {createHash} from 'node:crypto';
const hash=(parts)=>createHash('sha256').update(JSON.stringify(parts),'utf8').digest('hex');
const safe=v=>typeof v==='string' && /^[a-z0-9][a-z0-9_.:/-]{0,129}$/i.test(v);
const PROOF_STATE=new Set(['passed','failed','skipped','cancelled','pending','unverified']);
const STAGES=new Set(['source','ci','review','deploy','live','payment']);

// This token is an incident correlation aid, not an authentication token.
// Input is the evaluator output and metadata from the same exact record.
// No contents, IP, personal identifier, session, or credential enters a digest.
export function createProofCookies(result, gates, sourceReceipts) {
  const {repo,sha}=result?.subject??{};
  if (!safe(repo) || typeof sha!=='string' || !/^[a-f0-9]{40}$/.test(sha) ||
      !Array.isArray(gates) || !Array.isArray(sourceReceipts)) throw new TypeError('INVALID_PROOF_INPUT');
  const cookies=[];
  for(const check of result.checks??[]) {
    if(!STAGES.has(check.stage)||!safe(check.check)||!PROOF_STATE.has(check.state)) continue;
    for(const gate of gates.filter(g=>g.stage===check.stage&&g.id===check.check&&g.environment===check.environment&&safe(g.environment))) {
      const incidentFingerprint=hash(['juss-evidence-incident/v1',repo,check.stage,gate.environment,check.check]);
      const receiptIds=new Set(Array.isArray(check.receiptIds)?check.receiptIds:[]);
      const matched=sourceReceipts.filter(r=>r.repo===repo&&r.sha===sha&&r.environment===gate.environment&&
        r.check===check.check&&receiptIds.has(r.receiptId)&&safe(r.receiptId)&&safe(r.kind)&&safe(r.source)&&
        r.synthetic===false&&typeof r.observedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(r.observedAt));
      // Never mint a receipt for missing or multiply ambiguous source metadata.
      if (matched.length!==1 || receiptIds.size!==1) continue;
      const r=matched[0];
      const proofFingerprint=hash(['juss-evidence-proof/v1',incidentFingerprint,sha,r.kind,r.source,r.receiptId,r.observedAt,check.state]);
      cookies.push(Object.freeze({
        schema:'juss-evidence-proof-cookie/v1',incidentFingerprint,proofFingerprint,
        subject:Object.freeze({repo,sha}),stage:check.stage,check:check.check,environment:gate.environment,
        state:check.state, observedAt:r.observedAt, nonAuthorizing:true
      }));
    }
  }
  return Object.freeze(cookies);
}
