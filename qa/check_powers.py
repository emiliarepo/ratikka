"""Powers in shaders whose base can fall below zero. WGSL leaves the result open there, and some graphics cards give no number at all."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
OPEN, CLOSE = '([{', ')]}'


def end(code: str, at: int) -> int:
    """Where the bracket closes whose inside starts at `at`."""
    depth = 1
    while at < len(code):
        depth += (code[at] in OPEN) - (code[at] in CLOSE)
        if not depth:
            break
        at += 1
    return at


def start(code: str, at: int) -> int:
    """Where the chain of calls begins that ends before `at`."""
    depth = 0
    while at:
        c = code[at - 1]
        if c in CLOSE:
            depth += 1
        elif c in OPEN:
            if not depth:
                break
            depth -= 1
        elif not depth and not (c.isalnum() or c in '_$.'):
            break
        at -= 1
    return at


def parts(code: str) -> list[str]:
    found, depth = [''], 0
    for c in code:
        depth += (c in OPEN) - (c in CLOSE)
        if c == ',' and not depth:
            found.append('')
        else:
            found[-1] += c
    return found


def unsafe(code: str) -> list[tuple[int, str]]:
    found = []
    for m in re.finditer(r'(\.?)\bpow\(', code):
        before = start(code, m.start()) if m[1] else m.start()
        if code[before:m.start()] == 'Math':
            continue
        given = ([code[before:m.start()]] if m[1] else []) + parts(code[m.end():end(code, m.end())])
        base, power = (''.join(x.split()) for x in given[:2])
        line = code.count('\n', 0, m.start()) + 1
        if power == '2':
            found.append((line, f'write {base} squared as .pow2(), which takes any number'))
        # The product of two unit vectors can come out just above 1.
        taken = re.fullmatch(r'(?:one|float\(1\))\.sub\(((?:abs|max)\(.*\))\)', base) \
            or re.fullmatch(r'(.*(?:\.abs\(\)|\.max\(0\))|abs\(.*\))\.oneMinus\(\)', base)
        if taken and not re.search(r'\.(min|clamp)\([^()]*\)$', taken[1]):
            found.append((line, f'limit {taken[1]} to 1 before it is taken from 1'))
    return found


def main() -> None:
    errors = [f'{path.relative_to(ROOT).as_posix()}:{line}: {fault}' for path in sorted((ROOT / 'src').rglob('*.ts'))
              for line, fault in unsafe(path.read_text(encoding='utf-8'))]
    if errors:
        sys.exit('A power of a number below zero is undefined in WGSL.\n' + '\n'.join(errors))
    print('No shader raises a number that can fall below zero in one of the known ways.')


if __name__ == '__main__':
    main()
