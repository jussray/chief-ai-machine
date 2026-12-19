import {test} from 'node:test';
import assert from 'node:assert/strict';
import {profile,evaluateApp} from './adapter.mjs';
const target={repo:profile.repo,sha:profile.base,notBefore:'2026-12-19T02:00:00Z'};
const sample={evidence:{target,gates:[{stage:'ci',environment:'pr',id:'required'}],receipts:[],asOf:'2026-12-19T02:30:00Z'}};
test('profile is bound to its own repository and exact source base',()=>{
  assert.match(profile.base,/^[0-9a-f]{40}$/);
  assert.equal(evaluateApp(sample).evidence.observedEvidenceResult,'blocked');
  assert.throws(()=>evaluateApp({...sample,evidence:{...sample.evidence,target:{...target,repo:'other/project'}}}),/WRONG_REPOSITORY/);
});
test('profile may understand deploy but cannot authorize it',()=>{
  const r=evaluateApp({...sample,requests:[{origin:'current-user',text:'deploy'}],capabilities:{deploy:true}});
  assert.equal(r.requests[0].action,'deploy');
  assert.equal(r.requests[0].executionAuthorized,false);
  assert.equal(r.evidence.productionReadinessEstablished,false);
});
