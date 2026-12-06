import { test } from 'node:test';
import { history } from './check-history.mjs';
function assert(b,m){if(!b)throw Error(m)}
async function cases(history){
 const repo="owner/room",head="a".repeat(40),prior="b".repeat(40),base="c".repeat(40);
 const check=(id,status="completed",conclusion="success",h=head,slug="github-actions")=>({id,status,conclusion,head_sha:h,app:{slug},name:"synthetic-name",output:{summary:"synthetic-sensitive-fixture"}});
 function fixture(o={}){let reads=0,latestReads=0;return async path=>{
 if(path.endsWith("/git/ref/heads/main"))return {ref:"refs/heads/main",object:{sha:++reads>1&&o.drift?prior:head}};
 if(path.endsWith("/pulls/7"))return {number:7,state:"open",head:{sha:head,repo:{full_name:repo}},base:{sha:base,repo:{full_name:repo}}};
 if(path.includes("/compare/"))return {status:o.nonAncestor?"diverged":"ahead",base_commit:{sha:prior},merge_base_commit:{sha:prior}};
 if(path.includes("/check-runs?")){let rows=path.includes(prior)?[check(3,"completed","failure",prior)]:path.includes("filter=latest")?[check(2,"completed",o.currentFailure?"failure":++latestReads>1&&o.checkDrift?"failure":"success",head,o.currentFailure?"gitguardian":"github-actions")]:[check(1,"completed","cancelled"),check(2,"completed",o.currentFailure?"failure":"success",head,o.currentFailure?"gitguardian":"github-actions")];if(o.wrongHead)rows=[check(9,"completed","success",prior)];return {total_count:o.partial?rows.length+1:rows.length,check_runs:rows};}
 throw Error("unexpected endpoint");};}
 let n=0;const run=async(o,verdict,opts={})=>{const x=await history(fixture(o),{repo,head,...opts});assert(x.verdict===verdict,verdict+" vs "+x.verdict);assert(!x.authorizesMerge&&!x.authorizesMutation&&!x.productionVerified,"no authority");assert(!JSON.stringify(x).includes("synthetic-sensitive-fixture"),"no raw logs");n++;return x;};
 let r=await run({},"CHECK_RUNS_OBSERVED_PASS",{prior});assert(r.counts.currentFailures===0&&r.counts.historicalFailures===1&&r.counts.priorFailures===1,"retain old failures");
 r=await run({currentFailure:true},"CURRENT_FAILURES",{pr:7});assert(r.current[0].route==="SECURITY_ADJUDICATION_REQUIRED","security hold");
 await run({drift:true},"STALE");await run({checkDrift:true},"STALE");await run({wrongHead:true},"UNKNOWN");await run({partial:true},"UNKNOWN");await run({nonAncestor:true},"UNKNOWN",{prior});await run({},"UNKNOWN",{prior:head});return n;
}
test('current and historical check evidence',async()=>assert(await cases(history)===8,'all cases'));
