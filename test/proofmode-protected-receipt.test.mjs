import {describe,it,expect} from 'vitest';
import {verifyProtectedReceipt} from '../scripts/proofmode-protected-receipt.mjs';
const head='a'.repeat(40),main='b'.repeat(40),version='1234abcd-1234-1234-1234-123456789abc';
const origin='https://1234abcd-chief-ai.mcgill-raylene.workers.dev',repo='jussray/chief-ai-machine';
const env={EXPECTED_HEAD_SHA:head,TRUSTED_EVALUATOR_SHA:main,PROOFMODE_BASE_URL:origin,GITHUB_REPOSITORY:repo,REPOSITORY_OWNER:'jussray',GITHUB_TOKEN:'fixture'};
const provider={name:'Workers Builds: chief-ai',head_sha:head,app:{id:85455},status:'completed',conclusion:'success',output:{summary:'Version ID: '+version+'\nPreview URL: '+origin}};
const receipt={name:'ProofMode protected preview receipt',head_sha:head,app:{id:15368},status:'completed',conclusion:'success',details_url:'https://github.com/'+repo+'/actions/runs/123',output:{summary:[main,head,version,origin].join('\n')}};
const run={id:123,workflow_id:456,event:'workflow_dispatch',head_branch:'main',head_sha:main,run_attempt:1,status:'completed',conclusion:'success',actor:{login:'jussray'},triggering_actor:{login:'jussray'}};
const artifact={id:789,name:'proofmode-protected-safe-'+head+'-'+version,expired:false,size_in_bytes:1024,workflow_run:{id:123}};
const fixture=(o={})=>async url=>({ok:true,json:async()=>url.includes('/check-runs?')?{check_runs:[{...provider,...o.provider},{...receipt,...o.receipt}]}:url.endsWith('/branches/main')?{commit:{sha:o.main||main}}:url.includes('/actions/workflows/')?{id:456}:url.includes('/artifacts?')?{artifacts:o.artifacts??[{...artifact,...o.artifact}]}:{...run,...o.run}});
const cases=[{artifacts:[]},{artifact:{name:'proofmode-protected-safe-other-candidate'}},{artifact:{expired:true}},{artifact:{size_in_bytes:0}},{artifact:{workflow_run:{id:999}}},{artifacts:[artifact,artifact]},{receipt:{head_sha:'c'.repeat(40)}},{receipt:{conclusion:'failure'}},{receipt:{app:{id:1}}},{receipt:{output:{summary:'forged'}}},{run:{conclusion:'failure'}},{run:{event:'pull_request_target'}},{run:{head_sha:'c'.repeat(40)}},{run:{workflow_id:999}},{run:{triggering_actor:{login:'other'}}},{run:{run_attempt:2}},{main:'c'.repeat(40)},{provider:{app:{id:1}}},{provider:{output:{summary:'Preview URL: https://evil.example'}}}];
describe('protected ProofMode receipt provenance',()=>{
  it('accepts completed founder proof on exact trusted main and provider preview',async()=>{await expect(verifyProtectedReceipt(env,fixture())).resolves.toBe(true);});
  it('rejects forged, stale, failed, unrelated or unauthorized evidence',async()=>{for(const o of cases)await expect(verifyProtectedReceipt(env,fixture(o))).rejects.toThrow();});
});
