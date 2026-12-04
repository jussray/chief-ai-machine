# Exact-head incident loop

Run the source contract with node --test scripts/control-room/incident-loop.test.mjs. Once merged, manually dispatch Exact-head incident loop on main with the open same-repository PR number and its current head SHA. It reads GitHub checks and status contexts, repeats the PR identity read, and emits a non-authorizing artifact. No output contains raw check summaries, credential values or provider logs.

A pass is a check observation only, not branch-protection, review, production or deployment proof. Skipped/neutral outcomes require applicability review. A cancelled check requires causal inspection. GitGuardian requires provider adjudication; never auto-dismiss. A preview command proposal is available as a pure function for a complete, exact-head failed build observation. It requires independent validation of the supplied configuration, fresh approval, provider readback and a fresh rebuild; this implementation performs no provider mutation or retry. The existing provider diagnostic workflows remain the evidence sources. No automatic merge or deployment is added.

## Provider recovery evidence

Supply the optional provider_check_id from an exact-head Cloudflare Workers Builds check on the same repository. The trusted-main observer validates the provider link, repository, branch, head, build identity and latest PR readback; it does not publish logs. A successful preview build proves only that build, not production. Trigger drift is separately reported. A complete missing-Worker-name failure can emit a non-authorizing, branch-scoped proposal. Existing read-only provider credentials are required; never substitute a write token. The repair itself remains an explicitly approved provider action.
