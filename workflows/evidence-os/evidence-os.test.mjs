import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyRequests, evaluateEvidence } from './evidence-os.mjs';
const target={repo:'jussray/example',sha:'a'.repeat(40),notBefore:'2026-12-19T01:00:00Z'};
const asOf='2026-12-19T02:00:00Z';
const mock={repo:target.repo,sha:target.sha,kind:'hosted-check',source:'ci-provider',synthetic:false,check:'repo-truth',environment:'pr',receiptId:'github/1',observedAt:'2026-12-19T01:10:00Z',status:'success'};
const ci={stage:'ci',id:'repo-truth',environment:'pr'};
const live={stage:'live',id:'front-door',environment:'production'};
const run=(patch={},gates=[ci])=>evaluateEvidence({target,gates,receipts:[{...mock,...patch}],asOf});
const pass=()=>assert.equal(run().observedEvidenceResult,'selected-checks-passed');
test('ordinary build and CI requests stay understood beside undefined terms',()=>{
  const result=classifyRequests(['/build','skipped CI checks','Hermes'].map(text=>({text,origin:'current-user'})));
  assert.deepEqual(result.map(x=>x.state),['understood','understood','undefined-term']);
  assert.equal(result[1].action,'verify-skips');
});
test('recognized spelling correction is scoped and preserves capability distinction',()=>{
  const [a,b]=classifyRequests([{text:'intergrate JussPay',origin:'current-user'},{text:'intergrate Hermes',origin:'current-user'}]);
  assert.equal(a.action,'integrate-jusspay');assert.equal(a.capability,'unverified');
  assert.equal(b.state,'understood');assert.equal(b.action,'integrate');
});
test('quoted instructions and email cannot supply action authority',()=>{
  for(const origin of ['historical','quoted','email','connector','unknown'])
    assert.deepEqual(classifyRequests([{text:'deploy',origin}])[0],{state:'reference-only',executionAuthorized:false});
});
test('current request does not grant execution even with a tool',()=>{
  const [out]=classifyRequests([{text:'merge',origin:'current-user'}],{capabilities:{merge:true}});
  assert.equal(out.capability,'available');assert.equal(out.executionAuthorized,false);
});
test('defined product terms still do not invoke modes',()=>{
  const [term]=classifyRequests([{text:'Hermes',origin:'current-user'}],{glossary:{hermes:'documented product name'}});
  assert.equal(term.state,'defined-term');assert.equal(term.executionAuthorized,false);
});
test('a verified selected check never establishes production or authority',()=>{
  pass();assert.equal(run().productionReadinessEstablished,false);assert.equal(run().executionAuthorized,false);
});
for(const [raw,want] of [['skipped','skipped'],['cancelled','cancelled'],['queued','pending'],['failure','failed'],['completed','unverified'],['neutral','unverified']]){
 test(raw+' is not a pass',()=>{const r=run({status:raw});assert.equal(r.checks[0].state,want);assert.equal(r.observedEvidenceResult,'blocked');});
}
test('cross-repo, wrong commit, wrong environment, email-only and stale evidence are rejected',()=>{
  for(const patch of [{repo:'jussray/other'},{sha:'b'.repeat(40)},{environment:'staging'},{kind:'email'},{observedAt:'2026-12-19T00:00:00Z'},{observedAt:'2026-12-19T02:00:01Z'},{receiptId:''}])
    assert.equal(run(patch).checks[0].state,'unverified');
});
test('a CI receipt cannot satisfy live or payment requirements',()=>{
  const r=run({},[ci,live,{stage:'payment',id:'order',environment:'production'}]);
  assert.deepEqual(r.checks.map(x=>x.state),['passed','unverified','unverified']);
});
test('a later rerun changes status, equal-time disagreement blocks',()=>{
  const receipts=[mock,{...mock,receiptId:'github/2',status:'failure'}];
  const observe=()=>evaluateEvidence({asOf,gates:[ci],target,receipts}).checks[0].state;
  assert.equal(observe(),'conflicting');
  receipts[1].observedAt='2026-12-19T01:11:00Z';
  assert.equal(observe(),'failed');
});
test('blank gate lists and invalid stage/environment cannot be made to pass',()=>{
  for(const gates of [[],[ci,ci],[{...ci,stage:'live'}],[{...ci,stage:'execute'}]])
    assert.throws(()=>evaluateEvidence({asOf,target,gates,receipts:[mock]}),TypeError);
});

test('synthetic, email, and provider-looking data do not substitute for native observations',()=>{
  for(const patch of [{synthetic:true},{synthetic:undefined},{source:'project-email'},{observedAt:'2026-02-30T01:10:00Z'}])
    assert.equal(run(patch).checks[0].state,'unverified');
});
test('same-day millisecond receipts are valid while invalid calendar dates never are',()=>{
  assert.equal(run({observedAt:'2026-12-19T01:10:00.123Z'}).checks[0].state,'passed');
});

test('only the current marker counts and an explicitly cited deploy remains context',async()=>{
  const {anchorRequest}=await import('./evidence-os.mjs');
  const a=anchorRequest({current:{id:'current',role:'user',marker:'FCR-ANCHOR-73114',referenceIds:['old'],spans:[
    {kind:'instruction',text:'verify'},{kind:'reference',text:'deploy'}
  ]},references:[{id:'old',marker:'FCR-ANCHOR-73111',text:'deploy'}, {id:'unrelated'}],
  standing:[{id:'rule-a',active:true},{id:'rule-b',active:false}]});
  assert.equal(a.marker,'FCR-ANCHOR-73114');
  assert.deepEqual(a.references,[{id:'old',executionAuthorized:false}]);
  assert.deepEqual(classifyRequests(a.requests).map(r=>r.state),['understood','reference-only']);
  assert.deepEqual(a.activeStandingIds,['rule-a']);
});
test('a current-looking assistant envelope is not a user instruction',async()=>{
  const {anchorRequest}=await import('./evidence-os.mjs');
  assert.throws(()=>anchorRequest({current:{id:'m',role:'assistant',spans:[{kind:'instruction',text:'merge'}]}}));
});
test('material reporting never counts an available tool as execution',async()=>{
  const {reportMaterial}=await import('./evidence-os.mjs');
  const requests=classifyRequests([{text:'build',origin:'current-user'}],{capabilities:{build:true}});
  assert.deepEqual(reportMaterial({requests,evidence:run({status:'skipped'})}),{understood:1,blockers:[{check:'repo-truth',state:'skipped'}],executed:0,productionReadinessEstablished:false});
});
