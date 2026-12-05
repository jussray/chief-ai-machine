'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {observeAnalyticsStatus,compareAnalyticsObservations}=require('./analytics-status-peer.cjs');
const envelope=(patch={})=>({contract:'analytics-control-room-status/v1',status:'BLOCKED',issues:['INCOMPLETE_WINDOW'],receipt_sha256:'a'.repeat(64),promotion_authorized:false,runtime_verified:false,ci_verified:false,...patch});
const raw=(patch)=>JSON.stringify(envelope(patch));
const roles=['chief','promptos','sol'];
for(const role of roles){
  test(`${role}: preserves blocked state without granting authority`,()=>{
    const r=observeAnalyticsStatus(raw(),role);
    assert.equal(r.state,'BLOCKED');assert.equal(r.next_gate,'RECONCILE_SOURCE');
    assert.equal(r.role,role);assert.equal(r.execution_authorized,false);assert.equal(r.publication_authorized,false);assert.equal(r.independently_verified,false);assert.equal(r.promotion_authorized,false);
    assert.ok(Object.isFrozen(r));assert.ok(Object.isFrozen(r.issues));
  });
  test(`${role}: clean status still requires independent review`,()=>{
    const r=observeAnalyticsStatus(raw({status:'REVIEW_REQUIRED',issues:[]}),role);
    assert.equal(r.next_gate,'INDEPENDENT_REVIEW');assert.equal(r.promotion_authorized,false);assert.equal(r.independently_verified,false);
  });
}
test('rejects unauthorized claims, unknown fields, oversized input and malformed status',()=>{
  for(const patch of [{promotion_authorized:true},{runtime_verified:true},{ci_verified:true},{private_metrics:1},{issues:[]},{issues:['UNKNOWN']},{issues:['MISSING_DAYS','MISSING_DAYS']}]) assert.throws(()=>observeAnalyticsStatus(raw(patch),'chief'),/ANALYTICS_STATUS_REJECTED/);
  for(const input of ['{',' '.repeat(4097),null])assert.throws(()=>observeAnalyticsStatus(input,'chief'),/ANALYTICS_STATUS_REJECTED/);
  assert.throws(()=>observeAnalyticsStatus(raw(),'other'),/ANALYTICS_STATUS_REJECTED/);
});
test('SOL detects changed evidence or changed claims; neither marker proves truth',()=>{
  const a=observeAnalyticsStatus(raw(),'sol');
  const b=observeAnalyticsStatus(raw({receipt_sha256:'b'.repeat(64)}),'sol');
  const c=observeAnalyticsStatus(raw({issues:['MISSING_DAYS']}),'sol');
  assert.equal(compareAnalyticsObservations(a,b).stale,true);
  assert.equal(compareAnalyticsObservations(a,c).stale,true);
  assert.equal(compareAnalyticsObservations(a,a).stale,false);
  assert.equal(compareAnalyticsObservations(a,a).independently_verified,false);
  assert.throws(()=>compareAnalyticsObservations(a,{...a,observation_sha256:'b'.repeat(64)}),/ANALYTICS_STATUS_REJECTED/);
});
