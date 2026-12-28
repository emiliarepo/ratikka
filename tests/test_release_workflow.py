"""Exercise the publication decision without contacting the remote or writing a tag."""
import os
from pathlib import Path
import shutil
import subprocess

import pytest

WORKFLOW = Path(__file__).resolve().parents[1] / '.github/workflows/release.yml'
pytestmark = pytest.mark.skipif(not shutil.which('bash') or not shutil.which('jq'), reason='needs bash and jq')


def decide(tmp_path, *, fail='', before='a' * 40, event='push', previous='3.4.0', highest='3.4.0'):
    (tmp_path / 'package.json').write_text('{"version":"3.5.0"}')
    read = WORKFLOW.read_text().split('      - id: read\n')[1].split('        run: |\n')[1].split('\n  tag:')[0]
    stub = """
    git() {
      if [ "$1" = "$FAIL" ]; then return 128; fi
      case "$1" in
        fetch) return 0 ;;
        show) printf '{"version":"%s"}' "$PREVIOUS" ;;
        ls-remote) printf 'abc\\trefs/tags/v%s\\n' "$HIGHEST" ;;
        *) exit 127 ;;
      esac
    }
    """
    env = dict(os.environ, GITHUB_OUTPUT='outputs', EVENT=event, BEFORE=before, PREVIOUS=previous,
               HIGHEST=highest, FAIL=fail)
    return subprocess.run(['bash', '-e', '-c', stub + read], env=env, cwd=tmp_path, capture_output=True, text=True)


@pytest.mark.parametrize('command', ['fetch', 'show', 'ls-remote'])
def test_release_stops_when_git_cannot_confirm_versions(tmp_path, command):
    assert decide(tmp_path, fail=command).returncode != 0
    assert not (tmp_path / 'outputs').exists()


@pytest.mark.parametrize('options, expected', [
    ({}, ('true', 'true', 'true')),
    ({'highest': '3.6.0'}, ('true', 'true', 'false')),
    ({'previous': '3.5.0'}, ('false', 'false', 'true')),
    ({'event': 'workflow_dispatch', 'fail': 'fetch'}, ('false', 'true', 'true')),
    ({'before': '0' * 40, 'fail': 'fetch'}, ('false', 'false', 'true')),
])
def test_release_decision(tmp_path, options, expected):
    result = decide(tmp_path, **options)
    assert result.returncode == 0, result.stderr
    outputs = dict(line.split('=', 1) for line in (tmp_path / 'outputs').read_text().splitlines())
    assert outputs == dict(version='3.5.0', publish=expected[0], build=expected[1], newest=expected[2])


def publish_step(tmp_path, job, tags='', fail=False):
    next_job = 'web' if job == 'tag' else 'desktop'
    block = WORKFLOW.read_text().split(f'\n  {job}:\n')[1].split(f'\n  {next_job}:')[0]
    script = block.split('        run: |\n')[1]
    stub = """
    git() {
      [ "$1" = ls-remote ] || exit 127
      [ "$FAIL" = 0 ] || return 128
      for tag in $TAGS; do printf 'abc\\trefs/tags/%s\\n' "$tag"; done
    }
    node() { echo '- A new version.'; }
    gh() {
      if [ "$1 $2" = 'release view' ]; then return 1; fi
      echo "$@" > published
    }
    """
    env = dict(os.environ, GITHUB_REPOSITORY='owner/game', TAG='v3.5.0', GITHUB_SHA='abc',
               FAIL=str(int(fail)), TAGS=tags)
    return subprocess.run(['bash', '-e', '-c', stub + script], env=env, cwd=tmp_path, capture_output=True, text=True)


@pytest.mark.parametrize('job', ['tag', 'notes'])
def test_failed_tag_lookup_never_publishes(tmp_path, job):
    result = publish_step(tmp_path, job, fail=True)
    assert result.returncode != 0
    assert not (tmp_path / 'published').exists()


def test_notes_link_to_previous_version(tmp_path):
    result = publish_step(tmp_path, 'notes', 'v3.3.0 v3.5.0 v3.4.0')
    assert result.returncode == 0, result.stderr
    assert 'compare/v3.4.0...v3.5.0' in (tmp_path / 'notes.md').read_text()
    assert (tmp_path / 'published').read_text().startswith('release create v3.5.0 ')


def test_absent_tag_can_be_created(tmp_path):
    result = publish_step(tmp_path, 'tag')
    assert result.returncode == 0, result.stderr
    assert 'ref=refs/tags/v3.5.0' in (tmp_path / 'published').read_text()
