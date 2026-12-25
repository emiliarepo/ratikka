from datetime import datetime, timezone

from qa.open_issues import problems


def issue(number, body='', written='2026-12-24T10:00:00Z', labels=(), comments=()):
    return dict(number=number, title='', body=body, createdAt=written, lastEditedAt=None, labels=list(labels),
                comments=[dict(createdAt=c) for c in comments])


def pull(number, body, merged='2026-12-24T12:00:00Z'):
    return dict(number=number, body=body, mergedAt=merged, state='MERGED' if merged else 'OPEN')


def test_only_issues_that_somebody_should_close_or_shorten_are_listed():
    issues = [issue(1), issue(2, comments=['2026-12-24T13:00:00Z']), issue(3), issue(4, '- [x] a\n- [X] b'), issue(5, '- [x] a\n- [ ] b'),
              issue(6, labels=['needs new city']), issue(7, labels=['needs new city']), issue(8, written='2026-12-10T10:00:00Z'),
              issue(9, written='2026-12-10T10:00:00Z', labels=['ideas']), issue(12), issue(13, labels=['needs new city', 'feature']), issue(794, labels=['needs new city'])]
    pulls = [pull(21, 'Part of #1'), pull(22, 'Part of #2'), pull(23, 'Part of #3'), pull(24, 'Part of #3', None),
             pull(25, 'Part of #7', None), pull(26, 'Part of #120. See #12.')]
    found = {i['number']: wrong for i, wrong in problems(issues, pulls, datetime(2026, 12, 25, tzinfo=timezone.utc))}
    # The second has a comment after the merge, the third a step still open, and nobody named the twelfth as solved.
    assert found == {1: ['#21 merged since anybody wrote here: close it, or say what is left'], 4: ['every box is ticked'],
                     6: ['a map fault that nobody works on: make it a line in #794'],
                     8: ['nobody wrote here for a week: still true?']}
