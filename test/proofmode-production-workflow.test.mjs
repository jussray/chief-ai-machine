import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assertAuthoritySnapshot, assertBridgeActivation, BRIDGE_WORKFLOW_PATH } from '../scripts/proofmode-production-authority.mjs';

const workflow = readFileSync(
  new URL('../.github/workflows/proofmode-production-playwright.yml', import.meta.url),
  'utf8',
);
const bridge = readFileSync(
  new URL('../.github/workflows/proofmode-production-authority-bridge.yml', import.meta.url),
  'utf8',
);
const authorityScript = readFileSync(
  new URL('../scripts/proofmode-production-authority.mjs', import.meta.url),
  'utf8',
);

describe('ProofMode production governance workflow', () => {
  it('keeps production mutation founder-dispatched and exact-head bound', () => {
    expect(workflow).toContain('workflow_dispatch:');
    expect(workflow).toContain('expected_sha:');
    expect(workflow).toContain('authority_pr:');
    expect(workflow).toContain('authority_receipt:');
    expect(workflow).toContain('activation_run_id:');
    expect(workflow).toContain('authorize_production:');
    expect(workflow).not.toContain('pull_request:');
    expect(workflow).toContain('test "$EXPECTED_HEAD_SHA" = "$GITHUB_SHA"');
    expect(workflow).toContain("if: github.event_name == 'workflow_dispatch'");
  });

  it('binds authority to a durable exact-head GitHub review receipt', () => {
    expect(workflow).toContain('proofmode-production-authority.mjs validate');
    expect(authorityScript).toContain('review.commit_id !== expectedSha');
    expect(authorityScript).toContain("review.author_association !== 'OWNER'");
    expect(authorityScript).toContain('Authority receipt is not founder-authored');
    expect(authorityScript).toContain('Authority PR head moved');
    expect(authorityScript).toContain(
      'PRODUCTION_ACTION_AUTHORIZED / EXACT_HEAD_BOUND / ONE_SHOT / MERGE_HOLD.',
    );
  });

  it('authenticates a workflow-to-workflow dispatch through exact founder bridge run metadata', () => {
    expect(bridge).toContain('activation_run_id: process.env.ACTIVATION_RUN_ID');
    expect(workflow).toContain("ACTIVATION_RUN_ID: ${{ github.event_name == 'workflow_dispatch' && inputs.activation_run_id || '' }}");
    expect(authorityScript).toContain("activation.path !== BRIDGE_WORKFLOW_PATH");
    expect(authorityScript).toContain("['pull_request', 'pull_request_review'].includes(activation.event)");
    expect(authorityScript).toContain('activation.actor?.login !== repositoryOwner');
    expect(authorityScript).toContain('activation.triggering_actor?.login !== repositoryOwner');
    expect(authorityScript).toContain('activation.head_sha !== expectedSha');
    expect(authorityScript).toContain("authenticatedBy: directFounder ? 'direct-founder' : 'founder-bridge'");
  });

  it('rejects reruns and brand-new dispatch replay of the same authority receipt', () => {
    expect(authorityScript).toContain("runAttempt !== '1'");
    expect(authorityScript).toContain('Authority receipt has already been consumed');
    expect(authorityScript).toContain('proofmode-production-authority-consumed:v1');
    expect(workflow).toContain('finalize-authority:');
    expect(workflow).toContain('Consume attempted one-shot authority');
    expect(workflow).not.toContain('Consume founder authority before production mutation');
    expect(workflow).toContain('cancel-in-progress: false');
    expect(workflow).toContain('inputs.authority_receipt');
  });

  it('never cancels an in-flight production mutation to start a newer proof', () => {
    expect(workflow).toContain('cancel-in-progress: false');
    expect(workflow).not.toContain('cancel-in-progress: true');
  });

  it('requires the exact-head pre-production proof packet before promotion', () => {
    const packetScript = readFileSync(
      new URL('../scripts/validate-proof-packet.mjs', import.meta.url),
      'utf8',
    );
    expect(workflow).toContain('Require exact-head pre-production proof packet');
    expect(workflow).toContain('node scripts/validate-proof-packet.mjs');
    for (const name of [
      'Typecheck',
      'Lint',
      'Unit Tests',
      'CodeQL',
      'Verify exact Chief runtime with Playwright',
      'Verify live Chief capability plan with Playwright',
      'Verify live ProofMode MCP with Playwright',
      'Verify operational authority',
      'Workers Builds: chief-ai',
    ]) {
      expect(packetScript).toContain(`'${name}'`);
    }
    expect(packetScript).toContain('run.head_sha === expectedSha');
    expect(packetScript).toContain("run.status === 'completed'");
    expect(packetScript).toContain("run.conclusion === 'success'");
  });

  it('targets the real production surface, not the disabled workers.dev host', () => {
    expect(workflow).toContain('PROOFMODE_BASE_URL: https://chief.foundercontrolroom.org');
    expect(workflow).not.toContain('PROOFMODE_BASE_URL: https://chief-ai.mcgill-raylene.workers.dev');
  });

  it('materializes both required deployment environments only through live proof', () => {
    expect(workflow).toContain('name: proofmode-access-admin');
    expect(workflow).toContain('name: Cloudflare Production');
    expect(workflow).toContain('Verify protected preview serves exact head');
    expect(workflow).toContain('Wait for production runtime to serve exact head');
    expect(workflow).toContain('Verify production ProofMode MCP with Playwright');
  });

  it('classifies Access redirects before checking runtime identity', () => {
    expect(workflow).toContain("--write-out '%{http_code}'");
    expect(workflow).toContain(
      'Protected preview returned HTTP %s redirect; Cloudflare Access service-token policy/binding did not grant direct access',
    );
    expect(workflow).toContain('Protected preview returned HTTP 200 but /version exposed no release sha');
    expect(workflow).toContain('Protected preview release sha mismatch');
  });

  it('consumes one-shot authority after every attempted dispatched execution', () => {
    expect(workflow).toContain('finalize-authority:');
    expect(workflow).toContain('needs: [protected-access, verify]');
    expect(workflow).toContain("if: always() && github.event_name == 'workflow_dispatch'");
    expect(workflow).toContain('Consume attempted one-shot authority');
    expect(workflow).toContain('issues: write');
    expect(workflow).toContain('node scripts/proofmode-production-authority.mjs consume');
  });

  it('promotes the exact prebuilt Cloudflare version instead of rebuilding or weakening governance', () => {
    const previewScript = readFileSync(
      new URL('../scripts/validate-chief-preview.mjs', import.meta.url),
      'utf8',
    );
    expect(previewScript).toContain("'Workers Builds: chief-ai'");
    // The parser authenticates provider app, exact head and preview-Version-ID
    // consistency, rather than trusting a free-form summary substring.
    expect(workflow).toContain('node scripts/validate-chief-preview.mjs version');
    expect(workflow).toContain("CLOUDFLARE_CHECK_APP_ID: '85455'");
    expect(workflow).toContain('No trusted Cloudflare Version ID for exact head');
    expect(workflow).toContain('CLOUDFLARE_VERSION_ID');
    expect(workflow).toContain('npx wrangler versions deploy');
    expect(workflow).toContain('$CLOUDFLARE_VERSION_ID@100%');
    expect(workflow).toContain('--name chief-ai');
    expect(workflow).toContain('CLOUDFLARE_API_TOKEN');
    expect(workflow).toContain('CLOUDFLARE_ACCOUNT_ID');
    expect(workflow).not.toContain('/rulesets/');
    expect(workflow).not.toContain('bypass');
  });

  it('requires protected Access proof before founder-dispatched production proof', () => {
    expect(workflow).toContain('needs: [protected-access]');
    expect(workflow).toContain("needs.protected-access.result == 'success'");
    expect(workflow).toContain('CF-Access-Client-Id');
    expect(workflow).toContain('CF-Access-Client-Secret');
    expect(workflow).toContain('npx playwright test --config=playwright.proofmode-access.config.mjs');
    expect(workflow).toContain('npx playwright test --config=playwright.proofmode-production.config.mjs');
  });

  it('adds a founder-only PR bridge that can dispatch through GitHub without weakening the production gate', () => {
    expect(bridge).toMatch(/pull_request_review:\s*types:\s*- submitted/);
    expect(bridge).not.toMatch(/^\s*- ready_for_review\s*$/m);
    expect(bridge).toContain('github.event.review.user.login == github.repository_owner');
    expect(bridge).toContain('github.event.review.commit_id == github.event.pull_request.head.sha');
    expect(bridge).toContain('github.actor == github.repository_owner');
    expect(bridge).toContain('github.triggering_actor == github.repository_owner');
    expect(bridge).toContain('github.event.pull_request.user.login == github.repository_owner');
    expect(bridge).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    expect(bridge).toContain('proofmode-production-authority.mjs discover');
    expect(bridge).toContain('/actions/workflows/proofmode-production-playwright.yml/dispatches');
    expect(bridge).toContain('authorize_production: true');
    expect(bridge).toContain('cancel-in-progress: true');
  });
});

