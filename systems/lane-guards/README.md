# Lane Guards — recurrence guards for parallel-lane PR work

Author and owner: Raylene "Ray" — Juss & Co.

Framework: never-fail-twice. Every fix ships its recurrence guard — the
test, gate, sentinel, or carry rule that stops the same failure class
recurring. A repair without a guard is unfinished. Implanted 2026-12-20
after the Dec 20 redteam audit. Canonical source:
`~/workspace/cont-20261220-evening/lane2-guards/guards/` in the operating
workspace; this repo copy is the exported artifact. Export law (Ray,
2026-10-30): portfolio-wide assets land in the operating hub
(founder-control-room `systems/`) and every repo they govern.

## The four guards

1. **Duplicate-carrier guard.** THINK-TANK #75 and #76 both merged the same
   llms.txt fix from parallel lanes — #76's diff was a strict subset of
   #75's, and neither lane audited the pair. Before creating a PR, a lane
   runs diff-level duplicate detection against every open PR in the repo:
   shared files plus added-line overlap (subset either way, or Jaccard
   ≥ 0.5). Title similarity is never evidence. Lanes also claim the fix in
   a shared registry (repo + files + lane + intent) before creating a
   carrier; a second overlapping claim is refused. When a carrier exists,
   join it or stage behind it — never create a second carrier. Duplicates
   are fix-or-hold, never closed.
2. **Census pagination guard.** An exact-head check-runs census asserts
   pagination completeness — `total_count` vs fetched, all pages — before
   any full-bar claim. A truncated census, or a `total_count` that moves
   mid-read, refuses. An empty census or repeated check ID also refuses.
   The classifier independently checks positive, complete, unique receipts.
   It never rounds up to green.
3. **Self-checking merge gate.** The merge path re-reads the PR head and
   the exact-head census itself at merge time and refuses on any failed or
   pending check, unclassified or unproven skip, or stale/moved head. The
   merge call pins `expectedHeadSha`. A merge script that doesn't re-read
   checks is not a gate. An already-merged PR refuses re-fire: verify
   landed state before any retry.
4. **Skip citations.** Every classified skip in a receipt cites the
   workflow condition and the diff-not-triggering evidence. Only
   skipped-by-condition with both citations counts as proven.
   A cancelled check cannot be reclassified as a conditional skip.
   Skipped-by-needs-chain and cancelled-without-replacement are not proof —
   implant or re-trigger the check on the exact head. Receipt rendering
   refuses an uncited skip.

## Use

`lane_guards.py` (stdlib only, transport = authenticated GitHub connector
CLI; unauthenticated api.github.com is never used — it rate-limits
mid-census and silently truncates):

```
lane_guards.py census <repo> <pr> [--skip-citations cites.json]
lane_guards.py dup-check <repo> --files intended.json   # {filename: patch}
lane_guards.py claim <registry.json> <repo> --lane <lane> --intent <text> <files...>
lane_guards.py merge-gate <repo> <pr> --expected-head <sha> [--execute]
```

Exit codes: 0 pass, 2 census not full bar, 3 guard refusal. The refusal is
the guard working, not an error to route around.

`test_lane_guards.py` carries the negative tests: each guard refuses its
defect class (truncated census, moving total, unclassified skip,
needs-chain skip, subset-diff duplicate, double claim, stale head, red or
pending check at merge time, already-merged re-fire) and passes the clean
case. 20/20 at implant, including the real THINK-TANK #75/#76 diffs as the
duplicate fixture.

The exact-head CI Python job runs the checked-in lane guard regression
suite. Hosted results and runtime connector validation remain separate.

## Standing law these guards serve

- Full-bar merges only: current against main, exact-head checks fresh and
  complete with pagination asserted, 0 failed / 0 pending, skips classified
  with citations, audited, not excluded. The founder's auto-merge press is
  the approval; no second ritual.
- No PR closes unless the founder names that PR.
- Creation is gated: live open-PR count read before creating, at or over
  10 open the work is staged and the repo named; waves declare their
  creation count before firing.
- Green before merge, in full. Gates working as designed are classified,
  never weakened.


The repository's Lane Guard Regression Proof workflow runs the regression harness on exact-head repair pushes and relevant pull requests. Passing it does not establish complete repository CI or deployment proof.
