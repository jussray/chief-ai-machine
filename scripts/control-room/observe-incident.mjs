import { audit } from './incident-loop.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
const { GITHUB_REPOSITORY: repo, GH_TOKEN: token, INCIDENT_PR: number, INCIDENT_HEAD: head } = process.env;
if (!token) throw Error('Read-only GitHub token required');
const get = async path => {
 const r = await fetch('https://api.github.com'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('GitHub read failed: HTTP '+r.status);
 return r.json();
};
let receipt;
try { receipt=await audit(get,{repo,pr:Number(number),head}); }
catch { receipt={schema:'juss/control-room-incident-loop@v1',repository:repo,pullRequest:Number(number),head,verdict:'UNKNOWN',reason:'PROVIDER_READ_OR_VALIDATION_FAILED',authorizesMerge:false,authorizesMutation:false,productionVerified:false};process.exitCode=1; }
await mkdir('test-results',{recursive:true});
await writeFile('test-results/incident-loop.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
