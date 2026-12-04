# Exact run evidence

Read-only GitHub Actions job evidence. Select an existing run ID, exact source SHA, exact workflow path, and explicit source/live job names. Both groups must be nonempty and disjoint. A skipped, cancelled, missing, duplicate, stale, or unreadable job is never proof. The run is read before and after the paginated latest-job listing to reject changes during inspection. Earlier successful jobs reused by GitHub during retries are evidence for that same run/head, not necessarily re-execution. A passing receipt means only that the named jobs and run passed, not that production is independently healthy. No deployment, access, merge or issue-close authorization is issued.

Run local synthetic tests: `node --test ops/exact-run-evidence/contract.test.mjs`. Manual workflow readback needs only repository Actions read access; it does not read logs or Cloudflare secrets. Rollback: revert this additive commit; existing deployment and proof gates are unchanged.
