"""The runner of the map checks: what it measures again, when it stops and what it calls worse."""
import gzip
import json
import sys

import pytest

from qa import map_checks as checks


def city(folder, tiles):
    (folder/'tiles').mkdir(parents=True)
    (folder/'city.json').write_text(json.dumps(dict(cells=list(tiles))))
    for name, houses in tiles.items():
        (folder/f'tiles/{name}.rc').write_bytes(gzip.compress(json.dumps(dict(buildings=[dict(id=h) for h in houses])).encode()))
    return folder


def test_lost_tiles_and_houses_are_named(tmp_path):
    old = city(tmp_path/'old', {'0_0': ['a', 'b'], '0_1': ['c'], '1_1': []})
    # A house may move to another tile.
    new = city(tmp_path/'new', {'0_0': ['a', 'c'], '0_1': ['d']})
    assert checks.lost(new, old, jobs=1) == dict(tiles=['1_1'], buildings=['b'])


def test_a_new_wall_spike_stops_the_round(tmp_path, monkeypatch):
    for name in ('new', 'old'):
        city(tmp_path/name/'city', {'0_0': ['a']})
    monkeypatch.setattr(checks, 'FIRST', {'wall-feet': (sys.executable, '-c', 'raise SystemExit(1)')})
    assert not checks.first(tmp_path/'new', tmp_path/'old', tmp_path/'plan', jobs=1)


@pytest.mark.parametrize('accepted, good', [((), False), (('b',), True)])
def test_bridge_findings_wait_for_the_report(tmp_path, monkeypatch, accepted, good):
    city(tmp_path/'old/city', {'0_0': ['a', 'b']})
    city(tmp_path/'new/city', {'0_0': ['a']})
    monkeypatch.setattr(checks, 'FIRST', {'bridge-room': (sys.executable, '-c', 'print("tight");raise SystemExit(1)')})
    assert checks.first(tmp_path/'new', tmp_path/'old', tmp_path/'plan', accepted, jobs=1) is good
    # What a script finds waits for the report.
    assert checks.report(tmp_path/'new', tmp_path/'old', quick=tmp_path/'plan/first.json')[0] == ['bridge-room']


def test_a_result_is_kept_until_something_it_depends_on_changes():
    files = {'tiles/0_0.rc': '1', 'horizon.rc': '2', 'paths.rc': '3'}
    before = checks.key('service', dict(files=files))
    assert before == checks.key('service', dict(files=dict(files)))
    # The far view is not opened by this check, but the quality check measures its houses.
    far = dict(files=dict(files, **{'horizon.rc': '9'}))
    assert checks.key('service', far) == before
    assert checks.key('quality', far) != checks.key('quality', dict(files=files))
    assert checks.key('service', dict(files=dict(files, **{'tiles/0_0.rc': '9'}))) != before
    # The map counts only where it is read, and so do the chosen tiles.
    assert checks.key('service', dict(files=files), 'map') == before
    assert checks.key('ways', dict(files=files), 'map') != checks.key('ways', dict(files=files))
    assert checks.key('ways', dict(files=files), cells=['0_0']) != checks.key('ways', dict(files=files))


def test_a_newly_published_city_keeps_every_result():
    for name, old, new in (
            ('src/stations/metro/admission/release.ts', "reviewedRegional:readonly string[]=[", "reviewedRegional:readonly string[]=['"+'f'*64+"',\n  "),
            ('scripts/city_release_v3.py', 'def reviewed_cities():', "# Two lines\n# about it.\nNEXT = '"+'f'*64+"'\n\n\ndef reviewed_cities():")):
        text = (checks.ROOT/name).read_text()
        assert text.count(old) == 1
        assert checks.content(name, text.replace(old, new)) == checks.content(name, text)
        assert checks.content(name, text+'\nother = 1\n') != checks.content(name, text)
    used = {p.relative_to(checks.ROOT).as_posix(): p.read_text() for rule in checks.CHECKS.values() for p in checks.closure(rule.entry)}
    for name, text in used.items():
        assert name in checks.PINS or not any(word in text for word in ('reviewedRegional', 'reviewed_cities', 'cityFiles', 'verify_v3')), name


def test_the_code_of_a_check_is_found_through_python_the_client_and_named_scripts():
    found = {str(path.relative_to(checks.ROOT)) for path in checks.closure(checks.CHECKS['ways'].entry)}
    assert {'qa/world/__main__.py', 'qa/world/probe.py', 'qa/world/measure.mts', 'qa/world/ground.mts', 'qa/world/report.py',
            'src/town/ground/spatial.ts', 'compiler/regional_ground.py'} <= found
    assert not any(name.startswith(('tests/', 'desktop/', 'src/ui/')) for name in found)
    quality = {str(path.relative_to(checks.ROOT)) for path in checks.closure(checks.CHECKS['quality'].entry)}
    assert {'qa/path_gaps.py', 'compiler/path_gaps.py', 'qa/anchors.mts', 'qa/overlaps.mts'} <= quality


def test_every_entry_exists():
    for rule in checks.CHECKS.values():
        assert all((checks.ROOT/name).is_file() for name in rule.entry)


