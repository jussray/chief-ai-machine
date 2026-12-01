import { chiefAccessHeaders } from './chief-proof-request.mjs';
import { validatePreviewOrigin } from './chief-trusted-preview-admission.mjs';
const origin=validatePreviewOrigin(process.env.PROOFMODE_BASE_URL);
const headers=chiefAccessHeaders(process.env,origin);
if(Object.keys(headers).length!==2)throw Error('Protected proof credentials missing');
const get=path=>fetch(origin+path,{headers,redirect:'manual'});
const version=await get('/version');
if(version.status!==200)throw Error('Protected version admission failed');
const v=await version.json();
if(v.sha!==process.env.EXPECTED_HEAD_SHA||v.version_id!==process.env.EXPECTED_PROVIDER_VERSION_ID||v.branch!==process.env.EXPECTED_HEAD_BRANCH)throw Error('Protected version identity mismatch');
const home=await get('/index.html');
if(home.status!==200||!(home.headers.get('content-type')||'').includes('text/html'))throw Error('Static carrier unavailable');
const fallback=await home.text();
for(const path of ['/discovery/project.json','/discovery/evidence.json','/discovery/knowledge.draft.jsonld','/.git/config','/worker/proofmode-mcp.js','/.assetsignore']){
  const r=await get(path);
  if(r.status===404||r.status===410)continue;
  if(r.status===200&&(r.headers.get('content-type')||'').includes('text/html')&&await r.text()===fallback)continue;
  throw Error('Static asset boundary not established: '+path+' HTTP '+r.status);
}
console.log('Protected static asset boundary passed');
