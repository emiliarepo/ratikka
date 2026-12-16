"""Overnight traffic simulation & jam-detection harness.

Repeatedly executes network scenarios via `qa/flow_sweep.mjs` across routes,
days, times of day, and simulation rates (15/60 Hz), logging every run to a
JSONL ledger and maintaining a deduplicated summary of detected jams and
reproducer commands.

Example:
  .venv/bin/python qa/jam_watch.py --hours 8 --rates 15,60 --no-recovery
  .venv/bin/python qa/jam_watch.py --max-runs 10 --route 9-0
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import random
import signal
import subprocess
import time

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_LOG = ROOT / '.local/qa/jam-watch.jsonl'
DEFAULT_SUMMARY = ROOT / '.local/qa/jam-watch-summary.json'


def git_head() -> str:
    try:
        return subprocess.check_output(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT).decode().strip()
    except Exception:
        return 'unknown'


def list_network_cases(route_prefix: str | None = None) -> list[str]:
    out = subprocess.check_output(['node', 'qa/flow_sweep.mjs', '--network', '--list'], cwd=ROOT).decode()
    cases: list[str] = []
    for line in out.splitlines():
        line = line.strip()
        if not line:
            continue
        row = json.loads(line)
        cid = row['id']
        if route_prefix and not (cid.startswith(route_prefix + ',') or cid.startswith(route_prefix + '-')):
            continue
        cases.append(cid)
    return cases


def classify_result(payload: dict | None, returncode: int, timed_out: bool) -> tuple[str, str | None]:
    if timed_out:
        return 'timeout', 'case timed out'
    if payload is None:
        return 'error', f'no JSON output (exit {returncode})'
    failure = payload.get('failure')
    if failure:
        if str(failure) == 'empty street replay':
            return 'skip', 'empty street replay'
        return 'jam', str(failure)
    if payload.get('stalledLoop'):
        return 'jam', 'stalled wait-for loop'
    if payload.get('roadStall'):
        return 'jam', 'road blocked for 30 seconds'
    if returncode != 0:
        return 'error', f'nonzero exit {returncode}'
    return 'pass', None


def run_case(case_id: str, hz: int, no_recovery: bool, timeout_s: float) -> dict:
    cmd = ['node', 'qa/flow_sweep.mjs', f'--case={case_id}', f'--hz={hz}']
    if no_recovery:
        cmd.append('--no-recovery')
    started = time.monotonic()
    timed_out = False
    payload: dict | None = None
    returncode = 0
    stderr_tail = ''
    try:
        proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=timeout_s)
        returncode = proc.returncode
        stderr_tail = (proc.stderr or '').strip()[-400:]
        for line in reversed((proc.stdout or '').splitlines()):
            line = line.strip()
            if line.startswith('{') and line.endswith('}'):
                try:
                    payload = json.loads(line)
                    break
                except json.JSONDecodeError:
                    pass
    except subprocess.TimeoutExpired:
        timed_out = True
        returncode = 124
    elapsed = round(time.monotonic() - started, 2)
    status, reason = classify_result(payload, returncode, timed_out)
    record = {
        'ts': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'commit': git_head(),
        'id': case_id,
        'hz': hz,
        'noRecovery': no_recovery,
        'status': status,
        'reason': reason,
        'elapsedS': elapsed,
        'command': ' '.join(cmd),
    }
    if payload:
        for key in ('longest', 'roadWait', 'railWait', 'yieldWait', 'stalledLoop', 'roadStall'):
            if key in payload and payload[key] is not None:
                record[key] = payload[key]
    if stderr_tail and status != 'pass':
        record['stderr'] = stderr_tail
    return record


def update_summary(summary_path: Path, records: list[dict]) -> dict:
    counts = {'total': len(records), 'pass': 0, 'skip': 0, 'jam': 0, 'timeout': 0, 'error': 0}
    findings: dict[str, dict] = {}
    for rec in records:
        st = rec.get('status', 'error')
        counts[st] = counts.get(st, 0) + 1
        if st not in ('pass', 'skip'):
            dedup_key = f"{rec.get('id')}|{rec.get('hz')}|{rec.get('reason')}"
            if dedup_key not in findings:
                findings[dedup_key] = {
                    'id': rec.get('id'),
                    'hz': rec.get('hz'),
                    'status': st,
                    'reason': rec.get('reason'),
                    'command': rec.get('command'),
                    'firstSeen': rec.get('ts'),
                    'occurrences': 1,
                }
            else:
                findings[dedup_key]['occurrences'] += 1
    summary = {
        'updatedAt': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'counts': counts,
        'uniqueFindings': len(findings),
        'findings': list(findings.values()),
    }
    summary_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = summary_path.with_suffix('.json.tmp')
    tmp.write_text(json.dumps(summary, indent=2) + '\n')
    tmp.replace(summary_path)
    return summary


def load_existing_records(log_path: Path) -> list[dict]:
    if not log_path.is_file():
        return []
    out: list[dict] = []
    for line in log_path.read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            out.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return out


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--hours', type=float, default=0.0, help='Stop after N hours (0 = run until --max-runs or full cycle)')
    parser.add_argument('--max-runs', type=int, default=0, help='Maximum number of scenarios to execute (0 = unlimited)')
    parser.add_argument('--rates', default='15,60', help='Comma-separated simulation rates (15,60)')
    parser.add_argument('--route', default=None, help='Optional route or direction prefix filter (e.g. 9 or 9-0)')
    parser.add_argument('--no-recovery', action='store_true', help='Disable emergency road recovery during sweep')
    parser.add_argument('--timeout', type=float, default=120.0, help='Per-case timeout in seconds (default 120)')
    parser.add_argument('--seed', type=int, default=42, help='Deterministic shuffle seed')
    parser.add_argument('--log', type=Path, default=DEFAULT_LOG, help='JSONL log path')
    parser.add_argument('--summary', type=Path, default=DEFAULT_SUMMARY, help='Rolled-up JSON summary path')
    args = parser.parse_args(argv)

    rates = [int(r.strip()) for r in args.rates.split(',') if r.strip()]
    cases = list_network_cases(args.route)
    if not cases:
        raise SystemExit(f'No network scenarios matched route filter {args.route!r}')

    schedule = [(cid, hz) for hz in rates for cid in cases]
    rng = random.Random(args.seed)
    rng.shuffle(schedule)

    args.log.parent.mkdir(parents=True, exist_ok=True)
    records = load_existing_records(args.log)
    deadline = time.monotonic() + args.hours * 3600.0 if args.hours > 0 else None
    stop = False

    def handle_stop(_sig, _frame):
        nonlocal stop
        stop = True

    signal.signal(signal.SIGINT, handle_stop)
    signal.signal(signal.SIGTERM, handle_stop)

    executed = 0
    idx = 0
    while not stop:
        if args.max_runs > 0 and executed >= args.max_runs:
            break
        if deadline is not None and time.monotonic() >= deadline:
            break
        if args.hours <= 0 and args.max_runs <= 0 and idx >= len(schedule):
            break
        cid, hz = schedule[idx % len(schedule)]
        idx += 1
        rec = run_case(cid, hz, args.no_recovery, args.timeout)
        with args.log.open('a', encoding='utf-8') as fh:
            fh.write(json.dumps(rec, separators=(',', ':')) + '\n')
        records.append(rec)
        summary = update_summary(args.summary, records)
        executed += 1
        print(f"[{executed}] {rec['status'].upper():7s} {cid} @{hz}Hz ({rec['elapsedS']}s)"
              + (f" — {rec['reason']}" if rec['reason'] else ''), flush=True)

    summary = update_summary(args.summary, records)
    print(f"Done: {executed} run(s) this session | total={summary['counts']['total']} "
          f"pass={summary['counts']['pass']} jam={summary['counts']['jam']} "
          f"uniqueFindings={summary['uniqueFindings']} -> {args.summary}")
    return 1 if summary['counts']['jam'] > 0 else 0


if __name__ == '__main__':
    raise SystemExit(main())
