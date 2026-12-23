"""List the open pull requests that need somebody: python3 qa/open_prs.py

Finds conflicts, drafts that do not say what they wait for, work that another one or its target already contains,
deep stacks and those that nobody touched for a day. Needs the GitHub command line, signed in. Changes nothing.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import json
import re
import subprocess

FIELDS = 'number,title,isDraft,mergeable,baseRefName,headRefName,headRefOid,updatedAt,body'


def run(*args):
    return subprocess.run(args, stdout=subprocess.PIPE, text=True, check=True).stdout


def commits(pull):
    """What a pull request holds that main does not."""
    return set(run('git', 'rev-list', pull['headRefOid'], '^origin/main').split())


def below(pull, heads):
    """The branches of the open pull requests that this one stands on."""
    out, base = [], pull['baseRefName']
    while base in heads and base not in out:
        out.append(base)
        base = heads[base]['baseRefName']
    return out


def problems(pulls, now, held):
    """Each pull request with what is wrong with it. `held` has the commits of each, by number."""
    heads = {p['headRefName']: p for p in pulls}
    out = []
    for p in pulls:
        wrong = []
        if p['mergeable'] == 'CONFLICTING':
            wrong.append('conflicts with '+p['baseRefName'])
        if p['isDraft'] and not re.search(r'^Waiting for: *\S', p['body'], re.M):
            wrong.append('draft that does not say what it waits for')
        depth = len(below(p, heads))
        if depth > 1:
            wrong.append(f'{depth} others below it')
        holders = [q['number'] for q in pulls if q['headRefOid'] != p['headRefOid']
                   and p['headRefName'] not in below(q, heads) and p['headRefOid'] in held[q['number']]]
        if holders:
            wrong.append('already in '+', '.join(f'#{n}' for n in holders))
        if now-datetime.fromisoformat(p['updatedAt'].replace('Z', '+00:00')) > timedelta(days=1):
            wrong.append('untouched for a day')
        if wrong:
            out.append((p, wrong))
    return out


def main():
    pulls = json.loads(run('gh', 'pr', 'list', '--state', 'open', '--limit', '200', '--json', FIELDS))
    run('git', 'fetch', '-q', 'origin', 'main', *(f'refs/pull/{p["number"]}/head' for p in pulls))
    with ThreadPoolExecutor(4) as pool:
        held = dict(zip((p['number'] for p in pulls), pool.map(commits, pulls)))
    found = problems(pulls, datetime.now(timezone.utc), held)
    for p, wrong in sorted(found, key=lambda f: f[0]['number']):
        print(f'#{p["number"]} {p["title"]}\n    '+'; '.join(wrong))
    print(f'\n{len(pulls)} open, {len(found)} need somebody')


if __name__ == '__main__':
    main()
