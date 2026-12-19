import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateApp,profile} from './adapter.mjs';
const sha='a'.repeat(40);
const r={repo:profile.repo,sha,source:'ci-provider',synthetic:false,kind:'hosted-check',
 check:'verify',environment:'pr',receiptId:'github/1',observedAt:'2026-12-19T02:00:00Z',status:'success'};
function evaluate(receipts=[r],environment='pr',targetSha=sha){
 return evaluateApp({evidence:{target:{repo:profile.repo,sha:targetSha,notBefore:'2026-12-19T01:00:00Z'},asOf:'2026-12-19T03:00:00Z',gates:[{id:'verify',stage:'ci',environment}],receipts}});
}
test('existing evaluator runtime emits a receipt, never permission or browser state',()=>{
 const o=evaluate(), [cookie]=o.proofCookies;
 assert.equal(cookie.nonAuthorizing,true);assert.equal(o.evidence.executionAuthorized,false);
 assert.match(cookie.proofFingerprint,/^[a-f0-9]{64}$/);
 assert.equal(cookie.subject.sha,sha);assert.equal(cookie.environment,'pr');assert.equal(cookie.check,'verify');
 assert.doesNotMatch(JSON.stringify(cookie),/github\/1|Set-Cookie|session|password/i);
});
test('incident is stable; different version and observation generate distinct proof receipts',()=>{
 const [a]=evaluate().proofCookies;
 const next='b'.repeat(40);
 const [b]=evaluate([{...r,sha:next,receiptId:'github/2'}],'pr',next).proofCookies;
 assert.equal(a.incidentFingerprint,b.incidentFingerprint);assert.notEqual(a.proofFingerprint,b.proofFingerprint);
 const [rerun]=evaluate([{...r,receiptId:'github/3'}]).proofCookies;assert.notEqual(a.proofFingerprint,rerun.proofFingerprint);
});
test('synthetic, wrong environment, and ambiguous observations cannot mint proof',()=>{
 assert.deepEqual(evaluate([{...r,synthetic:true}]).proofCookies,[]);
 assert.deepEqual(evaluate([r],'main').proofCookies,[]);
 assert.deepEqual(evaluate([r,{...r,status:'failure'}]).proofCookies,[]);
});
test('skipped receipt can be correlated but never counts as passing',()=>{
 const out=evaluate([{...r,status:'skipped'}]);
 assert.equal(out.proofCookies[0].state,'skipped');
 assert.equal(out.evidence.observedEvidenceResult,'blocked');
});
test('same check name in separate environments cannot share a proof',()=>{
 const input={target:{repo:profile.repo,sha,notBefore:'2026-12-19T01:00:00Z'},asOf:'2026-12-19T03:00:00Z',
 gates:['pr','main'].map(environment=>({id:'verify',stage:'ci',environment})),receipts:[r,{...r,environment:'main',receiptId:'github/2'}]};
 const out=evaluateApp({evidence:input});
 assert.equal(out.proofCookies.length,2);
 assert.notEqual(out.proofCookies[0].incidentFingerprint,out.proofCookies[1].incidentFingerprint);
});
