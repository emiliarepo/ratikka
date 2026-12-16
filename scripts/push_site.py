"""Commit and push a staged ChatGPT Site checkout in size-bounded batches.

ChatGPT Sites enforces a 64 MiB per-push limit on its Git remote. A full city
refresh in `.local/sites/helsinki` can exceed 170 MiB, so this helper splits
staged/untracked/deleted paths into deterministic commits strictly under
`--max-mb` (default 40 MiB) and pushes each batch in order.
"""
import argparse
from pathlib import Path
import subprocess
import sys

DEFAULT_MAX_BYTES = 40 * 1024 * 1024


def _git(repo: Path, *args: str) -> bytes:
    return subprocess.check_output(['git', *args], cwd=repo)


def pending_entries(repo: Path) -> list[tuple[str, str]]:
    """Return sorted (status, relpath) entries from `git status --porcelain -z`."""
    raw = _git(repo, 'status', '--porcelain', '-z', '-uall')
    if not raw:
        return []
    parts = raw.split(b'\x00')
    out: list[tuple[str, str]] = []
    i = 0
    while i < len(parts):
        entry = parts[i]
        i += 1
        if not entry:
            continue
        code = entry[:2].decode('utf-8', errors='replace')
        path = entry[3:].decode('utf-8', errors='surrogateescape')
        if code[0] in ('R', 'C') or code[1] in ('R', 'C'):
            # Rename/copy emits a second NUL-terminated source path; include both.
            if i < len(parts) and parts[i]:
                old_path = parts[i].decode('utf-8', errors='surrogateescape')
                out.append(('D ', old_path))
                i += 1
        out.append((code, path))
    return sorted(out, key=lambda item: item[1])


def plan_batches(entries: list[tuple[str, str]], repo: Path, max_bytes: int = DEFAULT_MAX_BYTES) -> list[list[str]]:
    """Group relative paths into deterministic batches each <= `max_bytes`."""
    if max_bytes <= 0:
        raise ValueError('max_bytes must be positive')
    batches: list[list[str]] = []
    current: list[str] = []
    current_bytes = 0
    for _code, rel in entries:
        full = repo / rel
        size = full.stat().st_size if full.exists() and full.is_file() else 0
        if size > max_bytes:
            raise ValueError(f'Single file {rel} ({size} bytes) exceeds batch limit ({max_bytes} bytes)')
        if current and current_bytes + size > max_bytes:
            batches.append(current)
            current = []
            current_bytes = 0
        current.append(rel)
        current_bytes += size
    if current:
        batches.append(current)
    return batches


def push_site(repo: Path, message: str, max_bytes: int = DEFAULT_MAX_BYTES,
              remote: str = 'origin', branch: str | None = None, dry_run: bool = False) -> int:
    entries = pending_entries(repo)
    if not entries:
        print(f'{repo}: working tree clean, nothing to push.')
        return 0
    batches = plan_batches(entries, repo, max_bytes=max_bytes)
    target_branch = branch or _git(repo, 'rev-parse', '--abbrev-ref', 'HEAD').decode().strip()
    total = len(batches)
    for idx, paths in enumerate(batches, 1):
        batch_bytes = sum((repo / p).stat().st_size for p in paths if (repo / p).is_file())
        label = f'{message} (batch {idx}/{total})' if total > 1 else message
        print(f'[{idx}/{total}] {len(paths)} files ({batch_bytes / (1024 * 1024):.1f} MiB): {label}', flush=True)
        if dry_run:
            continue
        subprocess.run(['git', 'add', '-A', '--', *paths], cwd=repo, check=True)
        # Skip if staging produced no diff (e.g., already-deleted stale path).
        diff = subprocess.run(['git', 'diff', '--cached', '--quiet'], cwd=repo)
        if diff.returncode == 0:
            continue
        subprocess.run(['git', 'commit', '-m', label], cwd=repo, check=True)
        subprocess.run(['git', 'push', remote, target_branch], cwd=repo, check=True)
    return total


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', nargs='?', default='.local/sites/helsinki',
                        help='Path to the staged ChatGPT Site Git checkout')
    parser.add_argument('--message', '-m', default='Publish RATIKKA web edition',
                        help='Commit message prefix for each batch')
    parser.add_argument('--max-mb', type=float, default=40.0,
                        help='Max uncompressed MiB per commit/push batch (default 40; remote limit is 64)')
    parser.add_argument('--remote', default='origin', help='Git remote name (default: origin)')
    parser.add_argument('--branch', default=None, help='Target branch (default: current HEAD branch)')
    parser.add_argument('--dry-run', action='store_true', help='Print planned batches without committing or pushing')
    args = parser.parse_args(argv)
    push_site(Path(args.repo), args.message, int(args.max_mb * 1024 * 1024),
              remote=args.remote, branch=args.branch, dry_run=args.dry_run)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
