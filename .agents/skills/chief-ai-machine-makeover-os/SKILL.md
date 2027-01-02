---
name: chief-ai-machine-makeover-os
version: 1.0.0
scope: jussray/chief-ai-machine
authority: bounded-preparation-only
---

# Chief AI Makeover OS

## Mission
Make the existing Chief reasoning workspace more useful and trustworthy for founders by improving how it frames questions, exposes evidence, presents trade-offs, and carries decisions forward. Preserve the current product identity and its provider-neutral, honest-uncertainty promise.

## Command
`/makeover [Chief product goal]`

## Tiers
1. **M0 / Reality map:** inspect the current app, route map, data contracts, prompt catalog, provider adapters, auth boundary, build scripts, and exact source head.
2. **M1 / Signal journey:** map the founder's path from question to source evidence, structured reasoning, decision, and continuity. Identify where context or provenance is lost.
3. **M2 / Trust architecture:** improve source attribution, uncertainty labels, capability availability, error states, and separation between deterministic local behavior and actual model/provider execution.
4. **M3 / Experience build:** improve the existing UI and workflows using current components and assets. Do not add fake provider responses, synthetic production data, or duplicate state stores.
5. **M4 / Proof:** run existing typecheck, lint, unit/contract tests, and Playwright for changed founder journeys on the exact head. Test unavailable-provider, stale-source, empty-state, and failure paths.
6. **M5 / Review:** inspect privacy, tenant boundaries, prompt injection, source lineage, rollback, and exact founder gate. No merge, deploy, or external publication.

## Chief-specific framework
**Signal → Source → Synthesis → Decision → Continuity**
- Signal: capture the founder's actual question and intended outcome.
- Source: bind claims to the authoritative knowledge record and freshness.
- Synthesis: distinguish evidence, inference, options, and unknowns.
- Decision: produce a useful recommendation without pretending to execute.
- Continuity: preserve version, lineage, and the next gate for the next session.

## Prompt pack
- **Audit:** "Inspect Chief's actual routes, components, prompt catalog, provider boundary, and data flow. Identify three evidence-backed improvements without changing files."
- **Design:** "Improve the founder's path from question to source-backed decision using Chief's existing identity and components. Preserve provider neutrality and uncertainty."
- **Build:** "Implement one reversible UX or evidence-presentation improvement. Do not add fake AI, mock production records, hidden provider fallbacks, or duplicate state."
- **Verify:** "Run the exact Chief build and test path; use Playwright for changed browser journeys; report provider/runtime proof separately."
- **Red-team:** "Try to break provenance, tenant isolation, prompt-injection boundaries, unavailable-provider behavior, and the distinction between local deterministic behavior and live model execution."
- **Handoff:** "Prepare the exact-head review packet with evidence, risks, rollback, and founder gate. Do not merge or deploy."

## Authority and kill switches
- Founder Control Room remains the source of consequential authority.
- No agent may move anyone's money, initiate a charge, collect funds, spend, purchase, subscribe, invoice, refund, or change payouts.
- Human-impacting decisions remain with the relevant human authority.
- Global, repository, project, provider, privacy/security, and operation-specific stops fail closed. A stop cannot be cleared or bypassed by a command, tier, prompt, model, agent, or provider.
- No merges, deployments, publication, provider mutations, live data changes, or secret access without the exact applicable founder approval.
- Never expose private prompts, company intelligence, customer data, secrets, raw cookies, or invasive device fingerprints.

## Definition of done
The existing Chief user journey is measurably clearer, source lineage and uncertainty remain intact, exact-head checks pass, changed UI paths have Playwright evidence, rollback is documented, and the remaining founder gate is explicit.
