import unittest
from engineering_evidence import bind_census, EvidenceRefusal

HEAD = 'a' * 40
OTHER = 'b' * 40


def pr(head=HEAD, base=OTHER, state='open'):
    return {'state': state, 'head': {'sha': head}, 'base': {'sha': base}}


def census(*heads):
    return {'total_count': len(heads), 'fetched': len(heads), 'pages': 1,
            'runs': [{'id': i, 'head_sha': h} for i, h in enumerate(heads, 1)]}


class EvidenceTests(unittest.TestCase):
    def test_stable_exact_head(self):
        self.assertEqual(bind_census(pr(), census(HEAD, HEAD), pr()), HEAD)

    def test_moving_head(self):
        with self.assertRaises(EvidenceRefusal):
            bind_census(pr(), census(HEAD), pr(head=OTHER))

    def test_moving_base(self):
        with self.assertRaises(EvidenceRefusal):
            bind_census(pr(), census(HEAD), pr(base=HEAD))

    def test_mixed_check_heads(self):
        with self.assertRaises(EvidenceRefusal):
            bind_census(pr(), census(HEAD, OTHER), pr())

    def test_missing_check_head(self):
        with self.assertRaises(EvidenceRefusal):
            bind_census(pr(), census(None), pr())

    def test_closed_pr(self):
        with self.assertRaises(EvidenceRefusal):
            bind_census(pr(), census(HEAD), pr(state='closed'))

    def test_empty_census(self):
        with self.assertRaises(EvidenceRefusal):
            bind_census(pr(), census(), pr())

    def test_invalid_head(self):
        with self.assertRaises(EvidenceRefusal):
            bind_census(pr(head='main'), census('main'), pr(head='main'))

    def test_partial_census(self):
        data = census(HEAD)
        data['total_count'] = 2
        with self.assertRaises(EvidenceRefusal):
            bind_census(pr(), data, pr())

    def test_duplicate_check_ids(self):
        data = census(HEAD, HEAD)
        data['runs'][1]['id'] = 1
        with self.assertRaises(EvidenceRefusal):
            bind_census(pr(), data, pr())


if __name__ == '__main__':
    unittest.main()
