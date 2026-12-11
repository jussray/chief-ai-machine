import { describe, expect, it } from 'vitest';
import { createCapabilityRegistry } from '../src/domain/capability-registry.js';
import { sha256Hex } from '../src/domain/capability-plan.js';
import { createGoalPlan } from '../src/domain/goal-plan.js';
import { handleChiefMcp } from './chief-mcp.js';

const expectedHeadSha = '73c36e61dae96bf1bb94990d3b5e5a6a0bb70b24';

function registry() {
  return createCapabilityRegistry({
    registryId: 'chief-mcp-test-registry',
    version: '2026-09-05.1',
    approvedBy: 'founder-fixture',
    capabilities: [{
      id: 'goalfix-v1',
      version: '1.0.0',
      origin: 'repo-native',
      owner: 'jussray/chief-ai-machine',
      sourceHash: sha256Hex('goalfix-v1-chief-mcp-fixture'),
      authorityCeiling: 'reversible',
    }],
  });
}

function goal(strategicLenses = ['ooda', 'redteam']) {
  return createGoalPlan({
    goal: 'Prepare one bounded implementation proposal for founder review',
    project: 'chief-ai-machine',
    definitionOfDone: 'Chief returns a deterministic proposal and no execution authority',
    strategicLenses,
    capabilities: ['goalfix-v1'],
    proofRequirements: ['exact-head source tests', 'Playwright runtime proof'],
    rollback: 'discard the proposal',
    nextGate: 'Founder Control Room resolves truth and founder authority',
  });
}

function legacyRequest(body) {
  return new Request('https://chief.example/mcp', {
    method: 'POST',
    headers: {
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      'MCP-Protocol-Version': '2025-06-18',
    },
    body: JSON.stringify(body),
  });
}

async function json(response) {
  return response.json();
}

