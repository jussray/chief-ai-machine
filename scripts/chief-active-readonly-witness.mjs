import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { TextDecoder } from 'node:util';
import { selectTrustedChiefVersion } from './validate-chief-preview.mjs';
import { chiefAccessHeaders } from './chief-proof-request.mjs';

const ORIGIN = 'https://chief.foundercontrolroom.org';
const REPO = 'jussray/chief-ai-machine';
const SHA = /^[a-f0-9]{40}$/;
const VERSION = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const MAX = 2 * 1024 * 1024;
const fail = code => { throw new Error(code); };

function context(env) {
  if (env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_REF !== 'refs/heads/main'
      || env.GITHUB_REPOSITORY !== REPO || env.GITHUB_ACTOR !== 'jussray'
      || env.GITHUB_TRIGGERING_ACTOR !== 'jussray' || env.GITHUB_RUN_ATTEMPT !== '1'
      || !SHA.test(env.EXPECTED_HEAD_SHA || '') || env.GITHUB_SHA !== env.EXPECTED_HEAD_SHA) fail('WITNESS_AUTHORITY_REJECTED');
  for (const name of ['GH_TOKEN', 'CLOUDFLARE_ACCESS_CLIENT_ID', 'CLOUDFLARE_ACCESS_CLIENT_SECRET']) {
    if (typeof env[name] !== 'string' || !/^[!-~]+$/.test(env[name])) fail('WITNESS_CREDENTIALS_REQUIRED');
  }
  return env.EXPECTED_HEAD_SHA;
}

async function request(fetchImpl, url, init) {
  try {
    return await fetchImpl(url, { ...init, redirect: 'error', signal: globalThis.AbortSignal.timeout(15000) });
  } catch { fail('WITNESS_TRANSPORT_FAILED'); }
}
async function getJson(response) {
  if (response.status !== 200 || response.redirected || !response.body) fail('WITNESS_HTTP_DENIED');
  const reader = response.body.getReader();
  let bytes = 0, raw = '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX) { await reader.cancel(); fail('WITNESS_RESPONSE_TOO_LARGE'); }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    return JSON.parse(raw);
  } catch { fail('WITNESS_RESPONSE_INVALID'); }
  finally { reader.releaseLock(); }
}

export async function witnessChiefProduction(env, fetchImpl = fetch) {
  const expected = context(env);
  const ghHeaders = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + env.GH_TOKEN };
  const access = chiefAccessHeaders(env, ORIGIN);
  const github = async path => getJson(await request(fetchImpl, 'https://api.github.com/repos/' + REPO + path, { method: 'GET', headers: ghHeaders }));
  const main = async () => {
    const result = await github('/git/ref/heads/main');
    if (result.ref !== 'refs/heads/main' || result.object?.sha !== expected) fail('WITNESS_MAIN_DRIFT');
  };
  await main();
  const checks = await github('/commits/' + expected + '/check-runs?per_page=100');
  if (!Number.isSafeInteger(checks.total_count) || checks.total_count !== checks.check_runs?.length || checks.total_count > 100) fail('WITNESS_CHECK_COVERAGE_INCOMPLETE');
  let version;
  try { version = selectTrustedChiefVersion(checks, expected, 85455); }
  catch { fail('WITNESS_PROVIDER_BUILD_UNVERIFIED'); }
  // No credential is sent on the anonymous probe. Redirects must not be followed.
  let anonymous;
  try { anonymous = await fetchImpl(ORIGIN + '/version', { method: 'GET', redirect: 'manual', signal: globalThis.AbortSignal.timeout(15000) }); }
  catch { fail('WITNESS_TRANSPORT_FAILED'); }
  if (![301,302,303,307,308,401,403].includes(anonymous.status) || anonymous.redirected) fail('WITNESS_ACCESS_BOUNDARY_UNVERIFIED');
  try { await anonymous.body?.cancel(); } catch { /* best-effort disposal */ }

  const identity = async () => {
    const body = await getJson(await request(fetchImpl, ORIGIN + '/version', { method: 'GET', headers: access }));
    if (body.ok !== true || body.sha !== expected || !VERSION.test(body.version_id || '') || body.version_id.toLowerCase() !== version) fail('WITNESS_RUNTIME_IDENTITY_MISMATCH');
  };
  const mcp = async (id, method, params) => {
    const body = await getJson(await request(fetchImpl, ORIGIN + '/mcp', { method: 'POST',
      headers: { ...access, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-06-18' },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) }));
    if (body.jsonrpc !== '2.0' || body.id !== id || body.error || !body.result) fail('WITNESS_MCP_INVALID');
    return body.result;
  };
  await identity();
  const init = await mcp(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'chief-readonly-witness', version: '1.0.0' } });
  if (init.protocolVersion !== '2025-06-18' || init.serverInfo?.name !== 'proofmode' || init.capabilities?.tools?.listChanged !== false) fail('WITNESS_MCP_IDENTITY_MISMATCH');
  const listed = await mcp(2, 'tools/list', {});
  if (!Array.isArray(listed.tools) || listed.tools.map(t => t.name).sort().join(',') !== 'audit_repository,customer_start,lookup_dependency_docs'
      || !listed.tools.every(t => t.annotations?.readOnlyHint === true && t.annotations?.destructiveHint === false && !Object.hasOwn(t.inputSchema?.properties ?? {}, 'token'))) fail('WITNESS_TOOL_BOUNDARY_REJECTED');
  const audit = listed.tools.find(t => t.name === 'audit_repository');
  if (JSON.stringify(audit.inputSchema?.required) !== JSON.stringify(['owner', 'repo'])) fail('WITNESS_TOOL_BOUNDARY_REJECTED');
  // Exactly one public read-only repository audit. Never call the other tools,
  // account actions, arbitrary repositories, provider APIs or model inference.
  const result = await mcp(3, 'tools/call', { name: 'audit_repository', arguments: { owner: 'jussray', repo: 'chief-ai-machine', ref: expected } });
  const report = result.structuredContent;
  if (result.isError !== false || report?.repository !== REPO || report.headSha !== expected
      || !Array.isArray(report.layers) || report.layers.find(l => l.layer === 'verified')?.state !== 'not_proven') fail('WITNESS_AUDIT_UNVERIFIED');
  await identity();
  await main();
  return { schema: 'chief-active-readonly-witness/v1', status: 'observed', expectedHeadSha: expected,
    providerVersionId: version, anonymousAccessDenied: true, runtimeIdentityMatched: true,
    readonlyToolsVerified: true, publicAuditMatched: true, executionAuthorized: false, providerInference: false };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const receipt = await witnessChiefProduction(process.env);
    writeFileSync('chief-active-readonly-receipt.json', JSON.stringify(receipt, null, 2) + '\n');
  } catch {
    // Do not serialize transport exceptions, provider bodies, access headers or credentials.
    process.stderr.write('Chief read-only production witness blocked; no success receipt emitted.\n');
    process.exitCode = 1;
  }
}
