"""Break the compiled traffic code on purpose and require a check to notice.

Each file in qa/mutations lists faults as a text replacement in the output of
`npm run build`, with the check that has to fail. The faults go into copies in
a temporary directory, never into web/.

    python3 qa/mutate_traffic.py [file names or parts of a fault's name]
"""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def copy(target: Path):
    """The parts of the build the checks load. Node follows links, so scripts are copied."""
    def skip(folder, names):
        return [n for n in names if (Path(folder) / n).is_file() and not n.endswith(('.js', '.json'))]
    (target / 'web').mkdir(parents=True)
    for part in (ROOT / 'web').iterdir():
        if part.name in ('city', 'vendor'):
            (target / 'web' / part.name).symlink_to(part.resolve())
        elif part.is_dir():
            shutil.copytree(part, target / 'web' / part.name, ignore=skip)
        elif part.suffix == '.js':
            shutil.copy(part, target / 'web')
    for folder in ('tests', 'qa'):
        (target / folder).mkdir()
        for part in (ROOT / folder).iterdir():
            if part.is_dir():
                (target / folder / part.name).symlink_to(part)
            elif part.suffix in ('.mjs', '.py'):
                shutil.copy(part, target / folder)
    shutil.copy(ROOT / 'package.json', target)
    (target / 'node_modules').symlink_to((ROOT / 'node_modules').resolve())


def run(check: str, folder: Path) -> list[str]:
    """Names of the tests that fail, or `could not run` with the reason."""
    if check.endswith('.py'):
        command = [sys.executable, '-m', 'pytest', '-q', '-p', 'no:cacheprovider', check]
        failure = r'^FAILED \S+::(\S+)'
    else:
        command = ['node', '--test', '--test-reporter=tap', check]
        failure = r'^\s*not ok \d+ - (.*?)(?: #.*)?$'
    done = subprocess.run(command, cwd=folder, text=True, capture_output=True, timeout=900)
    failed = re.findall(failure, done.stdout, re.M)
    if done.returncode and not failed:
        return ['could not run: ' + (done.stdout + done.stderr)[-400:]]
    return failed


def attempt(fault: dict) -> tuple[bool, str]:
    with tempfile.TemporaryDirectory(prefix='mutation-') as folder:
        target = Path(folder) / 'game'
        copy(target)
        script = target / 'web' / fault['file']
        text = script.read_text()
        if text.count(fault['from']) != 1:
            return False, f"found {text.count(fault['from'])} times in web/{fault['file']}"
        script.write_text(text.replace(fault['from'], fault['to']))
        failed = run(fault['check'], target)
    wanted = fault['fails']
    return any(wanted in name for name in failed), '; '.join(failed) or 'nothing failed'


def main() -> int:
    wanted = sys.argv[1:]
    faults = [{**fault, 'group': path.stem} for path in sorted((ROOT / 'qa/mutations').glob('*.json'))
              for fault in json.loads(path.read_text())]
    faults = [f for f in faults if not wanted or any(w == f['group'] or w in f['name'] for w in wanted)]
    if not faults:
        print('No such fault')
        return 1
    bad = 0
    for check in sorted({f['check'] for f in faults}):
        failed = run(check, ROOT)
        bad += bool(failed)
        print('sound   ' if not failed else 'BROKEN  ', check, *failed)
    if bad:
        return 1
    with ThreadPoolExecutor(2) as pool:
        for fault, (caught, witness) in zip(faults, pool.map(attempt, faults)):
            bad += not caught
            print('caught  ' if caught else 'MISSED  ', f"{fault['group']}: {fault['name']} -> {witness}", flush=True)
    return int(bad > 0)


if __name__ == '__main__':
    raise SystemExit(main())