def test_changed_tiles_come_with_their_neighbours():
    old = {f'tiles/{i}_{k}.rc': 'same' for i in range(-4, 1) for k in range(3)}
    new = dict(old, **{'tiles/-1_0.rc': 'new', 'paths.rc': 'new'})
    assert checks.changed(new, old) == sorted(['-2_0', '-2_1', '-1_0', '-1_1', '0_0', '0_1'])


def result(folder, check, text, code=0, done=True):
    (folder/check).mkdir(parents=True)
    (folder/check/'log.txt').write_text(text)
    (folder/check/'result.json').write_text(json.dumps(dict(check=check, exit=code, done=done, seconds=1, cells=[])))


@pytest.mark.parametrize('code, new, look', [(0, 'fine\n', False), (1, 'wall at 1\n', False), (1, 'wall at 1\nwall at 2\n', True)])
def test_only_what_the_other_city_does_not_have_is_worse(tmp_path, code, new, look):
    result(tmp_path/'new', 'wall-openings', new, code)
    result(tmp_path/'old', 'wall-openings', 'wall at 1\n', 1)
    assert checks.worse('wall-openings', tmp_path/'new', tmp_path/'old')[0] is look


def test_a_check_without_a_result_is_never_good(tmp_path, capsys):
    result(tmp_path/'new', 'service', 'Traceback', 1, done=False)
    result(tmp_path/'old', 'service', 'fine')
    # The job of this one had a computer, and broke before it measured.
    (tmp_path/'new/land').mkdir()
    (tmp_path/'old/land').mkdir()
    bad, missing = checks.report(tmp_path/'new', tmp_path/'old')
    assert bad == ['service', 'land']
    assert missing == [name for name in checks.CHECKS if name not in bad]
    assert 'It did not finish' in capsys.readouterr().out


def test_a_check_that_no_computer_took_is_neither_good_nor_bad(tmp_path, capsys, monkeypatch):
    monkeypatch.setattr(checks, 'CHECKS', {name: checks.CHECKS[name] for name in ('service', 'streets')})
    for side in ('new', 'old'):
        result(tmp_path/'in', f'result-{side}-service', 'fine')
    new, old, _ = checks.collect(tmp_path/'in', tmp_path)
    bad, missing = checks.report(new, old, run='17')
    assert (bad, missing) == ([], ['streets'])
    assert checks.verdict(bad, missing) == 0
    out = capsys.readouterr().out
    assert '| service | good |' in out and '| streets | not run |' in out and 'finish 17' in out
    assert 'not complete' in out and 'Nothing got worse' not in out


def test_a_check_sees_only_the_files_that_it_names(tmp_path, monkeypatch):
    stage = tmp_path/'stage'
    (stage/'city').mkdir(parents=True)
    for name in ('paths.rc', 'horizon.rc'):
        (stage/'city'/name).write_text(name)
    (stage/'release.json').write_text(json.dumps(dict(files={'paths.rc': '', 'horizon.rc': ''})))
    script = "import os,sys;print(sorted(os.listdir(sys.argv[1])));sys.exit(int(sys.argv[2]))"
    monkeypatch.setitem(checks.CHECKS, 'service', checks.Check((sys.executable, '-c', script, '{city}', '1'), ()))
    assert checks.run('service', stage, tmp_path/'out')
    assert (tmp_path/'out/service/log.txt').read_text() == "['paths.rc']\n"
    monkeypatch.setitem(checks.CHECKS, 'service', checks.Check((sys.executable, '-c', 'raise ValueError'), ()))
    assert not checks.run('service', stage, tmp_path/'crash')
    # Its report was written before it broke.
    broken = checks.Check((sys.executable, '-c', 'import sys;open(sys.argv[1]+"/report.json","w");raise ValueError', '{out}'), (), compare=('true',))
    monkeypatch.setitem(checks.CHECKS, 'service', broken)
    assert not checks.run('service', stage, tmp_path/'late')


@pytest.mark.parametrize('option', ['--light', '--ways'])
def test_map_source_subsets_without_survey(tmp_path, monkeypatch, option):
    from scripts import check_sources as sources

    line = b'["w1",{"highway":"service"},[[1,2],[3,4]]]\n'
    files = {'manifest.json': b'{"sheets":["survey-0.tif"]}', 'ways.jsonl.gz': gzip.compress(line)}
    release = {name: sources.sha(data) for name, data in files.items()} | {'survey-0.tif': 'unused'}
    files['release.json'] = json.dumps(release).encode()
    monkeypatch.setattr(sources, 'get', lambda path, digest, host: files[path.split('/')[-1]])
    extent = tmp_path/'extent'
    monkeypatch.setattr(sys, 'argv', ['check_sources.py', 'fetch', str(extent), option])
    sources.main()
    if option == '--ways':
        assert (extent/'osm/features.jsonl').read_bytes() == line
    else:
        assert not (extent/'osm/features.jsonl').exists()
        assert not (tmp_path/'extent-packed/ways.jsonl.gz').exists()
    assert (extent/'manifest.json').is_file()