describe('review activation behavior', () => {
  const env = { ACTIVATION_RUN_ID: '123', REPOSITORY_OWNER: 'owner', GITHUB_REPOSITORY: 'owner/repo' };
  const expectedSha = 'a'.repeat(40);
  const activation = {
    id: 123, path: BRIDGE_WORKFLOW_PATH, event: 'pull_request_review',
    status: 'completed', run_attempt: 1, actor: { login: 'owner' },
    triggering_actor: { login: 'owner' }, repository: { full_name: 'owner/repo' },
    head_repository: { full_name: 'owner/repo' }, head_sha: 'b'.repeat(40),
    pull_requests: [{ number: 42, head: { sha: expectedSha } }],
  };
  const check = (overrides = {}) => assertBridgeActivation({
    activation: { ...activation, ...overrides }, env, authorityPr: '42', expectedSha,
  });
  it('accepts a review run with synthetic merge SHA and exact PR head', () => {
    expect(check()).toBe(true);
  });
  it('rejects an unrelated event', () => {
    expect(() => check({ event: 'push' })).toThrow('Activation event');
  });
  it('rejects a non-founder actor', () => {
    expect(() => check({ actor: { login: 'other' } })).toThrow('Activation actor');
  });
  it('rejects a mismatched PR head', () => {
    expect(() => check({ pull_requests: [{ number: 42, head: { sha: 'c'.repeat(40) } }] })).toThrow('Activation PR/head');
  });
  it('rejects rerun activation', () => {
    expect(() => check({ run_attempt: 2 })).toThrow('Activation reruns');
  });
  it('requires exact workflow SHA for legacy pull_request activation', () => {
    expect(() => check({ event: 'pull_request' })).toThrow('Activation exact head');
  });
});


