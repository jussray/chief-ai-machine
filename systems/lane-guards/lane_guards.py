#!/usr/bin/env python3
"""Lane guards — recurrence guards for parallel-lane PR work.

Author and owner: Raylene "Ray" — Juss & Co. Framework: never-fail-twice
(every fix ships its recurrence guard). Implanted 2026-12-20 after the
THINK-TANK #75/#76 duplicate-carrier merge and the redteam audit of the
Dec 20 lanes. Four guards, one file, stdlib only:

1. dup-check   Diff-level duplicate-carrier detection. Before a lane creates
               a PR, compare its intended file set + added lines against every
               open PR in the repo. Title similarity is never evidence.
               Plus a claim-the-fix registry: a lane claims repo+files before
               creating; a second claim on overlapping files is refused.
2. census      Exact-head check-runs census with pagination completeness
               asserted (total_count vs fetched, all pages) before any
               full-bar claim. A truncated census refuses, never rounds up.
3. merge-gate  Self-checking merge: re-reads the PR head and the exact-head
               census itself at merge time and refuses on any failed or
               pending check, unclassified skip, or stale/moved head.
               A merge script that doesn't re-read checks is not a gate.
4. skip citations  Every classified skip must cite the workflow condition
               and the diff-not-triggering evidence. Receipt rendering
               refuses an uncited skip.

Transport is the authenticated GitHub MCP connector CLI
(/opt/hatch/bin/github). Unauthenticated api.github.com is never used:
it rate-limits mid-census and silently truncates.
"""
import argparse, json, os, subprocess, sys

OWNER = "jussray"
GH = "/opt/hatch/bin/github"


class GuardRefusal(Exception):
    """A guard refused. The refusal is the guard working, not an error."""


# ---------------------------------------------------------------- transport
def mcp_read(tool, args):
    out = subprocess.run(
        [GH, "call-read-tool", "--name", tool,
         "--arguments-json", json.dumps(args)],
        capture_output=True, text=True, timeout=120)
    if out.returncode != 0:
        raise GuardRefusal(f"connector read failed: {tool} {out.stderr[:200]}")
    d = json.loads(out.stdout)
    return json.loads(d["result"]["content"][0]["text"])


def mcp_write(tool, args):
    out = subprocess.run(
        [GH, "call-tool", "--name", tool,
         "--arguments-json", json.dumps(args)],
        capture_output=True, text=True, timeout=180)
    if out.returncode != 0:
        raise GuardRefusal(f"connector write failed: {tool} {out.stderr[:300]}")
    return json.loads(out.stdout)


# ---------------------------------------------------------------- guard 2
def fetch_all_check_runs(repo, pr_number, fetch_page=None, per_page=100):
    """Fetch every page of check runs. Assert completeness or refuse.

    fetch_page(page) -> {"total_count": int, "check_runs": [...]} is
    injectable for tests; default reads through the connector.
    """
    if fetch_page is None:
        def fetch_page(page):
            return mcp_read("pull_request_read", {
                "owner": OWNER, "repo": repo, "pullNumber": pr_number,
                "method": "get_check_runs", "perPage": per_page, "page": page})
    runs, page, total = [], 1, None
    seen = set()
    while True:
        d = fetch_page(page)
        if total is None:
            total = d["total_count"]
            if type(total) is not int or total <= 0:
                raise GuardRefusal("census has no positive check count")
        elif d["total_count"] != total:
            raise GuardRefusal(
                f"census total_count moved mid-read ({total} -> "
                f"{d['total_count']}): checks are being created; re-census")
        for check in d["check_runs"]:
            check_id = check.get("id")
            if type(check_id) is not int or check_id in seen:
                raise GuardRefusal("census contains missing or repeated check ID")
            seen.add(check_id)
        runs.extend(d["check_runs"])
        if len(runs) >= total:
            break
        if not d["check_runs"]:
            raise GuardRefusal(
                f"census truncated: fetched {len(runs)} of total_count "
                f"{total}, page {page} empty. No full-bar claim from a "
                f"partial census.")
        page += 1
        if page > 50:
            raise GuardRefusal("census pagination runaway (>50 pages)")
    if len(runs) != total:
        raise GuardRefusal(
            f"census incomplete: fetched {len(runs)} != total_count {total}")
    return {"total_count": total, "fetched": len(runs), "pages": page,
            "runs": runs}


