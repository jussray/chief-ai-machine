# Local cyber lifecycle

## Run the stages in order

- Start with the portfolio inventory. Name the application, its repository and the exact commit the run covers before any review begins.

- Run the Protect Me 2 defensive review next. Check the change against the infrastructure protection rules for the target application and record every rule it touches.

- Hand the result to Sarissa for assessment. Score the finding or change with the evidence on hand and name what could not be assessed.

- Hand the assessment to Medusa for independent scrutiny. Argue the strongest case against proceeding and record the objections that survive.

- Hand surviving objections and findings to Aegis for a remediation proposal. Keep each proposal the smallest reversible change that answers one finding.

- Hand the proposals to Chief AI for prioritization. Rank by evidence of harm and revenue exposure, not by how loud the finding is.

- Run the chosen work through PromptOS as a governed workflow. Keep the instruction set, the inputs and the expected output written down before execution.

- Stop at the FCR authorization gate. Nothing merges, deploys or activates without the founder gate or a standing authorization that names this exact item.

- Run approved work through CI/CD on the exact head. Read the checks fresh on that head and classify every skipped check before calling anything green.

- Verify independently after the run. A second read of the deployed state, against the exact commit, outranks the pipeline's own success message.

- Close with SolContinuity recovery validation. Show the rollback path works, or record recovery as unproven for this change.

- Write one evidence receipt per stage into the evidence ledger, then loop back to the inventory with the new state.

## Handle the receipts

- Use the evidence receipt skill for the receipt format, the status discipline and the hash rule.

- Treat every receipt as non-authorizing. A receipt records what was observed and never grants the next stage permission to run.

- Mark a stage BLOCKED when its input is missing and name the missing input in the receipt instead of skipping the stage silently.

## Available connectors

- [GitHub](/opt/hatch/connectors/github/CONNECTOR.md) for repository state, pull requests, checks and merge evidence across the portfolio.

- [Cloudflare](~/workspace/custom-connectors/custom.legacy-cloudflare/CONNECTOR.md) for Worker settings, zone state and deployment readbacks on Cloudflare-hosted applications.

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.

## Executable enforcement

Stage → executable mapping (status as of the 2026-12-02 wiring run; full table in ~/workspace/ecosystem-build-20261202/SKILLS-RUNTIME-REPORT.md):

- Inventory → evidence-contract checker, inventory criterion — EXECUTED (FCR, Truth Weaver, Sync Party).
- Protect Me 2 defensive review → no executable engine wired yet (repo + method exist; the stage runs as review discipline) — DOC-LEVEL.
- Sarissa assessment → DOC-LEVEL (no scoring executable wired).
- Medusa scrutiny → DOC-LEVEL (reasoning lenses, not an executable).
- Aegis remediation proposal → DOC-LEVEL.
- Chief AI prioritization → DOC-LEVEL from this seat (Chief's own CI exists; not invoked as a pipeline step here).
- PromptOS governed workflow → DOC-LEVEL from this seat.
- FCR authorization gate → FOUNDER GATE by design — no executable may pass it; FCR's CI gates (PR Continuity, Repo Reality) are its machine surface and run in GitHub, not from this skill.
- Approved CI/CD → GitHub Actions; readbacks via the GitHub connector + the Actions failure watch — executable as verification reads, not triggered by this skill.
- Independent verification → evidence-contract checker + package suite (`node --test "test/*.test.mjs"` in packages/evidence-contract) — EXECUTED, 15/15 on PR head 331388d605dc (clean worktree).
- SolContinuity recovery validation → checker recovery criterion — EXECUTED as a scan (honest INFERRED/UNKNOWN); a demonstrated rollback is not executable from this seat.
- Evidence ledger → checker-emitted receipts, each passed through validateReceipt before emission — EXECUTED (21 receipts across 3 repos, ~/workspace/ecosystem-build-20261202/skills-runtime/).
