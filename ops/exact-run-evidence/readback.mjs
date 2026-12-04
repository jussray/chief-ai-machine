import {evaluate} from './contract.mjs';
import {writeFile} from 'node:fs/promises';
let receipt={verdict:'UNKNOWN',reason:'unable to establish run evidence',authorizesDeployment:false};
try {
  const {GITHUB_REPOSITORY:repo,GITHUB_TOKEN:token,EXPECTED_SHA:sha,RUN_ID:id,WORKFLOW_PATH:path,SOURCE_JOBS:src,LIVE_JOBS:lv}=process.env;
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo||'')||!token||!/^\d+$/.test(id||'')||!Number.isSafeInteger(Number(id)))throw Error('invalid run scope');
  const root='https://api.github.com/repos/'+repo+'/actions/runs/'+id;
  async function read(url){const response=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('read unavailable');return response.json();}
  const run=await read(root),jobs=[];
  let complete=false,total=null;
  for(let page=1;page<=20;page++){
    const data=await read(root+'/jobs?filter=latest&per_page=100&page='+page);
    if(!Array.isArray(data.jobs)||!Number.isSafeInteger(data.total_count)||data.total_count<0||(total!==null&&total!==data.total_count))throw Error('incomplete job listing');
    total=data.total_count;jobs.push(...data.jobs);
    if(jobs.length===total){complete=true;break;}
    if(jobs.length>total||data.jobs.length===0)throw Error('incomplete job listing');
  }
  if(!complete||new Set(jobs.map(j=>j.id)).size!==jobs.length)throw Error('incomplete or duplicate listing');
  const after=await read(root);
  receipt=evaluate({run,after,jobs,expected:{id:Number(id),sha,path},source:(src||'').split(',').map(x=>x.trim()),live:(lv||'').split(',').map(x=>x.trim())});
} catch { /* unknown remains fail-closed; never emit credential or response contents */ }
await writeFile('exact-run-evidence.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
if(receipt.verdict!=='SELECTED_JOBS_PASSED')process.exitCode=1;