def dedupe_latest(runs):
    """Latest run per check name governs (SKIPPED != PROVEN law)."""
    latest = {}
    for r in runs:
        if r["name"] not in latest or r["id"] > latest[r["name"]]["id"]:
            latest[r["name"]] = r
    return latest


# ---------------------------------------------------------------- guard 4
SKIP_CLASSES = ("skipped-by-condition", "skipped-by-needs-chain",
                "cancelled-superseded", "cancelled-unproven")


def classify_census(census, skip_citations=None):
    """Classify a complete census. Returns verdict dict.

    skip_citations: {check_name: {"class": ..., "condition": ...,
    "diff_evidence": ...}}. A skipped/cancelled check with no citation is
    UNCLASSIFIED and blocks the full bar. Only skipped-by-condition with
    both citations counts as proven; needs-chain and cancelled-unproven
    never count (implant the check instead).
    """
    runs = census["runs"]
    ids = [r.get("id") for r in runs]
    if (not runs or census["total_count"] != len(runs)
            or census["fetched"] != len(runs)
            or any(type(i) is not int for i in ids)
            or len(set(ids)) != len(ids)):
        raise GuardRefusal("cannot classify an empty or incomplete census")
    skip_citations = skip_citations or {}
    latest = dedupe_latest(runs)
    failed, pending, proven_skips, blocking_skips = [], [], [], []
    success = 0
    for name, r in sorted(latest.items()):
        status, concl = r["status"], r.get("conclusion")
        if status != "completed":
            pending.append(name)
        elif concl == "success":
            success += 1
        elif concl == "cancelled":
            blocking_skips.append((name, "cancelled check is not conditional skip proof"))
        elif concl == "skipped":
            cite = skip_citations.get(name)
            if not cite:
                blocking_skips.append((name, "UNCLASSIFIED — no citation"))
            elif cite.get("class") not in SKIP_CLASSES:
                blocking_skips.append(
                    (name, f"unknown skip class {cite.get('class')!r}"))
            elif cite["class"] == "skipped-by-condition":
                if not cite.get("condition") or not cite.get("diff_evidence"):
                    blocking_skips.append((name,
                        "skipped-by-condition without workflow-condition "
                        "+ diff-not-triggering citations"))
                else:
                    proven_skips.append((name, cite))
            else:
                blocking_skips.append((name,
                    f"{cite['class']} is not proof — implant/re-trigger "
                    f"the check on the exact head"))
        else:
            failed.append((name, concl))
    full_bar = not failed and not pending and not blocking_skips
    return {"total_count": census["total_count"],
            "fetched": census["fetched"], "pages": census["pages"],
            "deduped": len(latest), "success": success,
            "failed": failed, "pending": pending,
            "proven_skips": proven_skips, "blocking_skips": blocking_skips,
            "full_bar": full_bar}


def render_receipt(repo, pr_number, head_sha, verdict):
    """Receipt text. Refuses to render a full-bar claim that isn't one,
    and refuses any proven skip missing its citations (guard 4)."""
    lines = [f"{repo} #{pr_number} @ {head_sha[:10]} census: "
             f"total_count={verdict['total_count']} "
             f"fetched={verdict['fetched']} pages={verdict['pages']} "
             f"deduped={verdict['deduped']} success={verdict['success']} "
             f"failed={len(verdict['failed'])} "
             f"pending={len(verdict['pending'])}"]
    for name, cite in verdict["proven_skips"]:
        if not cite.get("condition") or not cite.get("diff_evidence"):
            raise GuardRefusal(
                f"skip citation missing for {name}: a classified skip "
                f"without workflow condition + diff evidence does not "
                f"enter a receipt")
        lines.append(f"  skip {name} [{cite['class']}] "
                     f"condition: {cite['condition']} | "
                     f"diff evidence: {cite['diff_evidence']}")
    for name, why in verdict["blocking_skips"]:
        lines.append(f"  BLOCKING skip {name}: {why}")
    for name, concl in verdict["failed"]:
        lines.append(f"  FAILED {name}: {concl}")
    for name in verdict["pending"]:
        lines.append(f"  PENDING {name}")
    lines.append("FULL BAR" if verdict["full_bar"] else "NOT FULL BAR")
    return "\n".join(lines)


