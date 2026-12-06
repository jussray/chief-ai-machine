# Control Room historical check observation

The read-only workflow is a companion to current incident and provider diagnostics. Dispatch from trusted main with an exact current main SHA or open same-repository PR head. An optional prior SHA must be a proven ancestor. The observer reads all check runs and the latest check set separately, bounds pagination, rejects head drift, and preserves superseded failed or cancelled attempts. It emits check IDs and classifications, never raw logs. Commit status contexts, required-check applicability, security adjudication, provider authentication, production witnesses and deployment are separate evidence gates. A passing check-run observation never authorizes merge or changes.

Run the source contract with `node --test scripts/control-room/check-history.test.mjs`. No production secret or provider write capability is used.
