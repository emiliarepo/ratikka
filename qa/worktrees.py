"""List the worktrees of this repository that could go: python3 qa/worktrees.py [--days 1] [--json FILE]

Shows size, age, unsaved work and what links into each one. It never deletes anything.
A worktree is only offered when it is clean, its commit is on the server, nobody touched it for --days,
no process runs in it, no other worktree lies in it and none links into it, the main one included. Sizes count shared copies (APFS clones) in full,
so less space comes free than the sum says. Ignored files, such as results in .local, are not looked at: do that yourself.
"""
from argparse import ArgumentParser
from concurrent.futures import ProcessPoolExecutor
import json
import os
from pathlib import Path
import subprocess
from time import time


def run(*args):
    return subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True).stdout


def parse(text):
    """The worktrees in `git worktree list --porcelain`. The first is the main one."""
    rows = []
    for block in text.strip().split('\n\n'):
        row = dict(line.partition(' ')[::2] for line in block.splitlines())
        rows.append({'path': row['worktree'], 'head': row.get('HEAD', ''), 'locked': 'locked' in row,
                     'branch': row.get('branch', '').removeprefix('refs/heads/')})
    return rows


def steps(link):
    """Every place that a chain of links goes through. Removing one of them breaks the chain."""
    found = set()
    while os.path.islink(link) and link not in found:
        link = os.path.normpath(os.path.join(os.path.realpath(os.path.dirname(link)), os.readlink(link)))
        found.add(link)
    return found | {os.path.realpath(link)}


def scan(folder):
    """Bytes on disk and every link that leaves the folder."""
    size, links, queue = 0, set(), [str(folder)]
    while queue:
        try:
            entries = list(os.scandir(queue.pop()))
        except OSError:
            continue
        for entry in entries:
            if entry.is_symlink():
                links |= {place for place in steps(entry.path) if not place.startswith(f'{folder}/')}
            elif entry.is_dir(follow_symlinks=False):
                queue.append(entry.path)
            else:
                try:
                    size += entry.stat(follow_symlinks=False).st_blocks * 512
                except OSError:
                    pass
    return size, links


def look(row):
    path = row['path']
    if not Path(path).is_dir():
        return {**row, 'gone': True, 'size': 0, 'links': set(), 'days': 0, 'unsaved': 0, 'pushed': True}
    gitdir = Path(run('git', '-C', path, 'rev-parse', '--absolute-git-dir').strip())
    touched = [f.stat().st_mtime for f in (gitdir / 'index', gitdir / 'logs/HEAD', Path(path), Path(path, '.local'))
               if f.exists()]
    size, links = scan(path)
    return {**row, 'gone': False, 'size': size, 'links': links, 'days': (time() - max(touched)) / 86400,
            'unsaved': len(run('git', '-C', path, 'status', '--porcelain').splitlines()),
            'pushed': bool(run('git', '-C', path, 'branch', '-r', '--contains', row['head']).strip())}


def reasons(row, rows, busy, days):
    """Why a worktree has to stay. An empty list means that it could go."""
    inside = lambda target: target == row['path'] or target.startswith(row['path'] + '/')
    linked = [Path(other['path']).name for other in rows if other is not row and any(map(inside, other['links']))]
    holds_others = [Path(other['path']).name for other in rows if other['path'].startswith(row['path'] + '/')]
    return [reason for reason, holds in (
        ('locked', row['locked']),
        ('process running', any(map(inside, busy))),
        ('linked from ' + ', '.join(linked), linked),
        ('holds ' + ', '.join(holds_others), holds_others),
        (f"{row['unsaved']} unsaved files", row['unsaved']),
        ('commit only here', not row['pushed']),
        (f"touched {row['days']:.1f} days ago", row['days'] < days),
    ) if holds]


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--days', type=float, default=1, help='Leave alone what was touched in this time')
    parser.add_argument('--json', type=Path, help='Also write every row to this file')
    args = parser.parse_args()
    with ProcessPoolExecutor(3) as pool:
        rows = list(pool.map(look, parse(run('git', 'worktree', 'list', '--porcelain'))))
    # The working folder of every process of this user.
    busy = {line[1:] for line in run('lsof', '-w', '-a', '-d', 'cwd', '-u', str(os.getuid()), '-Fn').splitlines()
            if line.startswith('n')}
    for row in rows:
        row['stays'] = reasons(row, rows, busy, args.days)
    del rows[0]
    rows = sorted((row for row in rows if not row['gone']), key=lambda row: -row['size'])
    for title, group in (('Could go', [r for r in rows if not r['stays']]), ('Stays', [r for r in rows if r['stays']])):
        print(f"{title}: {len(group)}, {sum(r['size'] for r in group) / 1e9:.1f} GB")
        for row in group:
            print(f"  {row['size'] / 1e9:6.2f} GB {row['days']:5.1f} d  {row['path']}  {row['branch'] or 'detached'}"
                  f"  {'; '.join(row['stays'])}")
    if args.json:
        args.json.write_text(json.dumps([{**row, 'links': sorted(row['links'])} for row in rows], indent=1))


if __name__ == '__main__':
    main()
