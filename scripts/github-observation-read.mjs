// Read-only GitHub evidence transport. Never retries writes or grants authority.
const ORIGIN='https://api.github.com';
const transient=new Set([502,503,504]);
export function createGithubRead({token,timeoutMs=15000,retryBudget=12,fetchImpl=globalThis.fetch,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 if(typeof token!=='string'||!token.trim())throw Error('missing_read_token');
 if(!Number.isSafeInteger(retryBudget)||retryBudget<0||retryBudget>12)throw Error('invalid_retry_budget');
 let remaining=retryBudget;
 return async path=>{
  if(typeof path!=='string'||!path.startsWith('/repos/')||Array.from(path, char => char.charCodeAt(0)).some(code => code <= 32 || code === 35 || code === 92))throw Error('invalid_github_path');
  const url=new URL(path,ORIGIN);
  if(url.origin!==ORIGIN||!url.pathname.startsWith('/repos/'))throw Error('invalid_github_path');
  for(let attempt=0;;attempt++){
   const response=await fetchImpl(url.href,{method:'GET',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:globalThis.AbortSignal.timeout(timeoutMs)});
   if(response.ok)return response.json();
   if(response.body)await response.body.cancel();
   if(!transient.has(response.status)||attempt>=2||remaining===0)throw Error('github_http_'+response.status);
   remaining--;await sleep(250*2**attempt);
  }
 };
}
