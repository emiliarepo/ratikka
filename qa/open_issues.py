"""List the open issues that somebody should close or shorten: python3 qa/open_issues.py

Finds issues whose steps were merged and nobody said what is left, those with every box ticked, those that nobody
touched for a week, and small map faults with an issue of their own. Needs the GitHub command line, signed in. Changes nothing.
"""
from datetime import datetime, timedelta, timezone
import json
import re
import subprocess

MAP_FAULTS = 794  # The one list of faults in the map
QUERY = '''query($owner:String!,$name:String!,$endCursor:String){repository(owner:$owner,name:$name){
issues(states:OPEN,first:100,after:$endCursor){pageInfo{hasNextPage endCursor} nodes{number title body createdAt lastEditedAt
labels(first:20){nodes{name}} comments(last:1){nodes{createdAt}}}}}}'''


def run(*args):
    return subprocess.run(args, stdout=subprocess.PIPE, text=True, check=True).stdout


def when(text):
    return datetime.fromisoformat(text.replace('Z', '+00:00'))


def last_word(issue):
    """When somebody last wrote in an issue."""
    times = [issue['createdAt'], issue['lastEditedAt'], *(c['createdAt'] for c in issue['comments'])]
    return max(when(t) for t in times if t)


def names(pull):
    """The issues that a pull request is a step of, or solves."""
    lists = re.findall(r'\b(?:Part of|Fixes|Closes):?\s+(#\d+(?:(?:,| and|, and) #\d+)*)', pull['body'] or '', re.I)
    return {int(n) for found in lists for n in re.findall(r'\d+', found)}


def problems(issues, pulls, now):
    """Each issue with what is wrong with it."""
    out = []
    for issue in issues:
        number, wrong, wrote = issue['number'], [], last_word(issue)
        steps = [p for p in pulls if number in names(p)]
        merged = [p['number'] for p in steps if p['mergedAt'] and when(p['mergedAt']) > wrote]
        if merged and not any(p['state'] == 'OPEN' for p in steps):
            wrong.append(', '.join(f'#{n}' for n in sorted(merged))+' merged since anybody wrote here: close it, or say what is left')
        boxes = re.findall(r'^\s*[-*] \[([ xX])\]', issue['body'] or '', re.M)
        if boxes and ' ' not in boxes:
            wrong.append('every box is ticked')
        if 'needs new city' in issue['labels'] and 'feature' not in issue['labels'] and number != MAP_FAULTS and not steps:
            wrong.append(f'a map fault that nobody works on: make it a line in #{MAP_FAULTS}')
        if now-wrote > timedelta(days=7) and 'ideas' not in issue['labels'] and not wrong:
            wrong.append('nobody wrote here for a week: still true?')
        if wrong:
            out.append((issue, wrong))
    return out


def main():
    owner, name = json.loads(run('gh', 'repo', 'view', '--json', 'nameWithOwner'))['nameWithOwner'].split('/')
    pages = run('gh', 'api', 'graphql', '--paginate', '-F', f'owner={owner}', '-F', f'name={name}', '-f', f'query={QUERY}',
                '--jq', '.data.repository.issues.nodes[]')
    issues = [i | dict(labels=[n['name'] for n in i['labels']['nodes']], comments=i['comments']['nodes'])
              for i in map(json.loads, pages.splitlines())]
    pulls = json.loads(run('gh', 'pr', 'list', '--state', 'all', '--limit', '500', '--json', 'number,state,mergedAt,body'))
    found = problems(issues, pulls, datetime.now(timezone.utc))
    for issue, wrong in sorted(found, key=lambda f: f[0]['number']):
        print(f'#{issue["number"]} {issue["title"]}\n    '+'; '.join(wrong))
    print(f'\n{len(issues)} open, {len(found)} need somebody')


if __name__ == '__main__':
    main()
