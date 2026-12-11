import { pathToFileURL } from 'node:url';

// Pre-production proof packet: named checks that must be completed/success on
// the exact authorized head before promotion.
//
// Candidate flow (authority carrier PR, AUTHORITY_PR positive) requires the
// full packet, unchanged. Exact-main dispatch (direct-founder verbal, no
// carrier) cannot carry the three live Playwright checks: they are produced
// by pull_request_target / path-filtered workflows that attach to PR heads,
// never to merge commits. For that path the packet is scoped to the checks
// main pushes actually produce, and the live Playwright substance is executed
// inside the proof itself (protected preview proof + production proof,
// both exact-head bound) instead of being pre-attached.
export const CANDIDATE_PACKET = [
  'Typecheck',
  'Lint',
  'Unit Tests',
  'CodeQL',
  'Verify exact Chief runtime with Playwright',
  'Verify live Chief capability plan with Playwright',
  'Verify live ProofMode MCP with Playwright',
  'Verify operational authority',
  'Workers Builds: chief-ai',
];

export const MAIN_PACKET = [
  'Typecheck',
  'Lint',
  'Unit Tests',
  'CodeQL',
  'Verify operational authority',
  'Workers Builds: chief-ai',
];

export function requiredPacket(authorityPr) {
  const carrier = typeof authorityPr === 'string' && /^[1-9][0-9]*$/.test(authorityPr.trim());
  return carrier ? CANDIDATE_PACKET : MAIN_PACKET;
}

export function missingPacketChecks(data, expectedSha, authorityPr) {
  if (!/^[a-f0-9]{40}$/.test(expectedSha || '')) {
    throw new Error('Invalid exact-head proof inputs');
  }
  if (!data || !Array.isArray(data.check_runs)) {
    throw new Error('Invalid check response');
  }
  return requiredPacket(authorityPr).filter((name) => !data.check_runs.some((run) => (
    run.name === name
    && run.head_sha === expectedSha
    && run.status === 'completed'
    && run.conclusion === 'success'
  )));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let raw = '';
    for await (const chunk of process.stdin) raw += chunk;
    const expectedSha = process.env.EXPECTED_HEAD_SHA;
    const missing = missingPacketChecks(JSON.parse(raw), expectedSha, process.env.AUTHORITY_PR);
    if (missing.length) {
      process.stderr.write(
        `Pre-production proof packet incomplete for ${expectedSha}: ${missing.join(', ')}\n`,
      );
      process.exitCode = 1;
    }
  } catch {
    process.stderr.write('Pre-production proof packet could not be validated.\n');
    process.exitCode = 1;
  }
}
