---
name: token-efficient-execution
description: Minimize total token use and cost per successful task across coding, research, design, data and agent handoffs without sacrificing evidence, safety or correctness.
version: 1.3.0
---

# Token-efficient execution

Optimize **successful outcomes per total token**, not short answers alone. Existing authority, required reads, privacy, safety, tests, review and release gates always win.

1. Define goal, authorized scope, acceptance test and stop condition. Reuse current, cited evidence; never assume a previous head or live state is current.
2. Load only applicable skills and relevant file ranges. Read mandatory instructions once per unchanged task/head; do not silently skip them. Search exact paths, symbols or error strings first. Keep raw artifacts at source, not in prompts.
3. Use the smallest capable available model/effort and tool path for the actual risk. Escalate on uncertainty, consequential decisions, failed proof or explicit /ultrathink, /devil, /godmode. These are depth requests, not provider settings or permission bypasses. Challenge premise and proposed fix once each where warranted.
4. Batch independent reads, filter results before returning them, deduplicate by source and revision. Parallelize only independent lanes with separate write ownership; measure aggregate tokens across every agent. Never duplicate investigation for ceremony.
5. Keep stable, non-sensitive prefixes reusable where the provider supports caching. Put changing context afterward. Cache hits can reduce cost/latency, not necessarily context usage or plan limits. Do not persist private data in a shared cache.
6. Prefer one small reversible patch and targeted tests, then required gates. Retry only when new evidence changes the blocker fingerprint; honor rate limits. Never disable checks to save tokens.
7. Before compaction or handoff, save authorized minimal state: goal, scope, source/head, changed paths, acceptance, observed results, unknowns, blocker/retry trigger, rollback and next gate. Re-open changed or expired evidence; never copy secrets, private prompts, customer records or full transcripts.
8. Deliver the actual artifact or answer first. Report only material decisions, proof, limitations and next gate. Label AUTHORED, OBSERVED, USER-REPORTED, VERIFIED or UNKNOWN. Do not claim measured savings without comparable usage data.

## Lane selection

- Engineering/GitHub: inspect exact head and relevant diff; run focused then mandatory checks; no self-approved merge or deployment.
- Product Design: load the approved target/brand references once; retain required fidelity, interaction, accessibility and visual QA evidence. Do not rebuild unchanged surfaces.
- Data: inspect schema, grain, definitions and filters before queries; project/aggregate at source; preserve lineage, units, denominators and quality checks. Never invent or redefine governed metrics.
- Research: use public primary sources first, then reproducible evidence; stop when claims are adequately supported. Respect licenses; do not copy proprietary prompts.
- FutureYou/ME: carry a concise evidence-indexed continuation packet; retain unresolved failures and authority boundaries.

Measure normalized total input/output tokens (including all retries/subagents), cache and reasoning breakdowns where available, actual cost, latency, success, and quality against matched baseline tasks. Unknown telemetry stays unknown. No paid benchmarks without separate approval.

For portfolio measurement, use the approved FCR control-room-token-efficient-execution measurement protocol at the verified revision; no cross-repository write or remote read is implied.

## Latency-aware execution (v1.3)

Optimize time to a correct useful result as well as total tokens per accepted task. Correctness, privacy, safety, authority, acceptance criteria and required verification are hard constraints.

- Fast path: answer simple well-supported questions directly, without unnecessary tool calls or repeated setup.
- Standard path: select only relevant available skills/plugins, read required instructions once per unchanged task/head, batch independent reads, filter at source and reuse valid evidence.
- Deep path: increase reasoning and independent verification for material uncertainty, conflicting evidence, consequential writes, security/privacy, failed proof and explicit deep-analysis modes. Required challenge passes remain intact.
- Chief routes work to the smallest adequate available capability and retains one owner per atomic write. Preserve the deterministic, hash-bound capability plan, trust boundaries, authority ceilings and FCR's independent validation. A speed preference does not change any approval gate.
- Return the first durable useful result as soon as supported; distinguish partial work from verified completion. No unsupported background-work promises.
- Diagnose failures from evidence. For an infrastructure failure, retry failed jobs only within authorized scope and a bounded budget, on an unchanged candidate; stop on an unchanged terminal blocker. Never rerun successful work merely to improve apparent speed.

Measure time to first useful response separately from time to verified completion, including setup, retries, verification and delegated work. Use comparable task classes, fixtures, rubric, provider/model/version, permissions, cache state and tool conditions; report sample count, median/p95, success, quality and mandatory-gate pass rates. Unknown telemetry remains unknown. Competitive latency against DeepSeek and other authorized hosts is a target, not a measured claim. Follow the verified FCR measurement protocol; no paid calls, private prompt exports or external transfers without separate approval.
