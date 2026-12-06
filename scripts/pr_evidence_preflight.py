"""Offline format check matching Repo Reality Evidence; not factual verification."""
import argparse
import re
from pathlib import Path

REQUIRED = ("Scope", "Verification", "Evidence", "Limits", "Rollback")

def missing_sections(body):
    # Hidden machine receipts and template comments are not visible evidence.
    body = re.sub(r"<!--.*?(?:-->|\Z)", "", body, flags=re.S)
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
