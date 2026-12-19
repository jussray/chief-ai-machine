import {createProofCookies} from './proof-receipt.mjs';
import {readFileSync} from 'node:fs';
import {pathToFileURL,URL} from 'node:url';
import console from 'node:console';
import process from 'node:process';
import {anchorRequest,classifyRequests,evaluateEvidence,reportMaterial} from './evidence-os.mjs';
const app=JSON.parse(readFileSync(new URL('./profile.json',import.meta.url),'utf8'));
export const profile=Object.freeze(app);
export function evaluateApp(input) {
  if(input?.evidence?.target?.repo!==profile.repo) throw new TypeError('WRONG_REPOSITORY');
  const anchor=input.envelope?anchorRequest(input.envelope):null;
  const result={app:profile.label,marker:anchor?.marker??null,requests:classifyRequests(anchor?.requests??input.requests??[],{
    capabilities:input.capabilities,glossary:input.glossary
  }), evidence:evaluateEvidence(input.evidence)};
  return {...result, summary:reportMaterial(result), proofCookies:createProofCookies(result.evidence,input.evidence.gates,input.evidence.receipts)};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if(process.argv.length!==3) throw new TypeError();
    console.log(JSON.stringify(evaluateApp(JSON.parse(readFileSync(process.argv[2],'utf8'))),null,2));
  } catch {
    console.error('EVIDENCE_OS_INPUT_REJECTED');
    process.exitCode=2;
  }
}
