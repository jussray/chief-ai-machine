#!/usr/bin/env bash
set -euo pipefail
guard=$(cd "$(dirname "$0")" && pwd)/verify-worker-build-root.sh
repo=$(mktemp -d); trap 'rm -rf "$repo"' EXIT
cd "$repo"; git init -q; git -c user.name=fixture -c user.email=fixture@example.invalid commit --allow-empty -qm initial
sha=$(git rev-parse HEAD)
if bash "$guard" "$sha" /workers/alias wrangler.jsonc; then exit 1; fi
mkdir -p workers/alias; printf '{}' > workers/alias/wrangler.jsonc; touch workers/alias/worker.mjs
git add .; git -c user.name=fixture -c user.email=fixture@example.invalid commit -qm source
head=$(git rev-parse HEAD)
bash "$guard" "$head" /workers/alias wrangler.jsonc worker.mjs
if bash "$guard" "$sha" /workers/alias wrangler.jsonc; then exit 1; fi
if bash "$guard" "$head" /workers/alias missing.mjs; then exit 1; fi
if bash "$guard" "$head" /workers/alias ../alias/worker.mjs; then exit 1; fi
printf '5 build-root cases passed\n'
