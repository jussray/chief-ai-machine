#!/usr/bin/env bash
# Collect available job evidence even when base observation fails. Preserve failure.
set -euo pipefail
status=0
node ci-history/observe.mjs || status=$?
node scripts/enrich-workflow-history-cli.mjs
exit "$status"
