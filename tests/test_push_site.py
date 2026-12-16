from pathlib import Path
import subprocess

import pytest

from scripts.push_site import pending_entries, plan_batches, push_site


def _init_repo(tmp_path: Path) -> tuple[Path, Path]:
    bare = tmp_path / 'remote.git'
    subprocess.run(['git', 'init', '--bare', str(bare)], check=True, capture_output=True)
    work = tmp_path / 'work'
    subprocess.run(['git', 'init', '-b', 'main', str(work)], check=True, capture_output=True)
    subprocess.run(['git', 'config', 'user.email', 'test@example.com'], cwd=work, check=True)
    subprocess.run(['git', 'config', 'user.name', 'Test'], cwd=work, check=True)
    subprocess.run(['git', 'remote', 'add', 'origin', str(bare)], cwd=work, check=True)
    (work / 'README.txt').write_text('init\n')
    subprocess.run(['git', 'add', 'README.txt'], cwd=work, check=True)
    subprocess.run(['git', 'commit', '-m', 'init'], cwd=work, check=True, capture_output=True)
    subprocess.run(['git', 'push', '-u', 'origin', 'main'], cwd=work, check=True, capture_output=True)
    return work, bare


def test_plan_batches_splits_below_limit_and_rejects_oversized_file(tmp_path):
    for name, size in [('a.bin', 600), ('b.bin', 600), ('c.bin', 300)]:
        (tmp_path / name).write_bytes(b'x' * size)
    entries = [('??', 'a.bin'), ('??', 'b.bin'), ('??', 'c.bin')]
    batches = plan_batches(entries, tmp_path, max_bytes=1000)
    assert batches == [['a.bin'], ['b.bin', 'c.bin']]

    with pytest.raises(ValueError, match='exceeds batch limit'):
        plan_batches(entries, tmp_path, max_bytes=500)


def test_push_site_batches_additions_and_deletions(tmp_path):
    work, bare = _init_repo(tmp_path)
    (work / 'README.txt').unlink()
    for i in range(4):
        (work / f'tile_{i}.rc').write_bytes(b'0' * 400)

    count = push_site(work, 'Release test', max_bytes=900)
    assert count == 2
    assert pending_entries(work) == []

    log = subprocess.check_output(['git', 'log', '--oneline', 'main'], cwd=bare).decode().splitlines()
    assert len(log) == 3  # init + 2 batches
    assert 'batch 2/2' in log[0]
    assert 'batch 1/2' in log[1]
