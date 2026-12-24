import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { witnessChiefProduction } from '../scripts/chief-active-readonly-witness.mjs';

const sha='a'.repeat(40), id='12345678-1234-1234-1234-123456789abc';
const origin='https://chief.foundercontrolroom.org', repo='jussray/chief-ai-machine';
const githubMain='https://api.github.com/repos/'+repo+'/git/ref/heads/main';
const githubChecks='https://api.github.com/repos/'+repo+'/commits/'+sha+'/check-runs?per_page=100';
const env={GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:repo,GITHUB_ACTOR:'jussray',GITHUB_TRIGGERING_ACTOR:'jussray',GITHUB_RUN_ATTEMPT:'1',EXPECTED_HEAD_SHA:sha,GITHUB_SHA:sha,GH_TOKEN:'synthetic-gh',CLOUDFLARE_ACCESS_CLIENT_ID:'synthetic-id',CLOUDFLARE_ACCESS_CLIENT_SECRET:'synthetic-secret'};
function fixture(over={}) {
 const calls=[];let mainReads=0,versionReads=0;
 const fetchImpl=async(url,opts)=>{
  calls.push({url,opts});
  if(url===githubMain||url===githubChecks){
   assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer synthetic-gh');
   assert.ok(!('CF-Access-Client-Id' in opts.headers));
   if(url===githubMain){mainReads++;return Response.json({ref:'refs/heads/main',object:{sha:over.mainDrift&&mainReads===2?'b'.repeat(40):sha}})}
   return Response.json({total_count:over.total??1,check_runs:[{name:'Workers Builds: chief-ai',head_sha:sha,app:{id:over.app??85455},status:'completed',conclusion:'success',output:{summary:'Version ID: '+id}}]});
  }
  assert.ok(url===origin+'/version'||url===origin+'/mcp');
  if(!opts.headers){assert.equal(url,origin+'/version');assert.equal(opts.redirect,'manual');return new Response('anonymous',{status:over.anon??403});}
  assert.equal(opts.redirect,'error');assert.equal(opts.headers['CF-Access-Client-Id'],'synthetic-id');assert.equal(opts.headers['CF-Access-Client-Secret'],'synthetic-secret');assert.ok(!('Authorization' in opts.headers));
  if(url.endsWith('/version')){
   versionReads++;return Response.json({ok:true,sha,version_id:over.wrongVersion||over.versionDrift&&versionReads===2?'22345678-1234-1234-1234-123456789abc':id});
  }
  const body=JSON.parse(opts.body);assert.equal(opts.method,'POST');
  let result;
  if(body.method==='initialize')result={protocolVersion:'2025-06-18',serverInfo:{name:'proofmode'},capabilities:{tools:{listChanged:false}}};
  if(body.method==='tools/list')result={tools:['audit_repository','customer_start','lookup_dependency_docs'].map(name=>({name,annotations:{readOnlyHint:true,destructiveHint:Boolean(over.destructive&&name==='audit_repository')},inputSchema:{required:name==='audit_repository'?['owner','repo']:[],properties:{}}}))};
  if(body.method==='tools/call'){
   assert.deepEqual(body.params,{name:'audit_repository',arguments:{owner:'jussray',repo:'chief-ai-machine',ref:sha}});
   result={isError:false,structuredContent:{repository:repo,headSha:over.auditMismatch?'b'.repeat(40):sha,layers:[{layer:'verified',state:'not_proven'}]}};
  }
  return Response.json({jsonrpc:'2.0',id:body.id,result});
 };
 return{calls,fetchImpl};
}
test('exact trusted build, denied anonymous access, protected read-only tools and live identity before/after',async()=>{
 const {fetchImpl,calls}=fixture();
 const r=await witnessChiefProduction(env,fetchImpl);
 assert.deepEqual(r,{schema:'chief-active-readonly-witness/v1',status:'observed',expectedHeadSha:sha,providerVersionId:id,anonymousAccessDenied:true,runtimeIdentityMatched:true,readonlyToolsVerified:true,publicAuditMatched:true,executionAuthorized:false,providerInference:false});
 assert.equal(calls.length,9);assert.equal(calls.filter(x=>x.opts.method==='POST').length,3);assert.doesNotMatch(JSON.stringify(r),/synthetic/);
});
test('wrong actor, ref, attempt, head or missing credential blocks before any calls',async()=>{
 for(const o of [{GITHUB_ACTOR:'other'},{GITHUB_TRIGGERING_ACTOR:'other'},{GITHUB_REF:'refs/heads/else'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_SHA:'b'.repeat(40)},{CLOUDFLARE_ACCESS_CLIENT_SECRET:''}]){
 const f=fixture();await assert.rejects(witnessChiefProduction({...env,...o},f.fetchImpl),/WITNESS_(AUTHORITY_REJECTED|CREDENTIALS_REQUIRED)/);assert.equal(f.calls.length,0);
 }
});
test('untrusted provider check and incomplete pagination block before touching runtime',async()=>{
 for(const o of [{app:1},{total:101}]){
 const f=fixture(o);await assert.rejects(witnessChiefProduction(env,f.fetchImpl),/WITNESS_(PROVIDER_BUILD_UNVERIFIED|CHECK_COVERAGE_INCOMPLETE)/);assert.equal(f.calls.length,2);
 }
});
test('anonymous open route and mismatched active version stop before any MCP request',async()=>{
 for(const o of [{anon:200},{wrongVersion:true}]){
 const f=fixture(o);await assert.rejects(witnessChiefProduction(env,f.fetchImpl),/WITNESS_(ACCESS_BOUNDARY_UNVERIFIED|RUNTIME_IDENTITY_MISMATCH)/);assert.equal(f.calls.filter(x=>x.opts.method==='POST').length,0);
 }
});
test('destructive tool listing blocks before tools/call',async()=>{const f=fixture({destructive:true});await assert.rejects(witnessChiefProduction(env,f.fetchImpl),/WITNESS_TOOL_BOUNDARY_REJECTED/);assert.equal(f.calls.filter(x=>x.opts.method==='POST').length,2);});
test('wrong audit, post-audit deployment drift or main drift never emits receipt',async()=>{
 for(const o of [{auditMismatch:true},{versionDrift:true},{mainDrift:true}]){
 const f=fixture(o);await assert.rejects(witnessChiefProduction(env,f.fetchImpl),/WITNESS_(AUDIT_UNVERIFIED|RUNTIME_IDENTITY_MISMATCH|MAIN_DRIFT)/);
 }
});
test('workflow keeps credentials exclusively in manual protected job; no deploy, approval mutation or inference',()=>{
 const w=readFileSync(new URL('../.github/workflows/proofmode-readonly-witness.yml',import.meta.url),'utf8');const [contract,active]=w.split('  active-readonly:');
 assert.match(contract,/pull_request:/);assert.match(contract,/node --test test\/chief-active-readonly-witness.node.mjs/);
 assert.doesNotMatch(contract,/secrets\./);assert.match(active,/github.event_name == 'workflow_dispatch'/);
 assert.match(active,/name: Cloudflare Production/);assert.match(active,/checks: read/);assert.match(active,/github.triggering_actor == github.repository_owner/);
 assert.doesNotMatch(w,/deployments: write|issues: write|actions: write|npx wrangler|CLOUDFLARE_API_TOKEN|authorize_production|proofmode-production-authority\.mjs|model inference/i);
});

test('fixture rejects deceptive GitHub URLs and unapproved repository paths',async()=>{
 const {fetchImpl}=fixture();
 const options={method:'GET',redirect:'error',headers:{Authorization:'Bearer synthetic-gh'}};
 for(const url of [
  'https://api.github.com.example.invalid/repos/'+repo+'/git/ref/heads/main',
  'https://example.invalid/api.github.com/repos/'+repo+'/git/ref/heads/main',
  'https://api.github.com@example.invalid/repos/'+repo+'/git/ref/heads/main',
  'http://api.github.com/repos/'+repo+'/git/ref/heads/main',
  'https://api.github.com/repos/another/repo/git/ref/heads/main',
  'https://api.github.com/repos/'+repo+'/git/ref/heads/main?unexpected=true',
 ]) await assert.rejects(fetchImpl(url,options),{code:'ERR_ASSERTION'});
});
