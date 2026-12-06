// Enrich only the existing PR-scoped history artifact; no provider mutation.
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {enrichHistoricalFailures} from './enrich-workflow-history.mjs';
import {observeWorkflowAttempts} from './observe-workflow-attempts.mjs';
const {GITHUB_REPOSITORY:repository,PR_NUMBER,EXPECTED_HEAD:head,GITHUB_TOKEN}=process.env;
const path='artifacts/ci-history-observation.json';
try{
 if(!GITHUB_TOKEN)throw Error('NO_READ_TOKEN');
 const receipt=JSON.parse(readFileSync(path,'utf8'));
 if(receipt.head!==head)throw Error('HEAD_MISMATCH');
 const read=async path=>{const r=await fetch('https://api.github.com'+path,{headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+GITHUB_TOKEN,'X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:globalThis.AbortSignal.timeout(10000)});if(!r.ok)throw Error('READ_BLOCKED');return r.json();};
 receipt.jobAttemptObservation=await enrichHistoricalFailures({receipt,repository,pr:Number(PR_NUMBER),read,observe:observeWorkflowAttempts});
 writeFileSync(path+'.enriched',JSON.stringify(receipt,null,2)+'\n');renameSync(path+'.enriched',path);
 console.log(JSON.stringify({coverage:receipt.jobAttemptObservation.coverage,authority:false}));
 // Detail coverage is separate from base coverage and is never release authority.
}catch{console.error('JOB_ATTEMPT_ENRICHMENT_BLOCKED');process.exitCode=1;}
