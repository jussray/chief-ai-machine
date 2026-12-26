"""Read-only evidence binding for Chief's lane census. No execution authority."""
import re


class EvidenceRefusal(ValueError):
    """The evidence is insufficient to label a census with a commit."""


def bind_census(before, census, after):
    """Return the exact head only when the entire observation agrees.

    Refuse missing or different check heads, including test-merge commits:
    these need their own explicitly scoped evidence, not an inferred label.
    This is evidence validation, not authorization or merge readiness.
    """
    try:
        if before['state'] != 'open' or after['state'] != 'open':
            raise EvidenceRefusal('PR must remain open during observation')
        head = before['head']['sha']
        base = before['base']['sha']
        if not all(isinstance(x, str) and re.fullmatch(r'[0-9a-f]{40}', x)
                   for x in (head, base)):
            raise EvidenceRefusal('missing exact head or base SHA')
        if after['head']['sha'] != head or after['base']['sha'] != base:
            raise EvidenceRefusal('PR head or base moved during observation')
        runs = census['runs']
        total = census['total_count']
        fetched = census['fetched']
        if (not isinstance(runs, list) or not runs or type(total) is not int
                or type(fetched) is not int or total != len(runs)
                or fetched != len(runs)):
            raise EvidenceRefusal('empty or incomplete check census')
        ids = set()
        for run in runs:
            check_id = run['id']
            if type(check_id) is not int or check_id <= 0 or check_id in ids:
                raise EvidenceRefusal('invalid or repeated check ID')
            ids.add(check_id)
            if run.get('head_sha') != head:
                raise EvidenceRefusal('check head is absent or not the exact PR head')
        return head
    except (KeyError, TypeError, AttributeError) as exc:
        raise EvidenceRefusal('malformed observation') from exc
