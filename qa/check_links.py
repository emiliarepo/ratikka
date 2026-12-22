#!/usr/bin/env python3
"""Check that relative links in tracked Markdown reach a tracked file and heading."""
from pathlib import Path
from urllib.parse import unquote
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
FENCE = re.compile(r'^ {0,3}(`{3,}|~{3,}).*?^ {0,3}\1[`~]*[ \t]*$', re.S | re.M)
CODE = re.compile(r'(`+)(?!`).+?(?<!`)\1(?!`)', re.S)
LINK = re.compile(r'\]\(\s*<?([^)\s>]+)>?(?:\s+["\'][^)]*)?\)|^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)', re.M)
HEADING = re.compile(r'^ {0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$', re.M)


def tracked():
    out = subprocess.run(['git', 'ls-files', '-z'], cwd=ROOT, check=True, capture_output=True)
    return {name for name in out.stdout.decode().split('\0') if name}


def anchors(text):
    """Return the heading names GitHub generates for a page."""
    found = set(re.findall(r'<a\s+(?:id|name)="([^"]+)"', text))
    seen = {}
    for match in HEADING.finditer(FENCE.sub('', text)):
        name = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', match[1]).lower()
        name = re.sub(r'[^\w\- ]', '', name).replace(' ', '-')
        count = seen.get(name, 0)
        seen[name] = count + 1
        found.add(f'{name}-{count}' if count else name)
    return found


def broken(files, read):
    folders = {str(parent) for name in files for parent in Path(name).parents}
    names = {}
    for page in sorted(name for name in files if name.endswith('.md')):
        blank = lambda match: re.sub(r'[^\n]', ' ', match[0])
        text = CODE.sub(blank, FENCE.sub(blank, read(page)))
        for match in LINK.finditer(text):
            link = match[1] or match[2]
            if re.match(r'[a-z][a-z0-9+.-]*:|//', link, re.I):
                continue
            path, _, anchor = unquote(link).partition('#')
            path = path.partition('?')[0]
            parts = [] if path.startswith('/') else list(Path(page).parent.parts)
            for part in Path(path.lstrip('/')).parts:
                if part == '..' and parts and parts[-1] != '..':
                    parts.pop()
                else:
                    parts.append(part)
            target = '/'.join(parts) or '.' if path else page
            line = text.count('\n', 0, match.start(1) if match[1] else match.start(2)) + 1
            if target not in files and target not in folders:
                yield page, line, link, 'no tracked file'
            elif anchor and target.endswith('.md'):
                if target not in names:
                    names[target] = anchors(read(target))
                if anchor not in names[target]:
                    yield page, line, link, 'no such heading'


def main():
    files = {name for name in tracked() if (ROOT / name).is_file()}
    problems = list(broken(files, lambda name: (ROOT / name).read_text(encoding='utf-8')))
    for page, line, link, reason in problems:
        print(f'{page}:{line}: {link}: {reason}')
    if problems:
        print(f'{len(problems)} broken links. Point each one at the current guide in docs/README.md.')
        return 1
    print('Every relative Markdown link resolves.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
