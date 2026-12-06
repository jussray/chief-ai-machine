#!/usr/bin/env bash
# Exercise the actual CI entrypoint, not a duplicated shell fragment.
set -euo pipefail
runner="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/run-history-pipeline.sh"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cat > "$tmp/node" <<'STUB'
#!/usr/bin/env bash
case "$1" in
  ci-history/observe.mjs) printf 'BASE\n'; exit "$BASE_RESULT" ;;
  scripts/enrich-workflow-history-cli.mjs) printf 'ENRICH\n'; exit "$DETAIL_RESULT" ;;
  *) exit 97 ;;
esac
STUB
chmod +x "$tmp/node"
for base in 0 1; do
  for detail in 0 2; do
    actual=0
    output=$(PATH="$tmp:$PATH" BASE_RESULT="$base" DETAIL_RESULT="$detail" bash "$runner") || actual=$?
    expected=$base
    if [[ "$detail" != 0 ]]; then expected=$detail; fi
    if [[ "$actual" != "$expected" || "$output" != "$(printf '%s\n' BASE ENRICH)" ]]; then
      printf 'base=%s detail=%s expected=%s actual=%s output=%q\n' "$base" "$detail" "$expected" "$actual" "$output" >&2
      exit 1
    fi
    printf 'PASS base=%s detail=%s\n' "$base" "$detail"
  done
done
