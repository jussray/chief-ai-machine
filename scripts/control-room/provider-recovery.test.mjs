import { test } from 'node:test';
import { observe } from './provider-recovery.mjs';
function assert(ok,msg){if(!ok)throw Error(msg)}
async function tests(observe){
 const repo="owner/room",head="a".repeat(40),base="b".repeat(40),account="c".repeat(32),branch="feature/repair",worker="alias",id=8,uuid="12345678-1234-1234-1234-123456789abc",trigger="87654321-4321-4321-4321-cba987654321";
 function fixture(o={}){
  let prReads=0;
  const p=async()=>({number:7,state:"open",head:{sha:++prReads>1&&o.stale?"d".repeat(40):head,ref:branch,repo:{full_name:repo}},base:{sha:base,repo:{full_name:repo}}});
  const check={id,head_sha:head,name:"Workers Builds: alias",app:{slug:"cloudflare-workers-and-pages"},status:"completed",conclusion:o.failed?"failure":"success",details_url:o.badUrl?"https://example.test/builds/"+uuid:`https://dash.cloudflare.com/${account}/workers/services/view/${worker}/production/previews/feature-repair/builds/${uuid}`};
  const command=o.failed?"npx wrangler preview":"npx wrangler preview --config workers/alias/wrangler.jsonc";
  const build={build_uuid:uuid,status:"stopped",build_outcome:o.failed?"fail":"success",build_trigger_metadata:{commit_hash:o.wrongHead?"e".repeat(40):head,branch,repo_name:o.wrongRepo?"different":"room",provider_account_name:"owner",provider_type:"github",deploy_command:command,root_directory:"/"},trigger:{trigger_uuid:trigger,branch_includes:[branch],branch_excludes:[],root_directory:"/",deploy_command:o.drift?"npx wrangler deploy":command,repo_connection:{repo_name:"room",provider_account_name:"owner",provider_type:"github"}}};
  const gh=async path=>{if(path.endsWith("/pulls/7"))return p();if(path.endsWith("/check-runs/8"))return check;if(path.includes("/contents/"))return {encoding:"base64",content:"eyJuYW1lIjoiYWxpYXMifQ=="};throw Error("unexpected GitHub path");};
  const cf=async path=>{if(path.includes("/logs"))return {lines:[[0,"Required Worker name missing."],[1,"synthetic-sensitive-fixture"]],truncated:!!o.truncated,cursor:o.truncated?"same":null};if(path.endsWith(uuid))return build;throw Error("unexpected provider path");};
  return {gh,cf,subject:{repo,head,pr:7,checkId:id,account},decode:s=>s==="eyJuYW1lIjoiYWxpYXMifQ=="?'{"name":"alias"}':""};
 }
 let count=0;const run=async(o,expected)=>{const f=fixture(o);const r=await observe(f.gh,f.cf,f.subject,f.decode);assert(r.verdict===expected,`${expected}: ${r.verdict} (${r.reason})`);assert(r.authorizesMutation===false&&r.productionVerified===false,"non-authorizing");assert(!JSON.stringify(r).includes("synthetic-sensitive-fixture"),"no raw logs");count++;return r;};
 await run({},"PROVIDER_BUILD_VERIFIED");
 const p=await run({failed:true},"REPAIR_PROPOSED");assert(p.proposal?.command==="npx wrangler preview --config workers/alias/wrangler.jsonc --worker-name alias","exact command");
 await run({badUrl:true},"UNKNOWN");await run({wrongHead:true},"STALE");await run({wrongRepo:true},"UNKNOWN");await run({stale:true},"STALE");await run({failed:true,truncated:true},"BLOCKED");await run({drift:true},"PROVIDER_BUILD_VERIFIED_TRIGGER_DRIFT");return count;
}
test('provider recovery exact-head contract',async()=>assert(await tests(observe)===8,'all cases'));
