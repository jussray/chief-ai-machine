# Evidence onboarding — chief-ai-machine

Generated 2026-12-02 by the ecosystem coverage lane from the shared
EvidenceReceipt contract (TARGET.md) and this repository's portfolio
audit record. This file onboards the repository to the ecosystem
evidence standard. It asserts nothing by itself: every claim about
this repository lives in a receipt naming an exact commit.

## The contract

Every application produces compatible, non-authorizing receipts:

```
interface EvidenceReceipt {
  application: string;
  repository: string;
  commitSHA: string;
  criterion: string;
  observedAt: string;
  evidenceHash: string;   // SHA-256 of the canonical evidence payload
  evidenceSource: string;
  status: "VERIFIED" | "INFERRED" | "UNKNOWN" | "BLOCKED" | "SUPERSEDED";
  authorizationGranted: false;   // always false — a receipt never authorizes
}
```

Status discipline: VERIFIED only with a runtime witness on the exact
commit; INFERRED when the claim follows from evidence about something
else; UNKNOWN when the evidence was not read; BLOCKED when a named
missing input prevented the read; SUPERSEDED when a newer receipt
replaces it. Receipts are filed under `evidence/` in this repository,
one per definition-of-finished criterion (inventory, integrations
tested, authentication and tenant isolation, security assessment,
regression tests, deployment verified against the exact commit,
recovery and rollback demonstrated).

## This repository's audit snapshot

- Family: INTELLIGENCE
- Head at audit: None (None)
- Audit status: UNKNOWN
- Components present (audit, counts-only-if-real): 0/23 — none recorded
- Workflows: None
- CI posture: UNKNOWN
- EvidenceReceipt shape in repo today: False
- Inventory receipt status: UNKNOWN (see INVENTORY-RECEIPT.json in this directory)

## First gaps to close (from the audit record)

- ALL 24 components UNVERIFIED (not proven absent): frontend, backend, runtime, database, authentication, authorization, api, mcp, sdk, agents, skills, prompts, workflows, integrations, evidence, security, billing, monitoring, recovery, tests, benchmarks, docs, ci_workflows
- auth_verified UNVERIFIED
- integrations_tested UNVERIFIED
- evidence_receipt_shape UNVERIFIED
- deploy_verified_exact_commit UNVERIFIED
- recovery_demonstrated UNVERIFIED

## What this repository must produce

1. A receipt per definition-of-finished criterion, each naming the
   exact commitSHA it was observed on and the surface that produced
   the evidence (CI run, live readback, local test log).
2. A fresh inventory receipt whenever the head moves materially,
   marking the previous one SUPERSEDED.
3. No simulated success: a criterion that was not exercised is
   UNKNOWN or BLOCKED, never VERIFIED.
