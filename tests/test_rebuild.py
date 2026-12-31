"""Run without network, a source cache, a city or a deployed build."""
import gzip
import json
from types import SimpleNamespace

import pytest

from scripts import build, receipt, setup


@pytest.mark.parametrize('lines', [None,'12','12,13','12,13,11',
                                   '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15'])
def test_sources_precede_mesh_selection(lines, monkeypatch):
    commands = []
    monkeypatch.setattr(build, 'python', lambda *args: commands.append(args))
    if lines is None:
        monkeypatch.delenv('RATIKKA_LINES', raising=False)
    else:
        monkeypatch.setenv('RATIKKA_LINES', lines)
    build.inputs(SimpleNamespace(week='2026-12-14'))
    mesh = commands.index(('-m','compiler.leikkaus'))
    assert commands.index(('compiler/sources/helsinki/normalize.py',)) < mesh
    assert commands.index(('compiler/sources/rails/match.py',)) < mesh
    assert ('compiler/sources/hsl/convert.py','--week','2026-12-14') in commands
    extended = ('compiler/sources/north/build.py','all')
    regional = ('compiler/sources/region/normalize.py','--buildings')
    if lines and '15' in lines.split(','):
        assert commands.index(regional)<commands.index(('compiler/sources/extent/build.py',))<mesh
    else:
        assert regional not in commands
    if lines == '12':
        assert extended not in commands
    else:
        assert commands.index(extended) < mesh


def test_setup_uses_local_interpreter_and_forwards_options(monkeypatch, tmp_path):
    py = tmp_path / 'python'
    monkeypatch.setattr(setup, 'install', lambda: py)
    calls = []
    monkeypatch.setattr(setup.subprocess, 'run', lambda command, **kw: calls.append((command,kw)))
    monkeypatch.setattr(setup.sys, 'argv', ['setup.py','--week','2026-12-14'])
    setup.main()
    assert calls == [([py, '-B', 'scripts/build.py', '--fetch','--week','2026-12-14'],
                      dict(cwd=setup.ROOT, check=True))]


@pytest.mark.parametrize('section,folder,flags', [
    ('central', 'metro', ()), ('extended', 'metro-five', ('--extended',)),
    ('east', 'metro-east', ('--east',)), ('daylight', 'metro-daylight', ('--daylight',)),
    ('kulosaari', 'metro-kulosaari', ('--kulosaari',))
])
def test_metro_extra_uses_the_installed_service_week(monkeypatch, tmp_path, section, folder, flags):
    city = tmp_path / 'city'
    city.mkdir()
    cache = tmp_path / '.local'
    (cache / folder).mkdir(parents=True)
    monkeypatch.setattr(build, 'CITY', city)
    monkeypatch.setattr(build, 'ROOT', tmp_path)
    calls = []
    monkeypatch.setattr(build, 'python', lambda *args: calls.append(args))
    blob = gzip.compress(json.dumps(dict(week='2026-12-14')).encode())
    (cache / folder / 'metro.rc').write_bytes(blob)
    meta = dict(service=dict(week='2026-12-21'), extras=[])
    with pytest.raises(ValueError, match='service week'):
        build.install_metro(meta, section)
    assert not list(city.iterdir()) and not meta['extras']
    meta['service']['week']='2026-12-14'
    build.install_metro(meta, section)
    assert calls == [('-m', 'compiler.metro', *flags)]*2
    assert (city / 'metro.rc').read_bytes() == blob
    assert meta['extras'] == ['metro.rc']


def test_cached_build_skips_acquisition(monkeypatch):
    calls=[]
    monkeypatch.setattr(build.sys, 'argv', ['build.py'])
    monkeypatch.setattr(build, 'run', lambda *command: calls.append(command))
    monkeypatch.setattr(build, 'extras', lambda metro: calls.append(('extras',)) if not metro else pytest.fail('unexpected metro'))
    monkeypatch.setattr(build.shutil, 'which', lambda _: None)
    build.main()
    assert ('npm','run','build') in calls
    assert [task[-1] for task in calls[2:]] == ['compiler.bake','extras','web/city','web/city','web/city','compiler.validate','web/city','scripts/receipt.py']
    # The list of far houses is made from the far squares, and checked before the receipt.
    assert [task[-2] for task in calls if task[-1]=='web/city'] == ['compiler.far_view','compiler.far_houses','compiler.short_paths','qa.far_houses']


def test_optional_mark_preserves_local_file(tmp_path, monkeypatch):
    monkeypatch.setattr(build, 'CITY', tmp_path)
    build.local_decal()
    p=tmp_path/'vehicle-mark.json'
    assert json.loads(p.read_bytes()) is None
    p.write_text('{"local":true}')
    build.local_decal()
    assert json.loads(p.read_bytes()) == {'local':True}


def test_receipt_only_includes_the_declared_city(tmp_path):
    city=tmp_path/'city'
    (city/'tiles').mkdir(parents=True)
    (city/'city.json').write_text(json.dumps(dict(cells=['0_0'],extras=['boats.rc'],
                                                    service=dict(week='2026-12-14',runs=42))))
    for name in ['fronts.json','horizon.rc','kartta.rc','map.webp','network.rc','paths.rc',
                 'service.rc','boats.rc','tiles/0_0.rc']:
        (city/name).write_bytes(b'v1')
    (city/'timetable.rc').write_bytes(gzip.compress(b'{"routes":{"12-1":[],"12-0":[]}}'))
    cache=tmp_path/'cache'
    (cache/'hsl').mkdir(parents=True)
    (cache/'hsl/hsl.zip').write_bytes(b'source')
    before=receipt.snapshot(cache,city)
    assert before['routes']==['12-0','12-1'] and before['trips']==42
    assert list(before['inputs'])==['hsl/hsl.zip']
    (city/'tiles/0_1.rc').write_bytes(b'old town')
    (city/'vehicle-mark.json').write_text('null')
    assert receipt.snapshot(cache,city)==before
    (cache/'kerbside').mkdir()
    utilities=cache/'kerbside/utilities.json'
    utilities.write_text('[]')
    assert receipt.snapshot(cache,city)==before
    (cache/'kerbside/kerbside.json').write_text('{}')
    assert receipt.snapshot(cache,city)['inputs']['kerbside/utilities.json']==receipt.sha(utilities)
    utilities.unlink()
    assert 'kerbside/utilities.json' not in receipt.snapshot(cache,city)['inputs']
    (city/'tiles/0_0.rc').write_bytes(b'changed')
    assert receipt.snapshot(cache,city)['output']!=before['output']
    (city/'boats.rc').unlink()
    with pytest.raises(FileNotFoundError):
        receipt.snapshot(cache,city)


def test_jobs_side_by_side_all_end_before_a_failure_stops_the_build():
    ended = []

    def fail():
        raise RuntimeError('broken')
    with pytest.raises(RuntimeError, match='broken'):
        build.together(fail, lambda: ended.append('traffic'), lambda: ended.append('walkers'))
    assert sorted(ended) == ['traffic', 'walkers']