# ---------------------------------------------------------------- guard 1
def added_lines(patch):
    """Normalized added lines from a unified diff patch (diff-level, never
    title-level). Context and removals are not intent."""
    out = set()
    for line in (patch or "").splitlines():
        if line.startswith("+") and not line.startswith("+++"):
            norm = " ".join(line[1:].split())
            if norm:
                out.add(norm)
    return out


def diff_overlap(mine_files, theirs_files):
    """mine/theirs: {filename: patch}. Returns overlap evidence dict or
    None. Duplicate = shared file AND (added-line subset either way OR
    Jaccard >= 0.5 on shared-file added lines). Shared file alone is a
    collision warning, not proof of same fix."""
    shared = sorted(set(mine_files) & set(theirs_files))
    if not shared:
        return None
    evidence = {"shared_files": shared, "duplicate": False, "detail": []}
    for f in shared:
        a, b = added_lines(mine_files[f]), added_lines(theirs_files[f])
        if not a or not b:
            continue
        inter = a & b
        jaccard = len(inter) / len(a | b)
        subset = a <= b or b <= a
        if subset or jaccard >= 0.5:
            evidence["duplicate"] = True
            evidence["detail"].append(
                f"{f}: added-line overlap {len(inter)}/{len(a | b)} "
                f"(jaccard {jaccard:.2f}, subset={subset})")
    return evidence


def dup_check(repo, mine_files, open_prs=None, fetch_files=None):
    """Compare an intended change against every open PR in the repo.
    Raises GuardRefusal on a diff-level duplicate; returns warnings for
    shared-file collisions that are not the same fix."""
    if open_prs is None:
        open_prs = mcp_read("list_pull_requests", {
            "owner": OWNER, "repo": repo, "state": "open", "perPage": 100})
        if len(open_prs) >= 100:
            raise GuardRefusal(
                f"{repo} has >=100 open PRs: dup-check page truncated, "
                f"refusing to certify no-duplicate from a partial list")
    if fetch_files is None:
        def fetch_files(number):
            files = mcp_read("pull_request_read", {
                "owner": OWNER, "repo": repo, "pullNumber": number,
                "method": "get_files"})
            return {f["filename"]: f.get("patch") or "" for f in files}
    warnings = []
    for pr in open_prs:
        theirs = fetch_files(pr["number"])
        ev = diff_overlap(mine_files, theirs)
        if ev and ev["duplicate"]:
            raise GuardRefusal(
                f"DUPLICATE CARRIER: intended change duplicates open "
                f"{repo} #{pr['number']} ({pr.get('title','')!r}) at diff "
                f"level — {'; '.join(ev['detail'])}. Join that carrier or "
                f"stage behind it. Do not create a second carrier.")
        if ev:
            warnings.append(
                f"{repo} #{pr['number']} shares files "
                f"{ev['shared_files']} but added lines differ — collision "
                f"risk, not same fix; sequence the merges")
    return warnings


def claim_fix(registry_path, repo, files, lane, intent):
    """Claim-the-fix registry. A lane claims repo+files before creating a
    carrier; an overlapping live claim from another lane is refused.
    Registry is a JSON list on disk shared by the batch's lanes."""
    claims = []
    if os.path.exists(registry_path):
        claims = json.load(open(registry_path))
    for c in claims:
        if c["repo"] == repo and c["lane"] != lane and \
                set(c["files"]) & set(files):
            raise GuardRefusal(
                f"FIX ALREADY CLAIMED: {c['lane']} holds {repo} "
                f"{sorted(set(c['files']) & set(files))} "
                f"({c['intent']!r}). Join or stage behind that lane.")
    claims = [c for c in claims
              if not (c["repo"] == repo and c["lane"] == lane)]
    claims.append({"repo": repo, "files": sorted(files), "lane": lane,
                   "intent": intent})
    os.makedirs(os.path.dirname(os.path.abspath(registry_path)),
                exist_ok=True)
    json.dump(claims, open(registry_path, "w"), indent=2)
    return claims


