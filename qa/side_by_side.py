"""Run commands from standard input side by side, one on each line, on all processors or with --jobs 1 in turn.

    python3 qa/side_by_side.py <<< $'node qa/metro_rides.mjs STAGE\nnode qa/metro_transfers.mjs STAGE'

Prints the whole output of each when it ends, and ends with 1 when one of them failed.
"""
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor, as_completed
import os
import shlex
import subprocess
import sys
import time


def run(line):
    start = time.monotonic()
    done = subprocess.run(shlex.split(line), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace')
    return line, done.returncode, done.stdout, round(time.monotonic()-start)


def main(lines, jobs=None):
    lines = [line for line in map(str.strip, lines) if line]
    if not lines:
        raise SystemExit('No commands')
    failed, rows = [], []
    with ThreadPoolExecutor(jobs or os.cpu_count()) as pool:
        for job in as_completed([pool.submit(run, line) for line in lines]):
            line, code, text, seconds = job.result()
            # GitHub folds what stands in a group. A failure stays open.
            print(f'{"FAILED with "+str(code) if code else "::group::good"} after {seconds} s: {line}\n{text.rstrip()}', flush=True)
            if not code:
                print('::endgroup::', flush=True)
            failed += [line] if code else []
            rows.append((seconds, line))
    print(f'\n{len(lines)-len(failed)} of {len(lines)} good. The longest:', *(f'  {s} s, {line}' for s, line in sorted(rows, reverse=True)[:5]), sep='\n')
    if failed:
        print('Failed:', *failed, sep='\n  ')
    return int(bool(failed))


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('--jobs', type=int, help='how many at once, or one for each processor')
    sys.exit(main(sys.stdin, parser.parse_args().jobs))
