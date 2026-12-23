from datetime import datetime, timezone

from qa.open_prs import problems


def pull(number, base='main', **more):
    return dict(number=number, title='', isDraft=False, mergeable='MERGEABLE', baseRefName=base, headRefName=f'b{number}',
                headRefOid=f'h{number}', updatedAt='2026-12-24T10:00:00Z', body='') | more


def test_only_pull_requests_that_need_somebody_are_listed():
    pulls = [pull(1), pull(2, 'b1'), pull(3, 'b2'), pull(4, mergeable='CONFLICTING'), pull(5, isDraft=True, body='Waiting for: \n\n## Why'),
             pull(6, isDraft=True, body='Waiting for: pictures'), pull(7), pull(8, updatedAt='2026-12-22T10:00:00Z')]
    # The seventh is in the fourth. The first is in the second as well, which is only its stack.
    held = {p['number']: {p['headRefOid']} for p in pulls}
    held[4].add('h7')
    held[2].add('h1')
    found = problems(pulls, datetime(2026, 12, 24, 12, tzinfo=timezone.utc), held)
    assert {p['number']: wrong for p, wrong in found} == {
        3: ['2 others below it'], 4: ['conflicts with main'], 5: ['draft that does not say what it waits for'],
        7: ['already in #4'], 8: ['untouched for a day']}
