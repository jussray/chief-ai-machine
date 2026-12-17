import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const fixture = '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"></head><body><h1>Browser provider fixture</h1></body></html>';
const signature = Buffer.from([137,80,78,71,13,10,26,10]);
const limit = 2 * 1024 * 1024;
export async function probe({accountId, token, fetcher = fetch}) {
  const receipt = {contract: 'juss/browser-provider-fixture@v1', scope: 'synthetic-html-only', liveSiteVerified: false, authorizesMerge: false, authorizesDeploy: false};
  const blocked = (reason, extra = {}) => ({...receipt, state: 'BLOCKED', reason, ...extra});
  if (!/^[a-f0-9]{32}$/i.test(accountId ?? '') || !token || /\s/.test(token)) return blocked('CONFIGURATION_INVALID');
  try {
    const response = await fetcher(`https://api.cloudflare.com/client/v4/accounts/${accountId}/browser-rendering/screenshot`, {
      method: 'POST', redirect: 'error', signal: globalThis.AbortSignal.timeout(30000),
      headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
      body: JSON.stringify({html: fixture, setJavaScriptEnabled: false, viewport: {width: 640, height: 480}, screenshotOptions: {type: 'png'}, gotoOptions: {timeout: 15000, waitUntil: 'domcontentloaded'}}),
    });
    if (!response.ok) { await response.body?.cancel(); return blocked('PROVIDER_HTTP_ERROR', {httpStatus: response.status}); }
    if (response.headers.get('content-type')?.split(';')[0].trim() !== 'image/png' || !response.body) { await response.body?.cancel(); return blocked('UNEXPECTED_RESPONSE'); }
    const reader = response.body.getReader(); const chunks = []; let size = 0;
    try { while (true) { const {done,value} = await reader.read(); if (done) break; size += value.byteLength; if (size > limit) {await reader.cancel(); return blocked('RESPONSE_TOO_LARGE');} chunks.push(Buffer.from(value)); } } finally {reader.releaseLock();}
    const bytes = Buffer.concat(chunks);
    if (bytes.length < 16 || !bytes.subarray(0,8).equals(signature) || bytes.toString('ascii',12,16) !== 'IHDR') return blocked('INVALID_PNG');
    return {...receipt, state: 'VERIFIED', screenshotSha256: createHash('sha256').update(bytes).digest('hex')};
  } catch { return blocked('PROVIDER_TRANSPORT_ERROR'); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await probe({accountId: process.env.CLOUDFLARE_ACCOUNT_ID, token: process.env.CLOUDFLARE_BROWSER_RENDERING_API_TOKEN});
  process.stdout.write(JSON.stringify(result) + '\n'); if (result.state !== 'VERIFIED') process.exitCode = 1;
}
