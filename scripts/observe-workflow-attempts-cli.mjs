import {createGithubRead} from './github-observation-read.mjs';
import {observeWorkflowAttempts} from './observe-workflow-attempts.mjs';
const [repository,id,...extra]=process.argv.slice(2);
if(extra.length||!repository||!/^\d+$/.test(id||'')||!process.env.GITHUB_TOKEN){console.error('Usage: node scripts/observe-workflow-attempts-cli.mjs jussray/repository RUN_ID (configure a read-only GITHUB_TOKEN)');process.exitCode=2;}
else{try{const result=await observeWorkflowAttempts({repository,runId:Number(id),read:createGithubRead({token:process.env.GITHUB_TOKEN,timeoutMs:15000})});console.log(JSON.stringify(result,null,2));if(!result.complete)process.exitCode=1;}catch{console.error('Observation blocked');process.exitCode=1;}}
