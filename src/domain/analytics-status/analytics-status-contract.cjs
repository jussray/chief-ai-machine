'use strict';
const keys=['contract','status','issues','receipt_sha256','promotion_authorized','runtime_verified','ci_verified'];
const allowed=new Set(['MISSING_DAYS','INCOMPLETE_WINDOW','IMPRESSION_TOTAL_MISMATCH','REACH_EXCEEDS_IMPRESSIONS','FOLLOWER_RECONCILIATION_REQUIRED','EXPORT_REJECTED']);
function evaluateAnalyticsStatus(v){
  const reject=()=>{throw new Error('ANALYTICS_STATUS_REJECTED');};
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k)))reject();
  if(v.contract!=='analytics-control-room-status/v1'||!['BLOCKED','REVIEW_REQUIRED'].includes(v.status)||typeof v.receipt_sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.receipt_sha256))reject();
  if(!Array.isArray(v.issues)||v.issues.length>allowed.size||![...v.issues].every(i=>typeof i==='string'&&allowed.has(i))||new Set(v.issues).size!==v.issues.length||(v.status==='BLOCKED')!==(v.issues.length>0))reject();
  if(v.promotion_authorized!==false||v.runtime_verified!==false||v.ci_verified!==false)reject();
  return Object.freeze({state:v.status,issues:Object.freeze([...v.issues]),receipt_sha256:v.receipt_sha256,promotion_authorized:false,runtime_verified:false,ci_verified:false});
}
function parseAnalyticsStatus(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>4096)throw new Error('ANALYTICS_STATUS_REJECTED');
  let value;
  try{value=JSON.parse(raw);}catch{throw new Error('ANALYTICS_STATUS_REJECTED');}
  return evaluateAnalyticsStatus(value);
}
module.exports={evaluateAnalyticsStatus,parseAnalyticsStatus};