# ---------------------------------------------------------------- guard 3
def merge_gate(repo, pr_number, expected_head, skip_citations=None,
               execute=False, fetch_pr=None, fetch_page=None,
               do_merge=None):
    """Self-checking merge. Re-reads head + exact-head census itself and
    refuses on: moved/stale head, failed checks, pending checks,
    unclassified or unproven skips, incomplete census. Only a full-bar
    verdict reaches the merge call, with expectedHeadSha pinned.
    execute=False (default) is a dry run that still does every read."""
    if fetch_pr is None:
        def fetch_pr():
            return mcp_read("pull_request_read", {
                "owner": OWNER, "repo": repo, "pullNumber": pr_number,
                "method": "get"})
    pr = fetch_pr()
    head = pr["head"]["sha"]
    if pr.get("merged"):
        raise GuardRefusal(f"{repo} #{pr_number} already merged — "
                           f"verify landed state, never re-fire")
    if pr["state"] != "open":
        raise GuardRefusal(f"{repo} #{pr_number} state={pr['state']}")
    if head != expected_head:
        raise GuardRefusal(
            f"STALE HEAD: expected {expected_head[:10]}, live head is "
            f"{head[:10]}. A successor head is a new candidate: re-audit "
            f"and re-census before any merge.")
    census = fetch_all_check_runs(repo, pr_number, fetch_page=fetch_page)
    verdict = classify_census(census, skip_citations)
    receipt = render_receipt(repo, pr_number, head, verdict)
    if not verdict["full_bar"]:
        raise GuardRefusal(f"merge refused, not full bar:\n{receipt}")
    if not execute:
        return {"merged": False, "dry_run": True, "receipt": receipt}
    if do_merge is None:
        def do_merge():
            return mcp_write("merge_pull_request", {
                "owner": OWNER, "repo": repo, "pullNumber": pr_number,
                "mergeMethod": "squash", "expectedHeadSha": head})
    result = do_merge()
    return {"merged": True, "receipt": receipt, "result": result}


# ---------------------------------------------------------------- CLI
def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("census")
    p.add_argument("repo"); p.add_argument("pr", type=int)
    p.add_argument("--skip-citations", help="JSON file: name -> citation")

    p = sub.add_parser("dup-check")
    p.add_argument("repo")
    p.add_argument("--files", required=True,
                   help="JSON file: {filename: patch} of intended change")

    p = sub.add_parser("claim")
    p.add_argument("registry"); p.add_argument("repo")
    p.add_argument("--lane", required=True)
    p.add_argument("--intent", required=True)
    p.add_argument("files", nargs="+")

    p = sub.add_parser("merge-gate")
    p.add_argument("repo"); p.add_argument("pr", type=int)
    p.add_argument("--expected-head", required=True)
    p.add_argument("--skip-citations")
    p.add_argument("--execute", action="store_true",
                   help="actually merge after the gate passes")

    a = ap.parse_args(argv)
    try:
        if a.cmd == "census":
            cites = json.load(open(a.skip_citations)) \
                if a.skip_citations else None
            from engineering_evidence import bind_census, EvidenceRefusal
            def read_pr():
                return mcp_read("pull_request_read", {
                    "owner": OWNER, "repo": a.repo, "pullNumber": a.pr,
                    "method": "get"})
            before = read_pr()
            census = fetch_all_check_runs(a.repo, a.pr)
            after = read_pr()
            try:
                head = bind_census(before, census, after)
            except EvidenceRefusal as exc:
                raise GuardRefusal(str(exc)) from exc
            verdict = classify_census(census, cites)
            print(render_receipt(a.repo, a.pr, head, verdict))
            return 0 if verdict["full_bar"] else 2
        if a.cmd == "dup-check":
            mine = json.load(open(a.files))
            for w in dup_check(a.repo, mine):
                print("WARN", w)
            print("dup-check clean: no diff-level duplicate among open PRs")
            return 0
        if a.cmd == "claim":
            claim_fix(a.registry, a.repo, a.files, a.lane, a.intent)
            print(f"claimed {a.repo} {a.files} for {a.lane}")
            return 0
        if a.cmd == "merge-gate":
            cites = json.load(open(a.skip_citations)) \
                if a.skip_citations else None
            out = merge_gate(a.repo, a.pr, a.expected_head, cites,
                             execute=a.execute)
            print(out["receipt"])
            print("MERGED" if out["merged"] else "DRY RUN — gate passes")
            return 0
    except GuardRefusal as e:
        print(f"GUARD REFUSAL: {e}", file=sys.stderr)
        return 3


if __name__ == "__main__":
    sys.exit(main())
