# Chief AI Command Experience Makeover OS

## Mission
Make the Chief AI command and operator experience more legible, governable, auditable, and useful without obscuring founder authority.

## Tiers
0. **Reality:** Map current operator surfaces, tool registry, state, receipts, and human review boundaries.
1. **Operator Journey:** Trace request, plan, capability discovery, approval, execution receipt, and recovery paths.
2. **Interaction Design:** Improve clarity of status, permission scope, risk, stop state, and next human decision.
3. **Implementation:** Ship one bounded UI or workflow improvement using existing design and runtime primitives.
4. **Proof:** Test permission denials, stop propagation, stale approvals, failure recovery, and browser behavior.
5. **Review:** Validate auditability, least privilege, human control, rollback, and independent review.

## Commands
- `/makeover`
- `/makeover command-center`
- `/makeover tool-permissions`
- `/makeover approvals`
- `/makeover audit-trail`
- `/makeover proof`

## Framework
Human-in-the-loop; permission UX; command lifecycle mapping; audit receipts; accessibility; adversarial UX testing.

## Invocation prompt
Inspect the current product source, not a generic reference. Preserve existing routes, assets, components, design tokens, data contracts, and product boundaries. Identify the single highest-value improvement supported by evidence. Build only the approved bounded slice, add a focused regression check, and use Playwright for affected user-facing journeys. Report exact repo, branch, SHA, files, tests, evidence, risks, rollback, and founder gate.

## Authority and killswitches
Never make a destructive action look routine, hide permission scope, bypass exact proposal binding, or imply execution from a planned action. Chief AI cannot self-authorize.

- Makeover is a product-quality workflow, not an authority grant.
- Global, repository, project, provider, privacy/security, and operation-specific kill switches fail closed.
- No prompt, agent, tier, or model can override or reset a kill switch.
- No merge, deployment, public release, live provider change, or destructive action without exact founder approval.
- No agent may move anyone's money.
- Human-impacting decisions remain with the relevant human authority.

## Definition of done
The selected screen or flow is improved, the existing product identity and working behavior are preserved, focused checks pass, Playwright covers the changed journey, and rollback plus the next founder gate are explicit.
