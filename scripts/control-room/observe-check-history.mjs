import { history } from './check-history.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
const { GITHUB_REPOSITORY:repo, GH_TOKEN:token, HISTORY_HEAD:head, HISTORY_PR:pr, HISTORY_PRIOR:prior }=process.env;
const get=async path=>{
 if(!token)throw Error('Read-only GitHub token required');
 const r=await fetch('https://api.github.com'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('GitHub HTTP '+r.status);
 return r.json();
};
const receipt=await history(get,{repo,head,pr:pr?Number(pr):0,prior:prior||null});
await mkdir('test-results',{recursive:true});
await writeFile('test-results/check-history.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
if(['UNKNOWN','STALE','CURRENT_FAILURES'].includes(receipt.verdict))process.exitCode=1;
