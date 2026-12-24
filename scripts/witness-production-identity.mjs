// In-repo production witness for Chief AI (Ray 2026-12-23: "in app for chief sol and fcr").
// IN-APP = IN-REPO: this script + its guard test live in the owning repo.
// An external cron may trigger it; a cron/memory/chat note alone is NOT implanted.
// Green merge is never proof: only a live identity read matching main counts.
// No secrets, no sign-in. Cloudflare Access wall => WITHHELD (UNKNOWN), never proof.
const SHA = /^[a-f0-9]{40}$/i;
export const DEFAULT_IDENTITY_URL = 'https://chief.jussco.company/api/chief/runtime-identity';

export function classifyWitness(httpStatus, rawBody, expectedSha) {
  if (!SHA.test(String(expectedSha ?? ''))) return { verdict: 'withheld', reason: 'invalid_expected_sha' };
  const status = Number(httpStatus);
  if (status === 301 || status === 302 || status === 303 || status === 307 || status === 308) {
    return { verdict: 'withheld', reason: 'access_or_redirect_wall_unknown' };
  }
  if (status !== 200) return { verdict: 'withheld', reason: `runtime_http_${status || 'unknown'}` };
  let body;
  try { body = JSON.parse(String(rawBody ?? '')); } catch { return { verdict: 'withheld', reason: 'runtime_non_json' }; }
  const live = body?.release_sha ?? body?.sha;
  if (!SHA.test(String(live ?? ''))) return { verdict: 'withheld', reason: 'runtime_sha_missing_or_unknown' };
  if (String(live).toLowerCase() === String(expectedSha).toLowerCase()) {
    return { verdict: 'pass', reason: 'live_matches_main', live_sha: String(live).toLowerCase() };
  }
  return { verdict: 'fail', reason: 'live_lags_main', live_sha: String(live).toLowerCase(),
    action: 'MANUAL DEPLOY STEP: deploy current main to production (Workers Builds / wrangler deploy for chief-ai), then re-run this witness. A merged/green PR alone is not proof.' };
}

export async function runWitness({ url = process.env.CHIEF_IDENTITY_URL || DEFAULT_IDENTITY_URL,
  expectedSha = process.env.EXPECTED_MAIN_SHA, fetchImpl = fetch } = {}) {
  let status = 0, text = '';
  try {
    const res = await fetchImpl(url, { redirect: 'manual', headers: { accept: 'application/json' } });
    status = res.status; text = await res.text();
  } catch { return { verdict: 'withheld', reason: 'runtime_transport_error', url }; }
  return { ...classifyWitness(status, text, expectedSha), http_status: status, url,
    expected_sha: expectedSha ?? null };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await runWitness();
  console.log(JSON.stringify(result, null, 2));
  if (result.verdict === 'fail') { console.error(`WITNESS FAIL: ${result.action}`); process.exit(1); }
  if (result.verdict !== 'pass') { console.error('WITNESS WITHHELD: live identity unreadable (UNKNOWN) - not proof.'); process.exit(2); }
  console.log('WITNESS PASS: live release_sha matches main.');
}
