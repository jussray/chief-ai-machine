#!/usr/bin/env python3
"""Negative tests must fail as designed: every guard refuses its defect
class, and passes the clean case. TT #75/#76 fixtures are the real merged
diffs (raw/tt75-files.json, raw/tt76-files.json) when present."""
import json, os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lane_guards as g

PASS = FAIL = 0
def check(name, fn, expect_refusal=False):
    global PASS, FAIL
    try:
        fn()
        ok = not expect_refusal
    except g.GuardRefusal:
        ok = expect_refusal
    print(("PASS" if ok else "FAIL"), name,
          "(refused as designed)" if expect_refusal and ok else "")
    PASS, FAIL = PASS + ok, FAIL + (not ok)

def run(id, name, status="completed", concl="success"):
    return {"id": id, "name": name, "status": status, "conclusion": concl}

# --- guard 2: pagination completeness
def pager(total, per=2):
    runs = [run(i, f"check-{i}") for i in range(total)]
    return lambda page: {"total_count": total,
                         "check_runs": runs[(page-1)*per:page*per]}
check("census fetches all pages, asserts total",
      lambda: (_ for _ in ()).throw(AssertionError)
      if g.fetch_all_check_runs("r", 1, pager(9))["fetched"] != 9 else None)
check("census refuses truncated page stream",
      lambda: g.fetch_all_check_runs(
          "r", 1, lambda p: {"total_count": 9,
                             "check_runs": [run(1, "a")] if p == 1 else []}),
      expect_refusal=True)
check("census refuses total_count moving mid-read",
      lambda: g.fetch_all_check_runs(
          "r", 1, lambda p: {"total_count": 9 if p == 1 else 10,
                             "check_runs": [run(p, f"c{p}")]}),
      expect_refusal=True)

check("census refuses empty result",
      lambda: g.fetch_all_check_runs("r", 1, lambda p: {
          "total_count": 0, "check_runs": []}), expect_refusal=True)
check("census refuses duplicate check ID across pages",
      lambda: g.fetch_all_check_runs("r", 1, lambda p: {
          "total_count": 2, "check_runs": [run(1, "build")]}),
      expect_refusal=True)
check("classifier refuses empty census",
      lambda: g.classify_census({
          "total_count": 0, "fetched": 0, "pages": 1, "runs": []}),
      expect_refusal=True)
check("classifier refuses incomplete census",
      lambda: g.classify_census({
          "total_count": 2, "fetched": 1, "pages": 1,
          "runs": [run(1, "build")]}), expect_refusal=True)
check("classifier refuses duplicate check IDs",
      lambda: g.classify_census({
          "total_count": 2, "fetched": 2, "pages": 2,
          "runs": [run(1, "build"), run(1, "build")]}),
      expect_refusal=True)

# --- guard 4: skip citations
census_skip = {"total_count": 2, "fetched": 2, "pages": 1,
               "runs": [run(1, "build"), run(2, "deploy", concl="skipped")]}
check("unclassified skip blocks full bar",
      lambda: (_ for _ in ()).throw(AssertionError)
      if g.classify_census(census_skip)["full_bar"] else None)
check("skip-by-condition without citations blocks",
      lambda: (_ for _ in ()).throw(AssertionError)
      if g.classify_census(census_skip, {"deploy": {
          "class": "skipped-by-condition"}})["full_bar"] else None)
check("needs-chain skip is not proof",
      lambda: (_ for _ in ()).throw(AssertionError)
      if g.classify_census(census_skip, {"deploy": {
          "class": "skipped-by-needs-chain", "condition": "needs: build",
          "diff_evidence": "n/a"}})["full_bar"] else None)
cited = {"deploy": {"class": "skipped-by-condition",
                    "condition": "if: github.ref == 'refs/heads/main'",
                    "diff_evidence": "PR branch is not main; diff touches docs only"}}
check("cited condition skip passes full bar",
      lambda: (_ for _ in ()).throw(AssertionError)
      if not g.classify_census(census_skip, cited)["full_bar"] else None)
check("cancelled check cannot masquerade as a conditional skip",
      lambda: (_ for _ in ()).throw(AssertionError)
      if g.classify_census({
          "total_count": 1, "fetched": 1, "pages": 1,
          "runs": [run(1, "deploy", concl="cancelled")]}, cited)["full_bar"]
      else None)
