"""Check every order in which trains can move through the switches of a terminus and over a two-way stretch.

The model is qa/models/TrainYard.tla. TLC first compares its rules with the compiled separation.ts for every pair of
places, then tries every order of moves. Run from the repository root with Python 3.11+, Node 20+ and Java 11+,
after npm run build:

    python3 qa/verify_train_protocol.py [--faults] [--separation FILE]
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass, field
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
CODE = ROOT / 'web' / 'travel' / 'separation.js'
TLC = 'https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar'
SHA256 = '936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88'
RULES = ('Clears', 'Platforms', 'Switches', 'Starts')
YARD = '({"in"} \\X (1..4)) \\cup ({"start"} \\X (1..3))'
BACK = '{"in"} \\X (1..4)'
# Only lines that don't cross each other on the way in.
BESIDE = '{"in"} \\X (1..3)'
LINE = '{<<"east", 0>>, <<"west", 0>>}'


@dataclass(frozen=True)
class Fault:
    """A rule taken out of the compiled code, and the same rule of the model.

    Those without a rule are about moments between the places of the model. tests/train-yards.test.mts covers them.
    """
    name: str
    rule: str | None
    harm: str | None
    old: str
    new: str


FAULTS = [Fault(**row) for row in json.loads((ROOT / 'qa' / 'models' / 'train-faults.json').read_text())]


@dataclass
class Result:
    outcome: str  # clean, standstill, same place, waits for ever, or differs
    states: int = 0
    lines: list[str] = field(default_factory=list)


def tlc() -> Path:
    jar = ROOT / '.local' / 'tools' / 'tla2tools-1.7.4.jar'
    if not jar.is_file():
        jar.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(TLC, timeout=60) as answer:
            data = answer.read()
        if hashlib.sha256(data).hexdigest() != SHA256:
            raise SystemExit('The download of TLC is not the expected file')
        jar.write_bytes(data)
    if hashlib.sha256(jar.read_bytes()).hexdigest() != SHA256:
        raise SystemExit(f'{jar.name} is not the expected file')
    return jar


def broken(fault: Fault, folder: Path, code=CODE) -> Path:
    source = code.read_text()
    if source.count(fault.old) != 1:
        raise SystemExit(f'Cannot put in the fault "{fault.name}": update its text in FAULTS')
    path = folder / 'separation.mjs'
    source = source.replace(fault.old, fault.new)
    path.write_text(re.sub(r"from '(\.[^']+)'", lambda m: f"from '{(code.parent / m[1]).resolve().as_uri()}'", source))
    return path


def check(code=CODE, *, kinds=YARD, trains=4, off=(), again=False) -> Result:
    """Run TLC on the rules, without those in off."""
    jar = tlc()
    with tempfile.TemporaryDirectory() as name:
        folder = Path(name)
        shutil.copy(ROOT / 'qa' / 'models' / 'TrainYard.tla', folder)
        rules = subprocess.run(['node', 'qa/train-yard.mjs', str(code)], cwd=ROOT, text=True, stdout=subprocess.PIPE, check=True)
        (folder / 'CodeRules.tla').write_text(rules.stdout)
        (folder / 'Check.tla').write_text(
            f'---- MODULE Check ----\nEXTENDS TrainYard\nTheKinds == {kinds}\nASSUME Conforms\n====\n')
        names = ', '.join(f't{i+1}' for i in range(trains))
        (folder / 'Check.cfg').write_text('\n'.join([
            f'CONSTANTS\n  Trains = {{{names}}}\n  Kinds <- TheKinds\n  Again = {str(again).upper()}',
            *(f'  {rule} = {str(rule not in off).upper()}' for rule in RULES),
            'SPECIFICATION Spec\nINVARIANT Apart', 'PROPERTY NobodyWaits' if again else 'SYMMETRY Alike', '']))
        run = subprocess.run(['java', '-XX:+UseParallelGC', '-cp', str(jar), 'tlc2.TLC', '-workers', '3',
                              '-config', 'Check.cfg', 'Check'], cwd=folder, text=True, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT)
    out = run.stdout
    states = [int(n.replace(',', '')) for n in re.findall(r'([\d,]+) distinct states found', out)]
    if 'DIFFERENCES' in out:
        found = re.findall(r'<<\s*"(?:next place|start)".*?(?:TRUE|FALSE)\s*>>', out, re.S)
        return Result('differs', 0, [re.sub(r'\s+', ' ', row) for row in found])
    outcome = ('same place' if 'Invariant Apart is violated' in out else 'standstill' if 'Deadlock reached' in out else
               'waits for ever' if 'Temporal properties were violated' in out else
               'clean' if 'No error has been found' in out else None)
    if outcome is None:
        raise RuntimeError(out[-3000:])
    return Result(outcome, states[-1] if states else 0, story(out))


PLACES = {'in': ('before the queue', 'waits before the switches', 'enters the switches', 'waits before the last switches',
                 'passes the last switches', 'stands at the platform'),
          'out': ('stands at the platform', 'leaves the platform', 'is in the switches', 'has left the switches', 'is on the line'),
          'line': ('before the stretch', 'waits before the stretch', 'is on the stretch', 'has left the stretch', 'is on the line')}


def story(out: str) -> list[str]:
    """The path of a counterexample, one move of one train in each line."""
    before, lines = {}, []
    for state in re.split(r'State \d+: ', out)[1:]:
        at = dict(re.findall(r'(t\d) :> (\d+)', (re.search(r'/\\ at = (.*?)(?=\n/\\|\n\n|\Z)', state, re.S) or [''])[0]))
        route = dict((t, (d, k)) for t, d, k in re.findall(r'(t\d) :> <<"(\w+)", (\d)>>', (re.search(r'/\\ route = (.*?)(?=\n/\\|\n\n|\Z)', state, re.S) or [''])[0]))
        now = {t: (route[t], int(at[t])) for t in route if t in at}
        for t, ((way, k), i) in now.items():
            if before.get(t) == ((way, k), i) or not i:
                continue
            names = PLACES['line' if way in ('east', 'west') else way]
            lines.append(f'{t} ({way} {k}) ' + (names[i-1] if i <= len(names) else 'is gone'))
        before = now
    return lines


def report(name: str, result: Result, expected='clean') -> bool:
    good = result.outcome == expected
    print(f"{'ok  ' if good else 'FAIL'} {name}: {result.outcome}" + (f', {result.states:,} states' if result.states else ''))
    if not good or expected != 'clean' and result.outcome != 'differs':
        for line in result.lines[:40]:
            print('       ' + line)
    return good


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--separation', type=Path, default=CODE, help='another compiled separation.js')
    parser.add_argument('--faults', action='store_true', help='also take out each rule and expect to be told')
    options = parser.parse_args()
    good = [report('four trains at a terminus', check(options.separation)),
            report('four trains on a two-way stretch', check(options.separation, kinds=LINE)),
            report('three trains that come back, and nobody waits for ever', check(options.separation, kinds=BESIDE, trains=3, again=True)),
            # Two others can take turns without a gap. Each train runs once a day, so in the game that ends.
            report('known: a train that crosses the others waits while they keep coming', check(options.separation, kinds=BACK, trains=3, again=True), 'waits for ever'),
            report('three trains that come back on a two-way stretch', check(options.separation, kinds=LINE, trains=3, again=True))]
    if options.faults:
        with tempfile.TemporaryDirectory() as name:
            code = broken(FAULTS[0], Path(name), options.separation)
            good.append(report('three trains that all turn around, as at 9:37', check(code, kinds=BACK, trains=3, off=('Clears',)), 'standstill'))
    for fault in [f for f in FAULTS if f.rule] if options.faults else ():
        with tempfile.TemporaryDirectory() as name:
            code = broken(fault, Path(name), options.separation)
            good += [report(f'fault in the code: {fault.name}', check(code, trains=1), 'differs'),
                     report(f'the same fault in the model: {fault.name}', check(code, trains=3, off=(fault.rule,)), fault.harm)]
    return 0 if all(good) else 1


if __name__ == '__main__':
    raise SystemExit(main())