describe('one-shot founder verbal authorization', () => {
  const expectedSha = 'd'.repeat(40);
  const env = {
    EXPECTED_HEAD_SHA: expectedSha,
    REPOSITORY_OWNER: 'owner',
    GITHUB_REPOSITORY: 'owner/repo',
    GITHUB_ACTOR: 'owner',
    TRIGGERING_ACTOR: 'owner',
    GITHUB_RUN_ATTEMPT: '1',
    AUTHORIZE_PRODUCTION: 'true',
    AUTHORITY_PR: '42',
    AUTHORITY_RECEIPT: 'founder-verbal-authorization',
  };
  const pr = {
    number: 42, state: 'open', user: { login: 'owner' },
    head: { sha: expectedSha, repo: { full_name: 'owner/repo' } },
  };
  it('returns a structured receipt bound to the exact head', () => {
    expect(assertAuthoritySnapshot({ pr, env })).toEqual({
      expectedSha,
      authorityPr: '42',
      authorityReceipt: 'founder-verbal-authorization',
      consumedMarker: '<!-- proofmode-production-authority-consumed:v1 receipt=founder-verbal-authorization sha=' + expectedSha + ' -->',
      authenticatedBy: 'direct-founder',
    });
  });
  it('rejects a previously consumed verbal receipt on the same head', () => {
    const marker = '<!-- proofmode-production-authority-consumed:v1 receipt=founder-verbal-authorization sha=' + expectedSha + ' -->';
    expect(() => assertAuthoritySnapshot({ pr, env, comments: [{ body: marker }] }))
      .toThrow('Authority receipt has already been consumed');
  });
  it('does not accept bridge-only verbal authorization', () => {
    expect(() => assertAuthoritySnapshot({ pr, env: { ...env, GITHUB_ACTOR: 'other' } }))
      .toThrow('Execution is not authenticated by founder actor or founder bridge activation');
  });
});
