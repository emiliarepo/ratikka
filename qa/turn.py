"""Take turns with work that fills the computer: python3 qa/turn.py browser|heavy|quick [--urgent] [--alone] COMMAND...

First come, first served, for all worktrees of this repository together. Urgent jobs go first, but not before one that
has waited 45 minutes. `browser` is for anything that opens one,
`heavy` for city builds, long tests and films. What takes under half a minute needs no turn. Keep a turn to a few minutes, and never put one kind inside the other.
`quick` is one more browser for pictures without a city, such as qa.lineup. It ends a command after 90 seconds.
`build` is what `npm run build` and `npm run typecheck` take by themselves.
`python3 qa/turn.py tests FILES...` runs client tests, two files at a time and one call at a time in each worktree.
`python3 qa/turn.py report` sums up how long everybody waited and worked.
Two browsers run side by side. With under 3 GB of memory free no third one starts, and a build waits while three
other jobs run. Whoever measures time takes `--alone`: nobody else in that line runs meanwhile.
A file named `pause` in .local/turns lets nobody new start.
"""
from argparse import REMAINDER, ArgumentParser
from collections import defaultdict
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import shutil
from statistics import median
import signal
import subprocess
import sys
from time import sleep, time, time_ns

WINDOWS = os.name == 'nt'
if WINDOWS:
    import ctypes
    import msvcrt
else:
    import fcntl

# How many run at once, always and while the computer has room.
SLOTS = {'browser': (2, 3), 'heavy': (2, 3), 'quick': (1, 1), 'tests': (1, 1), 'build': (2, 2)}
QUICK = 90
# With fewer GB than this free, the next browser or type check could end somebody's browser.
LOW = 3
# Seconds after which an ordinary job counts as urgent, or a busy night of urgent ones would keep it waiting for ever.
PATIENCE = 45 * 60
if WINDOWS:
    # Measured with 12 GB on the card and 32 GB beside it. A fourth browser fills both and gains nothing.
    SLOTS['browser'] = (3, 3)


def home():
    """One folder for all worktrees, beside the shared .git."""
    common = subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], text=True)
    return Path(common.strip()).parent / '.local/turns'


def room():
    """A third of the memory and a quarter of the processor are free. The load average would not tell."""
    if sys.platform != 'darwin':
        return False
    out = lambda *args: subprocess.run(args, stdout=subprocess.PIPE, text=True).stdout
    memory = re.search(r'free percentage: (\d+)', out('memory_pressure', '-Q'))
    idle = re.findall(r'([\d.]+)% idle', out('top', '-l', '2', '-n', '0'))
    return bool(memory and idle) and int(memory[1]) >= 35 and float(idle[-1]) >= 25


def free():
    """GB of memory that a new process could have."""
    if WINDOWS:
        state = (ctypes.c_uint64 * 8)()
        ctypes.cast(state, ctypes.POINTER(ctypes.c_uint32))[0] = ctypes.sizeof(state)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(state)
        return state[2] / 2**30
    if sys.platform == 'darwin':
        out = lambda *args: subprocess.run(args, stdout=subprocess.PIPE, text=True).stdout
        share = re.search(r'free percentage: (\d+)', out('memory_pressure', '-Q'))
        return int(share[1]) / 100 * int(out('sysctl', '-n', 'hw.memsize')) / 2**30 if share else LOW
    return int(re.search(r'MemAvailable: +(\d+)', Path('/proc/meminfo').read_text())[1]) / 2**20


def crowded(folder, kind):
    """Whether memory is short and enough runs already. Something always runs, so whoever waits gets a turn."""
    browsers = 'browser', 'quick'
    lines, most = {'build': ((*browsers, 'heavy', 'build'), 3)}.get(kind, (browsers, 2))
    if kind not in (*browsers, 'build') or free() >= LOW:
        return False
    return sum(held(ticket) for line in lines for ticket in (folder / line).glob('run-*')) >= most


def lock(file, wait=True):
    """Keep a file until it is closed or the process ends."""
    if not WINDOWS:
        return fcntl.flock(file, fcntl.LOCK_EX | (0 if wait else fcntl.LOCK_NB))
    while True:
        try:
            file.seek(0)
            return msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            if not wait:
                raise BlockingIOError from None
            sleep(.02)


def held(path):
    """Whether the process of a ticket lives. The system frees its lock however it ends."""
    try:
        with path.open() as file:
            lock(file, wait=False)
    except FileNotFoundError:
        return False
    except BlockingIOError:
        return True
    path.unlink(missing_ok=True)
    return False


@contextmanager
def door(folder):
    """Only one ticket at a time is drawn, or looks whether it is its turn."""
    with (folder / 'door').open('w') as file:
        lock(file)
        yield


