'use strict';
const {createHash}=require('node:crypto');
const {parseAnalyticsStatus}=require('./analytics-status-contract.cjs');
const roles=new Set(['chief','promptos','sol']);
const reject=()=>{throw new Error('ANALYTICS_STATUS_REJECTED');};
function observeAnalyticsStatus(raw,role){
  if(!roles.has(role))reject();
  const status=parseAnalyticsStatus(raw);
  const identity={contract:'analytics-peer-observation/v1',role,state:status.state,issues:Object.freeze([...status.issues].sort()),receipt_sha256:status.receipt_sha256,next_gate:status.state==='BLOCKED'?'RECONCILE_SOURCE':'INDEPENDENT_REVIEW',independently_verified:false,promotion_authorized:false,execution_authorized:false,publication_authorized:false};
  return Object.freeze({...identity,observation_sha256:createHash('sha256').update(JSON.stringify(identity)).digest('hex')});
}
function validateObservation(v){
  if(!v||typeof v!=='object'||Array.isArray(v)||v.role!=='sol')reject();
  const expected=observeAnalyticsStatus(JSON.stringify({contract:'analytics-control-room-status/v1',status:v.state,issues:v.issues,receipt_sha256:v.receipt_sha256,promotion_authorized:false,runtime_verified:false,ci_verified:false}),'sol');
  if(Object.keys(v).length!==Object.keys(expected).length||!Object.keys(expected).every(k=>Object.hasOwn(v,k)&&JSON.stringify(v[k])===JSON.stringify(expected[k])))reject();
  return expected;
}
function compareAnalyticsObservations(previous,current){
  const a=validateObservation(previous),b=validateObservation(current);
  return Object.freeze({stale:a.observation_sha256!==b.observation_sha256,independently_verified:false,promotion_authorized:false});
}
module.exports={observeAnalyticsStatus,compareAnalyticsObservations};
