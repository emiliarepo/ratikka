"""Print why a program of macOS crashed and where, from its .ips report.

    python3 qa/crash_stack.py REPORT.ips
"""
import json
import sys


def frames(rows, images):
    for row in rows[:40]:
        image = images[row['imageIndex']].get('name', '?') if row.get('imageIndex', -1) < len(images) else '?'
        place = f"{row['symbol']} + {row.get('symbolLocation', 0)}" if 'symbol' in row else hex(row.get('imageOffset', 0))
        print(f'  {image}  {place}'[:300])


def main():
    with open(sys.argv[1], encoding='utf-8', errors='replace') as file:
        file.readline()
        report = json.load(file)
    print(report.get('procName'), 'from', report.get('procLaunch'), 'to', report.get('captureTime'))
    for name in ('exception', 'termination', 'asi', 'asiBacktraces', 'vmSummary'):
        if name in report:
            print(f'{name}:', json.dumps(report[name])[:1500])
    images = report.get('usedImages', [])
    if 'lastExceptionBacktrace' in report:
        print('the exception was thrown at')
        frames(report['lastExceptionBacktrace'], images)
    threads, at = report.get('threads', []), report.get('faultingThread', 0)
    if at < len(threads):
        print('the thread that crashed:', threads[at].get('queue') or threads[at].get('name') or at)
        frames(threads[at].get('frames', []), images)


main()