@contextmanager
def turn(folder, kind, urgent=False, has_room=room, step=1, alone=False):
    """Wait for a turn and keep it. Gives the seconds waited."""
    line = folder / kind
    line.mkdir(parents=True, exist_ok=True)
    began, looked, extra = time(), 0, False
    with door(folder):
        name = f'{0 if urgent else 1}-{time_ns()}-{os.getpid()}{"-alone" if alone else ""}'
        ticket = line / name
        file = ticket.open('w')
        lock(file)
    try:
        while True:
            with door(folder):
                if name[0] == '1' and time() - began > PATIENCE:
                    name = '0' + name[1:]
                    if WINDOWS:
                        file.close()
                    ticket = ticket.rename(line / name)
                    if WINDOWS:
                        file = ticket.open('w')
                        lock(file)
                others = [p for p in line.iterdir() if p != ticket and held(p)]
                running = sum(p.name.startswith('run-') for p in others)
                before = [p.name for p in others if p.name.startswith('run-') or p.name < name]
                ahead = len(before)
                few, most = (1, 1) if alone or any(n.endswith('-alone') for n in before) else SLOTS[kind]
                if not (folder / 'pause').exists() and (ahead < few or extra and ahead < most) and not crowded(folder, kind):
                    # Windows renames no open file. Nobody else looks while the door is shut.
                    if WINDOWS:
                        file.close()
                    ticket = ticket.rename(line / f'run-{name}')
                    if WINDOWS:
                        file = ticket.open('w')
                        lock(file)
                    break
            # Only who is next in line looks for room, and not all the time.
            extra = ahead == running < most and time() - looked > 15 and has_room()
            if ahead == running and time() - looked > 15:
                looked = time()
            if not extra:
                sleep(step)
        yield time() - began
    finally:
        if WINDOWS:
            with door(folder):
                file.close()
                ticket.unlink(missing_ok=True)
        else:
            ticket.unlink(missing_ok=True)
            file.close()


def start(command, env):
    """Start the command behind everything else on the computer."""
    if not WINDOWS:
        return subprocess.Popen(['nice', '-n', '15', *command], env=env)
    # Git brings sh and nice, but only its own shell finds them. Python would read our files as cp1252.
    git = Path(subprocess.check_output(['git', '--exec-path'], text=True).strip()).parents[2]
    env = {**env, 'PYTHONUTF8': '1', 'PATH': os.pathsep.join([env['PATH'], str(git / 'bin'), str(git / 'usr/bin')])}
    command = [shutil.which(command[0], path=env['PATH']) or command[0], *command[1:]]
    child = subprocess.Popen(command, env=env, creationflags=subprocess.BELOW_NORMAL_PRIORITY_CLASS)
    # A job that ends with this process, so that a stopped turn leaves no browser behind.
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    kernel.CreateJobObjectW.restype = ctypes.c_void_p
    job = ctypes.c_void_p(kernel.CreateJobObjectW(None, None))
    limits = (ctypes.c_uint32 * 36)()
    limits[4] = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    if not (kernel.SetInformationJobObject(job, 9, limits, ctypes.sizeof(limits))
            and kernel.AssignProcessToJobObject(job, ctypes.c_void_p(int(child._handle)))):
        child.kill()
        raise ctypes.WinError(ctypes.get_last_error())
    return child


def work(folder, kind, command, urgent=False, alone=False):
    inside = os.environ.get('RATIKKA_TURN')
    # A build inside another turn belongs to it. GitHub's machines do one thing at a time.
    if inside == kind or kind == 'build' and (inside or os.environ.get('CI')):
        return subprocess.call([shutil.which(command[0]) or command[0], *command[1:]])
    if inside:
        raise SystemExit(f'This runs inside a {inside} turn. Take a {kind} turn after it, or the two wait for each other.')
    with turn(folder, kind, urgent, alone=alone) as waited:
        began = time()
        child = start(command, {**os.environ, 'RATIKKA_TURN': kind})
        for name in (signal.SIGINT, signal.SIGTERM) if WINDOWS else (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
            signal.signal(name, lambda number, _: child.terminate() if WINDOWS else child.send_signal(number))
        try:
            code = child.wait(QUICK if kind == 'quick' else None)
        except subprocess.TimeoutExpired:
            child.terminate()
            child.wait()
            print(f'Stopped after {QUICK} s, because others wait for this short line. Take a browser turn.', file=sys.stderr)
            code = 124
        with (folder / 'log.jsonl').open('a') as log:
            log.write(json.dumps({'kind': kind, 'urgent': urgent, 'at': round(began), 'waited': round(waited),
                                  'ran': round(time() - began), 'code': code, 'command': ' '.join(command)[:160]}) + '\n')
    return code if code >= 0 else 128 - code


def report(folder):
    rows = defaultdict(list)
    log = folder / 'log.jsonl'
    for line in log.read_text().splitlines() if log.exists() else []:
        row = json.loads(line)
        rows[row['kind'] + (' urgent' if row['urgent'] else '')].append(row)
    for kind, group in sorted(rows.items()):
        waited, ran = ([row[key] for row in group] for key in ('waited', 'ran'))
        print(f'{kind}: {len(group)} turns, waited {sum(waited) / 3600:.1f} h (median {median(waited):.0f} s, '
              f'longest {max(waited)} s), worked {sum(ran) / 3600:.1f} h (median {median(ran):.0f} s), '
              f"{sum(row['code'] != 0 for row in group)} failed")


def main(argv):
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('kind', choices=[*SLOTS, 'report'])
    parser.add_argument('--urgent', action='store_true', help='Go ahead of those who wait. Only when the lead asks for it')
    parser.add_argument('--alone', action='store_true', help='Nobody else in this line runs meanwhile. For measuring time')
    parser.add_argument('command', nargs=REMAINDER)
    # argparse would take a flag behind the kind for the command.
    words = argv[:]
    flags = []
    while len(words) > 1 and words[1] in ('--urgent', '--alone'):
        flags.append(words.pop(1))
    args = parser.parse_args(flags + words)
    if args.kind == 'report':
        return report(home())
    if not args.command:
        parser.error('Give a command')
    if args.kind == 'tests':
        # Every agent has a worktree, so each gets a line of its own.
        args.command = ['node', '--test', '--test-concurrency=2', *args.command]
        raise SystemExit(work(Path(__file__).resolve().parents[1] / '.local/turns', 'tests', args.command, args.urgent, args.alone))
    raise SystemExit(work(home(), args.kind, args.command, args.urgent, args.alone))


if __name__ == '__main__':
    main(sys.argv[1:])