check("receipt refuses uncited proven skip",
      lambda: g.render_receipt("r", 1, "a"*40, {
          "total_count": 1, "fetched": 1, "pages": 1, "deduped": 1,
          "success": 0, "failed": [], "pending": [],
          "proven_skips": [("deploy", {"class": "skipped-by-condition"})],
          "blocking_skips": [], "full_bar": True}),
      expect_refusal=True)

# --- guard 1: diff-level duplicate detection, real TT #75/#76 diffs
raw = os.path.join(os.path.dirname(os.path.abspath(__file__)), "raw")
def tt_files(n):
    d = json.load(open(os.path.join(raw, f"tt{n}-files.json")))
    t = json.loads(d["result"]["content"][0]["text"])
    return {f["filename"]: f.get("patch") or "" for f in t}
if os.path.exists(os.path.join(raw, "tt75-files.json")):
    check("TT #76 diff detected as duplicate of #75 (subset hunk)",
          lambda: g.dup_check("THINK-TANK", tt_files(76),
                              open_prs=[{"number": 75, "title": "x"}],
                              fetch_files=lambda n: tt_files(75)),
          expect_refusal=True)
    check("same title, different diff is NOT a duplicate",
          lambda: g.dup_check("THINK-TANK",
                              {"llms.txt": "+totally different line\n"},
                              open_prs=[{"number": 75, "title":
                                         "fix(front-door): ship llms"}],
                              fetch_files=lambda n: tt_files(75)))
check("shared file, disjoint added lines = warning only",
      lambda: (_ for _ in ()).throw(AssertionError)
      if not g.dup_check("r", {"a.py": "+alpha\n"},
                         open_prs=[{"number": 1, "title": "t"}],
                         fetch_files=lambda n: {"a.py": "+beta\n"})
      else None)

# --- guard 1b: claim registry
with tempfile.TemporaryDirectory() as td:
    reg = os.path.join(td, "claims.json")
    g.claim_fix(reg, "THINK-TANK", ["llms.txt"], "lane3", "ship llms")
    check("second lane claim on same file refused",
          lambda: g.claim_fix(reg, "THINK-TANK", ["llms.txt"],
                              "lane4", "ship llms too"),
          expect_refusal=True)
    check("same lane re-claim allowed",
          lambda: g.claim_fix(reg, "THINK-TANK", ["llms.txt"],
                              "lane3", "ship llms"))

# --- guard 3: self-checking merge gate
HEAD = "b" * 40
def pr(head=HEAD, state="open", merged=False):
    return lambda: {"state": state, "merged": merged,
                    "head": {"sha": head}}
def census_page(runs):
    return lambda page: {"total_count": len(runs), "check_runs": runs}
green = census_page([run(1, "build"), run(2, "test")])
check("merge gate dry-run passes clean full bar",
      lambda: g.merge_gate("r", 1, HEAD, fetch_pr=pr(),
                           fetch_page=green))
check("merge gate refuses stale head",
      lambda: g.merge_gate("r", 1, "c"*40, fetch_pr=pr(),
                           fetch_page=green),
      expect_refusal=True)
check("merge gate refuses failed check (re-reads itself)",
      lambda: g.merge_gate("r", 1, HEAD, fetch_pr=pr(),
                           fetch_page=census_page(
                               [run(1, "build", concl="failure")])),
      expect_refusal=True)
check("merge gate refuses pending check",
      lambda: g.merge_gate("r", 1, HEAD, fetch_pr=pr(),
                           fetch_page=census_page(
                               [run(1, "build", status="in_progress",
                                    concl=None)])),
      expect_refusal=True)
check("merge gate refuses unclassified skip",
      lambda: g.merge_gate("r", 1, HEAD, fetch_pr=pr(),
                           fetch_page=census_page(
                               [run(1, "deploy", concl="skipped")])),
      expect_refusal=True)
check("merge gate refuses already-merged (no re-fire)",
      lambda: g.merge_gate("r", 1, HEAD, fetch_pr=pr(merged=True),
                           fetch_page=green),
      expect_refusal=True)
merged = []
check("merge gate executes only after gate passes, head pinned",
      lambda: (g.merge_gate("r", 1, HEAD, execute=True, fetch_pr=pr(),
                            fetch_page=green,
                            do_merge=lambda: merged.append(1) or {}),
               (_ for _ in ()).throw(AssertionError) if not merged
               else None))

print(f"\n{PASS} passed, {FAIL} failed")
sys.exit(1 if FAIL else 0)
