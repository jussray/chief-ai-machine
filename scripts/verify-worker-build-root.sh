#!/usr/bin/env bash
set -euo pipefail
if (( $# < 3 )); then
  echo 'usage: verify-worker-build-root.sh SHA ROOT REQUIRED_FILE...' >&2
  exit 2
fi
sha=$1; root=${2#/}; shift 2
if [[ ! $sha =~ ^[0-9a-f]{40}$ ]] || [[ $(git rev-parse HEAD) != "$sha" ]]; then
  echo 'BLOCKED: exact checked-out SHA required' >&2; exit 1
fi
valid_path() { [[ -n $1 && $1 != /* && /$1/ != *'/../'* && /$1/ != *'/./'* && $1 != *//* ]]; }
if [[ -n $root ]] && { ! valid_path "$root" || [[ $(git cat-file -t "$sha:$root" 2>/dev/null || true) != tree ]]; }; then
  echo "BLOCKED: build root not found: $root" >&2; exit 1
fi
for file in "$@"; do
  if ! valid_path "$file"; then echo "BLOCKED: invalid file path: $file" >&2; exit 1; fi
  path=${root:+$root/}$file
  if [[ $(git cat-file -t "$sha:$path" 2>/dev/null || true) != blob ]]; then
    echo "BLOCKED: required build file missing: $path" >&2; exit 1
  fi
done
printf 'VERIFIED_SOURCE_ROOT sha=%s root=%s\n' "$sha" "${root:-/}"
