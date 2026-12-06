import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { consumeJPromptOSReview } from './jpromptos-distribution-review.mjs';
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function packet() {
  const source={repository:'jussray/promptos',commitSha:'a'.repeat(40),proofUrl:'https://github.com/jussray/promptos/commit/'+'a'.repeat(40)};
  const authority={canPublish:false,canSchedule:false,canCreateBufferDraft:false,canMutateHubSpot:false,canCallModel:false,canUploadMedia:false,founderReviewRequired:true};
  const campaign={contract:'fcr/founder-signal-campaign@v1',evidenceClass:'USER_SUPPLIED_UNVERIFIED',source,authority};
  const channels=[{channel:'linkedin',purpose:'feedback'}],partnerDrafts=[{audience:'technical-evaluator',copy:'Review the preview'}],semanticReview={status:'UNVERIFIED',authorizing:false,evidenceClass:'CALLER_SUPPLIED_UNVERIFIED'};
  const state='HOLD_PENDING_HISTORY_AND_APPROVAL';
  const identity={contract:'fcr/jpromptos-distribution-review@v1',source,state,semanticStatus:semanticReview.status,authorizing:false,canPublish:false,campaignHash:sha(campaign),packageHash:sha({campaign,channels,partnerDrafts,semanticReview})};
  return {campaign,receipt:{...identity,reviewHash:sha(identity)},channels,partnerDrafts,semanticReview,state,requires:[],authority};
}
test('consumes review package without giving chief release authority',()=>{
  const p=packet(),r=consumeJPromptOSReview(p);
  assert.equal(r.role,'chief');assert.equal(r.sourceReviewHash,p.receipt.reviewHash);
  assert.equal(r.authorizing,false);assert.equal(r.canPublish,false);
  assert.equal(r.evidenceClass,'CALLER_SUPPLIED_UNVERIFIED');
  assert.equal(r.state,'HOLD_PENDING_HISTORY_AND_APPROVAL');
});
test('rejects tampered draft, review state or authority',()=>{
  const p=packet();p.partnerDrafts[0].copy='changed';assert.throws(()=>consumeJPromptOSReview(p),/digest/);
  const q=packet();q.state='APPROVED';assert.throws(()=>consumeJPromptOSReview(q),/state/);
  const a=packet();a.authority.canPublish=true;assert.throws(()=>consumeJPromptOSReview(a),/authority/);
});
test('rejects altered source and receipt hash',()=>{
  const p=packet();p.receipt.source={...p.receipt.source,commitSha:'b'.repeat(40)};assert.throws(()=>consumeJPromptOSReview(p),/source/);
  const q=packet();q.receipt.reviewHash='0'.repeat(64);assert.throws(()=>consumeJPromptOSReview(q),/digest/);
});
