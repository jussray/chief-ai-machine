import { observe } from './provider-recovery.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
const { GITHUB_REPOSITORY:repo, GH_TOKEN:ghToken, CF_ACCOUNT_ID:account, CF_API_TOKEN:cfToken, INCIDENT_PR:pr, INCIDENT_HEAD:head, INCIDENT_CHECK_ID:checkId } = process.env;
async function request(origin,token,path,provider){
 if(!token)throw Error('Dedicated read-only token unavailable');
 const r=await fetch(origin+path,{headers:{Authorization:'Bearer '+token,Accept:'application/json',...(provider?{}:{'X-GitHub-Api-Version':'2022-11-28'})},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Provider HTTP '+r.status);
 const b=await r.json();
 if(provider){if(b.success!==true)throw Error('Provider response rejected');return b.result;}
 return b;
}
const receipt=await observe(p=>request('https://api.github.com',ghToken,p,false),p=>request('https://api.cloudflare.com/client/v4',cfToken,p,true),{repo,account,pr:Number(pr),head,checkId:Number(checkId)},v=>Buffer.from(v,'base64').toString('utf8'));
await mkdir('test-results',{recursive:true});
await writeFile('test-results/provider-recovery.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
if(!['PROVIDER_BUILD_VERIFIED','PROVIDER_BUILD_VERIFIED_TRIGGER_DRIFT','REPAIR_PROPOSED','PENDING'].includes(receipt.verdict))process.exitCode=1;
