import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from scripts.repo_reality_receipt import build_receipt, main

HEAD = 'a' * 40
OTHER = 'b' * 40

class ReceiptTests(unittest.TestCase):
    def receipt(self, observed=HEAD, event='pull_request', missing=(), preflight='success'):
        return build_receipt(repository='jussray/founder-control-room', event=event, expected=HEAD, observed=observed, run_id='123', attempt='2', missing=missing, preflight=preflight)

    def test_exact_head_verifies_identity_only(self):
        result = self.receipt()
        self.assertEqual(result['checks']['checkout']['status'], 'VERIFIED')
        self.assertEqual(result['checks']['pr_evidence']['status'], 'VERIFIED')
        self.assertEqual(result['checks']['pr_claims']['status'], 'USER-REPORTED')
        self.assertEqual(result['checks']['runtime']['status'], 'UNKNOWN')
        self.assertFalse(result['authorizesMerge'])
        self.assertFalse(result['authorizesDeployment'])

    def test_wrong_head_cannot_verify_evidence(self):
        result = self.receipt(observed=OTHER)
        self.assertEqual(result['checks']['checkout']['status'], 'FAILED')
        self.assertEqual(result['checks']['pr_evidence']['status'], 'UNKNOWN')

    def test_missing_sections_fail(self):
        self.assertEqual(self.receipt(missing=('Limits',), preflight='failure')['checks']['pr_evidence']['status'], 'FAILED')

    def test_skipped_or_failed_validator_is_not_green(self):
        for status in ('skipped', 'cancelled', 'failure', ''):
            self.assertNotEqual(self.receipt(preflight=status)['checks']['pr_evidence']['status'], 'VERIFIED')

    def test_push_does_not_claim_pr_checks(self):
        self.assertEqual(self.receipt(event='push')['checks']['pr_evidence']['status'], 'NOT_APPLICABLE')

    def test_invalid_identity_fails_closed(self):
        with self.assertRaises(ValueError):
            build_receipt(repository='x', event='push', expected='abc', observed='abc', run_id='123', attempt='1', missing=(), preflight='success')

    def failed_observation(self, payload, git_result):
        with tempfile.TemporaryDirectory() as directory:
            previous = Path.cwd()
            try:
                os.chdir(directory)
                Path('event.json').write_text(payload, encoding='utf-8')
                env = {
                    'GITHUB_EVENT_NAME': 'pull_request',
                    'GITHUB_EVENT_PATH': 'event.json',
                    'GITHUB_REPOSITORY': 'jussray/Sekret-Bip',
                    'EXPECTED_HEAD_SHA': HEAD, 'GITHUB_RUN_ID': '123',
                    'GITHUB_RUN_ATTEMPT': '2', 'EVIDENCE_PREFLIGHT_OUTCOME': 'success',
                }
                with patch.dict(os.environ, env, clear=True), patch(
                    'scripts.repo_reality_receipt.subprocess.run',
                    side_effect=git_result if isinstance(git_result, Exception) else None,
                    return_value=git_result,
                ):
                    with self.assertRaises(SystemExit) as caught:
                        main()
                    self.assertEqual(caught.exception.code, 1)
                receipt = json.loads(Path('artifacts/repo-reality-receipt.json').read_text())
                self.assertFalse(receipt['authorizesMerge'])
                self.assertFalse(receipt['authorizesDeployment'])
                return receipt
            finally:
                os.chdir(previous)

    def test_malformed_event_preserves_failed_receipt(self):
        for payload in ('{', '[]', '{"pull_request": null}', '{"pull_request": {"body": 42}}'):
            with self.subTest(payload=payload):
                result = self.failed_observation(payload, subprocess.CompletedProcess([], 0, HEAD, ''))
                self.assertEqual(result['checks']['checkout']['status'], 'VERIFIED')
                self.assertEqual(result['checks']['pr_evidence']['status'], 'FAILED')
                self.assertEqual(result['checks']['pr_evidence']['observationError'], 'PR_EVENT_UNAVAILABLE')
                self.assertEqual(result['checks']['pr_claims']['status'], 'UNKNOWN')

    def test_git_observation_failure_preserves_unknown_receipt(self):
        body = '\n\n'.join('### ' + label + '\nSubstantive scoped explanation.' for label in ('Scope', 'Verification', 'Evidence', 'Limits', 'Rollback'))
        for error in (FileNotFoundError('git'), subprocess.TimeoutExpired('git', 10)):
            with self.subTest(error=type(error).__name__):
                result = self.failed_observation(json.dumps({'pull_request': {'body': body}}), error)
                self.assertEqual(result['checks']['checkout']['status'], 'UNKNOWN')
                self.assertEqual(result['checks']['checkout']['observationError'], 'CHECKOUT_OBSERVATION_UNAVAILABLE')
                self.assertEqual(result['checks']['pr_evidence']['status'], 'UNKNOWN')

if __name__ == '__main__':
    unittest.main()
