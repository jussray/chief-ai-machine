"""Offline format check matching Repo Reality Evidence; not factual verification."""
import argparse
import re
from pathlib import Path

REQUIRED = ("Scope", "Verification", "Evidence", "Limits", "Rollback")

def mask_fenced_headings(body):
    # Code examples and logs may contain heading-like text, not actual sections.
    fence = None
    lines = []
    for line in body.splitlines(keepends=True):
        marker = re.match(r"^ {0,3}(`{3,}|~{3,})([^\r\n]*)", line)
        if fence is not None:
            lines.append("    " + line)
            if (marker and marker[1][0] == fence[0]
                    and len(marker[1]) >= len(fence) and not marker[2].strip()):
                fence = None
        else:
            lines.append(line)
            if marker and (marker[1][0] != "`" or "`" not in marker[2]):
                fence = marker[1]
    return "".join(lines)

def missing_sections(body):
    # Hidden machine receipts and template comments are not visible evidence.
    body = re.sub(r"<!--.*?(?:-->|\Z)", "", body, flags=re.S)
    body = mask_fenced_headings(body)
    missing = []
    for label in REQUIRED:
        pattern = r"(?ims)^###\s+" + re.escape(label) + r"\s*$\n(.*?)(?=^###\s+|\Z)"
        match = re.search(pattern, body)
        value = match.group(1).strip() if match else ""
        if len(value) < 12 or value.lower() in {"not applicable", "pending", "tbd", "n/a"}:
            missing.append(label)
    return missing

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("body_file", type=Path)
    args = parser.parse_args()
    missing = missing_sections(args.body_file.read_text(encoding="utf-8"))
    if missing:
        raise SystemExit("PR evidence sections missing or uninformative: " + ", ".join(missing))
    print("PR has all five nonempty evidence sections. Claims remain unverified.")

if __name__ == "__main__":
    main()
