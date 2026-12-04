import { test } from 'node:test';
import { audit, previewPlan } from './incident-loop.mjs';
function assert(x,m){if(!x)throw Error(m);}
async function cases(api){
 const head="a".repeat(40),repo="owner/control",pr=7,base="b".repeat(40);
 const check=(id,name,conclusion,slug="github-actions",sha=head)=>({id,name,status:conclusion?"completed":"in_progress",conclusion,head_sha:sha,app:{slug}});
 const fixture=(checks,opts={})=>{let calls=0;return async path=>{if(path.endsWith("/pulls/7")){calls++;return {number:7,state:"open",head:{sha:calls>1&&opts.move?"c".repeat(40):head,repo:{full_name:repo},ref:"feature/x"},base:{sha:base,repo:{full_name:repo}},mergeable:opts.conflict?false:true};}if(path.includes("/check-runs?"))return {total_count:opts.total??checks.length,check_runs:checks};if(path.includes("/status?"))return {total_count:0,statuses:[]};throw Error("unexpected route");};};
 let passed=0;
 const run=async(name,fn)=>{await fn();passed++;};
 await run("security remains a hard hold",async()=>{let x=await api.audit(fixture([check(1,"GitGuardian Security Checks","failure","gitguardian")]),{repo,pr,head});assert(x.verdict==="BLOCKED"&&x.checks[0].route==="SECURITY_ADJUDICATION_REQUIRED"&&!x.authorizesMutation,"security hold");});
 await run("preview failure routes to provider evidence",async()=>{let x=await api.audit(fixture([check(2,"Workers Builds: alias","failure","cloudflare-workers-and-pages")]),{repo,pr,head});assert(x.checks[0].route==="PROVIDER_BUILD_DIAGNOSTIC","provider route");});
 await run("skipped and cancelled never count as passed",async()=>{let x=await api.audit(fixture([check(3,"a","skipped"),check(4,"b","cancelled")]),{repo,pr,head});assert(x.counts.passed===0&&x.verdict==="BLOCKED","skip/cancel");});
 await run("pending never green",async()=>{let x=await api.audit(fixture([check(5,"a",null)]),{repo,pr,head});assert(x.verdict==="PENDING","pending");});
 await run("clean observation does not authorize merge",async()=>{let x=await api.audit(fixture([check(6,"a","success")]),{repo,pr,head});assert(x.verdict==="CHECKS_OBSERVED_PASS"&&!x.authorizesMerge&&!x.authorizesMutation,"non-authorizing");});
 await run("merge conflict is blocked",async()=>{let x=await api.audit(fixture([check(6,"a","success")],{conflict:true}),{repo,pr,head});assert(x.verdict==="BLOCKED"&&x.mergeability==="CONFLICT","conflict");});
 await run("head drift invalidates receipt",async()=>{let x=await api.audit(fixture([check(6,"a","success")],{move:true}),{repo,pr,head});assert(x.verdict==="STALE"&&x.counts.passed===0,"stale");});
 await run("missing coverage is unknown",async()=>{let x=await api.audit(fixture([]),{repo,pr,head});assert(x.verdict==="UNKNOWN","empty");});
 await run("wrong check head fails closed",async()=>{let ok=false;try{await api.audit(fixture([check(6,"a","success","github-actions","d".repeat(40))]),{repo,pr,head});}catch{ok=true;}assert(ok,"wrong head");});
 await run("pagination refuses partial data",async()=>{let ok=false;try{await api.audit(fixture([check(6,"a","success")],{total:2}),{repo,pr,head});}catch{ok=true;}assert(ok,"partial");});
 await run("preview plan bound to exact branch and build",async()=>{let b={build_uuid:"12345678-1234-1234-1234-123456789abc",build_outcome:"fail",build_trigger_metadata:{commit_hash:head,branch:"feature/x",deploy_command:"npx wrangler preview"},trigger:{trigger_uuid:"87654321-4321-4321-4321-cba987654321",branch_includes:["feature/x"],deploy_command:"npx wrangler preview",root_directory:"/"}};let p=api.previewPlan({build:b,head,branch:"feature/x",worker:"alias",configPath:"workers/alias/wrangler.jsonc",config:{name:"alias"},logs:"Required Worker name missing.",logsComplete:true});assert(p?.command==="npx wrangler preview --config workers/alias/wrangler.jsonc --worker-name alias"&&!p.authorizesMutation,"preview proposal");assert(api.previewPlan({build:b,head,branch:"main",worker:"alias",configPath:"workers/alias/wrangler.jsonc",config:{name:"alias"},logs:"Required Worker name missing.",logsComplete:true})===null,"production hold");});
 return passed;
}
test('exact-head incident loop contract', async () => assert(await cases({audit,previewPlan}) === 11, 'all cases'));