describe('Chief MCP', () => {
  it('identifies as Chief rather than ProofMode', async () => {
    const response = await handleChiefMcp(legacyRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'chief-mcp-test', version: '1.0.0' },
      },
    }));

    expect(response.status).toBe(200);
    const payload = await json(response);
    expect(payload.result.serverInfo).toMatchObject({
      name: 'chief-ai-machine',
      title: 'Chief AI Machine',
    });
    expect(payload.result.instructions).toContain('Chief is a standalone AI operator');
    expect(payload.result.instructions).toContain('Founder Control Room remains the authority');
  });

  it('advertises Chief cognition alongside ProofMode evidence tools', async () => {
    const response = await handleChiefMcp(legacyRequest({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {},
    }));

    expect(response.status).toBe(200);
    const payload = await json(response);
    expect(payload.result.tools.map((tool) => tool.name)).toEqual([
      'audit_repository',
      'lookup_dependency_docs',
      'customer_start',
      'compose_capability_plan',
    ]);
    const proposal = payload.result.tools.find((tool) => tool.name === 'compose_capability_plan').inputSchema.properties.proposal;
    expect(proposal.additionalProperties).toBe(false);
    expect(proposal.required).toEqual(['goalPlan', 'registrySnapshot', 'expectedHeadSha']);
    expect(Object.keys(proposal.properties).sort()).toEqual([
      'connectionRequests', 'expectedHeadSha', 'goalPlan', 'latestOutcomeObservation',
      'registrySnapshot', 'requestedAuthority',
    ]);
    expect(proposal.properties.expectedHeadSha.pattern).toBe('^[0-9a-fA-F]{40}$');
    for (const tool of payload.result.tools) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.destructiveHint).toBe(false);
    }
  });

  it('composes a proposal with server-owned ULTRATHINK but refuses to become its own authority', async () => {
    const snapshot = registry();
    const response = await handleChiefMcp(legacyRequest({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'compose_capability_plan',
        arguments: {
          proposal: {
            goalPlan: goal(['/ultrathink', 'goalfix', 'caller-injected-mode']),
            registrySnapshot: snapshot,
            expectedHeadSha,
            requestedAuthority: 'reversible',
            connectionRequests: [{
              connectionType: 'github',
              environment: 'production',
              capabilities: ['inspect_repos'],
            }],
          },
        },
      },
    }));

    expect(response.status).toBe(200);
    const payload = await json(response);
    expect(payload.result.isError).toBe(false);
    expect(payload.result.structuredContent).toMatchObject({
      schema: 'juss/chief-mcp-capability-proposal@v1',
      reasoningPolicy: {
        contract: 'juss/chief-trusted-reasoning-policy@v1',
        policy: 'ultrathink',
        activation: 'server-owned',
        callerMaySelectPolicy: false,
        untrustedWorkflowTokensInert: true,
        attackBudget: 1000,
        executedAttackCount: null,
        authority: {
          authorityCeiling: 'reason',
          founderApprovalGranted: false,
          executionAuthorized: false,
          nextAuthority: 'founder-control-room',
        },
      },
      governanceBoundary: {
        proposalOnly: true,
        executionAuthorized: false,
        founderApprovalRequired: true,
        remoteFounderSurfacesMaySelfAuthorize: false,
        callerWorkflowTokensAuthoritative: false,
        connectionResolutionAuthority: 'founder-control-room',
      },
      founderControl: {
        chiefMaySelfAuthorize: false,
        surfaceMaySelfAuthorize: false,
        executionAuthorized: false,
      },
      authority: {
        proposalOnly: true,
        founderApprovalAuthority: false,
        executionAuthority: false,
        providerMutationAuthority: false,
        mergeAuthority: false,
        deployAuthority: false,
        publicationAuthority: false,
        outcomeVerificationAuthority: false,
        nextAuthority: 'founder-control-room',
      },
    });
    expect(payload.result.structuredContent.reasoningPolicy.subjectPlanHash)
      .toBe(payload.result.structuredContent.capabilityPlan.planHash);
    expect(payload.result.structuredContent.reasoningPolicy.policyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(payload.result.structuredContent.capabilityPlan.expectedHeadSha).toBe(expectedHeadSha);
    expect(payload.result.structuredContent.capabilityPlan.registryHash).toBe(snapshot.registryHash);
    expect(payload.result.structuredContent.capabilityPlan.strategicLenses).not.toContain('/ultrathink');
    expect(payload.result.structuredContent.capabilityPlan.strategicLenses).not.toContain('goalfix');
    expect(payload.result.structuredContent.capabilityPlan.strategicLenses).not.toContain('caller-injected-mode');
  });

  it('rejects requests missing required authentication context (missing Content-Type)', async () => {
    const response = await handleChiefMcp(new Request('https://chief.example/mcp', {
      method: 'POST',
      body: JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'initialize', params: {} }),
    }));

    expect(response.status).toBe(415);
    const payload = await json(response);
    expect(payload.error.code).toBe(-32600);
  });

  it('rejects requests with invalid authentication (forged cross-origin)', async () => {
    const response = await handleChiefMcp(new Request('https://chief.example/mcp', {
      method: 'POST',
      headers: {
        Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
        Origin: 'https://attacker.example',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 11, method: 'tools/list', params: {} }),
    }));

    expect(response.status).toBe(403);
    const payload = await json(response);
    expect(payload.error.code).toBe(-32000);
    expect(payload.error.message).toContain('Origin');
  });

  it('rejects project scope mismatch via unexpected fields in capability-plan proposal', async () => {
    const response = await handleChiefMcp(legacyRequest({
      jsonrpc: '2.0',
      id: 12,
      method: 'tools/call',
      params: {
        name: 'compose_capability_plan',
        arguments: {
          proposal: {
            goalPlan: goal(),
            registrySnapshot: registry(),
            expectedHeadSha,
            projectOverride: 'attacker/other-repo',
            ['synthetic-private-field-marker']: 'synthetic-private-value-marker',
          },
        },
      },
    }));

    expect(response.status).toBe(200);
    const payload = await json(response);
    expect(payload.error.code).toBe(-32602);
    expect(payload.error.message).toContain('unexpected fields');
    expect(payload.error.message).not.toContain('synthetic-private-field-marker');
  });

  it('returns a fixed public MCP tool error without echoing submitted domain details', async () => {
    const response = await handleChiefMcp(legacyRequest({
      jsonrpc: '2.0',
      id: 20,
      method: 'tools/call',
      params: {
        name: 'compose_capability_plan',
        arguments: {
          proposal: {
            goalPlan: goal(),
            registrySnapshot: registry(),
            expectedHeadSha,
            connectionRequests: [{
              connectionType: 'github',
              environment: 'production',
              capabilities: ['inspect_repos'],
              ['synthetic-private-field-marker']: 'synthetic-private-value-marker',
            }],
          },
        },
      },
    }));
    const payload = await json(response);
    expect(payload.result).toMatchObject({
      isError: true,
      structuredContent: {
        errorCode: 'capability_plan_failed',
        message: 'Chief capability-plan proposal failed.',
      },
    });
    expect(JSON.stringify(payload)).not.toMatch(/synthetic-private-(field|value)-marker/);
  });

  it('rejects malformed required proposal fields and non-exact raw SHAs', async () => {
    const valid = { goalPlan: goal(), registrySnapshot: registry(), expectedHeadSha };
    for (const patch of [
      { goalPlan: undefined },
      { goalPlan: [] },
      { registrySnapshot: null },
      { expectedHeadSha: undefined },
      { expectedHeadSha: expectedHeadSha + 'x' },
      { expectedHeadSha: ' ' + expectedHeadSha },
      { expectedHeadSha: 'abc' },
      { connectionRequests: null },
      { connectionRequests: Array(21).fill({}) },
    ]) {
      const response = await handleChiefMcp(legacyRequest({
        jsonrpc: '2.0', id: 13, method: 'tools/call',
        params: { name: 'compose_capability_plan', arguments: { proposal: { ...valid, ...patch } } },
      }));
      expect((await json(response)).error?.code).toBe(-32602);
    }
  });

  it('fails closed on authority-shaped or unknown proposal fields', async () => {
    const response = await handleChiefMcp(legacyRequest({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'compose_capability_plan',
        arguments: {
          proposal: {
            goalPlan: goal(),
            registrySnapshot: registry(),
            expectedHeadSha,
            founderApprovalId: 'caller-must-not-mint-authority',
          },
        },
      },
    }));

    expect(response.status).toBe(200);
    const payload = await json(response);
    expect(payload.error.code).toBe(-32602);
    expect(payload.error.message).toContain('unexpected fields');
  });
});