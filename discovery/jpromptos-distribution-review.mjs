import process from 'node:process';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ROLE = 'chief';
const HASH = /^[a-f0-9]{64}$/;
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const fail = reason => { throw new Error('JPROMPTOS_REVIEW_REJECTED: '+reason); };
const noAuthority = a => object(a) && ['canPublish','canSchedule','canCreateBufferDraft','canMutateHubSpot','canCallModel','canUploadMedia'].every(k=>a[k]===false) && a.founderReviewRequired===true;
const states = ['HOLD_PENDING_HISTORY_AND_APPROVAL','HOLD_REPETITIVE_ANGLE','HOLD_REPUTATION_REVIEW','HOLD_SEMANTIC_CANDIDATE'];
/** Integrity and lineage only. An unsigned digest does not authenticate FCR or verify claims. */
export function consumeJPromptOSReview(packet) {
  if (!object(packet) || !object(packet.receipt) || !object(packet.campaign) || !object(packet.semanticReview)) fail('packet shape');
  const {receipt:r,campaign,channels,partnerDrafts,semanticReview,state,authority}=packet;
  if (!noAuthority(authority) || !noAuthority(campaign.authority) || r.authorizing!==false || r.canPublish!==false || semanticReview.authorizing!==false) fail('authority');
  if (r.contract!=='fcr/jpromptos-distribution-review@v1' || campaign.contract!=='fcr/founder-signal-campaign@v1' || campaign.evidenceClass!=='USER_SUPPLIED_UNVERIFIED' || semanticReview.evidenceClass!=='CALLER_SUPPLIED_UNVERIFIED') fail('contract');
  if (!states.includes(state) || state!==r.state || !['UNVERIFIED','ADVISORY_MATCH','ADVISORY_NO_MATCH'].includes(r.semanticStatus) || r.semanticStatus!==semanticReview.status) fail('state');
  if (r.semanticStatus==='ADVISORY_MATCH' && state==='HOLD_PENDING_HISTORY_AND_APPROVAL') fail('semantic hold state');
  const s=r.source;
  if (!object(s) || Object.keys(s).length!==3 || !/^jussray\/[A-Za-z0-9_.-]+$/.test(s.repository) || !/^[a-f0-9]{40}$/.test(s.commitSha) || typeof s.proofUrl!=='string' || !s.proofUrl.startsWith('https://github.com/'+s.repository+'/') || JSON.stringify(s)!==JSON.stringify(campaign.source)) fail('source');
  if (!Array.isArray(channels) || !Array.isArray(partnerDrafts)) fail('package shape');
  if (!HASH.test(r.campaignHash) || r.campaignHash!==sha(campaign) || !HASH.test(r.packageHash) || r.packageHash!==sha({campaign,channels,partnerDrafts,semanticReview})) fail('package digest');
  const identity={contract:r.contract,source:s,state:r.state,semanticStatus:r.semanticStatus,authorizing:false,canPublish:false,campaignHash:r.campaignHash,packageHash:r.packageHash};
  if (Object.keys(r).length!==9 || !HASH.test(r.reviewHash) || r.reviewHash!==sha(identity)) fail('receipt digest');
  const result={contract:'juss/jpromptos-review-consumer@v1',role:ROLE,sourceReviewHash:r.reviewHash,sourceCommitSha:s.commitSha,state,
    evidenceClass:'CALLER_SUPPLIED_UNVERIFIED',sourceAuthenticityVerified:false,authorizing:false,canPublish:false,
    nextGate:'Assess distribution fit and prepare founder-review recommendations'};
  return {...result,continuityHash:sha(result)};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { const input=readFileSync(0,'utf8');if (Buffer.byteLength(input)>1024*1024) fail('input too large');
    console.log(JSON.stringify(consumeJPromptOSReview(JSON.parse(input)),null,2)); }
  catch(error) { console.error(error instanceof Error?error.message:'invalid review');process.exitCode=1; }
}
