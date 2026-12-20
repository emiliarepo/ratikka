from base64 import b64encode
import gzip
import json
import sys

import numpy as np
import pytest

from compiler.geo import ORIGIN, T
from compiler.layout import GRASS, ROAD
from qa.metro_neighbourhoods import audit, main, neighbourhood, PLATFORMS

STATION = dict(id='1000104', name='Helsingin yliopisto')


def pack(path, data):
    path.write_bytes(gzip.compress(json.dumps(data).encode()))


def city(path):
    (path/'tiles').mkdir()
    keys = sorted(neighbourhood([PLATFORMS[STATION['id']]]))
    (path/'city.json').write_text(json.dumps(dict(version=1, origin=ORIGIN.tolist(), tileSize=T, cells=keys)))
    pack(path/'metro.rc', dict(stations=[dict(STATION, entrances=[dict(x=140, z=-251)])]))
    for key in keys:
        i, k = map(int, key.split('_'))
        pack(path/'tiles'/f'{key}.rc', dict(version=1, i=i, k=k, factor=1,
             h=b64encode(np.full((T+1, T+1), 200, '<i2')).decode(),
             ground=b64encode(np.full((T+2, T+2), GRASS, np.uint8)).decode(),
             buildings=[], plants=[], props=[]))


def test_clean_then_missing_coverage(tmp_path):
    city(tmp_path)
    clean = audit(tmp_path, [STATION])
    assert clean['complete'] and clean['findings'] == []
    assert (clean['checkedTiles'], clean['checkedSeams']) == (9, 12)
    (tmp_path/'tiles/-1_-3.rc').unlink()
    (tmp_path/'metro.rc').unlink()
    partial = audit(tmp_path, [STATION, dict(id='2000103', name='Tapiola')])
    assert not partial['complete'] and not partial['stations'][0]['packed']
    assert partial['missingTiles']['-1_-3'] == 'missing-file'
    assert partial['missingTiles']['-42_-4'] == 'outside-manifest'
    assert partial['checkedTiles'] == 8 and len(partial['stations'][1]['missing']) == 9


def test_feature_locations_and_shared_border(tmp_path):
    city(tmp_path)
    file = tmp_path/'tiles/0_-2.rc'
    tile = json.loads(gzip.decompress(file.read_bytes()))
    h = np.full((T+1, T+1), 200, '<i2')
    h[17, -1] += 6
    h[-1, 21] += 5  # Exactly the allowed seam difference.
    ground = np.full((T+2, T+2), GRASS, np.uint8)
    ground[5, 6] = ROAD
    tile.update(h=b64encode(h).decode(), ground=b64encode(ground).decode(),
                plants=[[5, 2, -380, 7, 'pine', 123], [6, 2, -380, 7, 'pine', 124]],
                props=[['seat', 15, 5, -370, 0, 1, 'n1'], ['bin', 10, 2, -370, 0, 1, 'n2']],
                buildings=[dict(id='b1', base=5, top=10,
                                rings=[[[[25, -370], [30, -370], [30, -360], [25, -370]]]])])
    pack(file, tile)
    pack(tmp_path/'metro.rc', dict(stations=[dict(STATION, entrances=[dict(x=193, z=-251)])]))
    report = audit(tmp_path, [STATION])
    assert len(report['stations'][0]['missing']) == 3
    assert report['counts'] == dict(terrain=1, plant=1, prop=1, building=1)
    rows = {r['feature']: r for r in report['findings']}
    assert all(r['tile'] == '0_-2' and r['stations'] == ['1000104'] for r in rows.values())
    assert rows['building']['id'] == 'b1' and rows['building']['offset'] == 3
    assert rows['plant']['seed'] == 123 and rows['prop']['id'] == 'n1'
    seam = rows['terrain']
    assert (seam['neighbour'], seam['x'], seam['z'], seam['gap']) == ('1_-2', 192, -367, .06)


def test_offline_supplement(tmp_path, monkeypatch, capsys):
    city(tmp_path)
    trunk = tmp_path/'trunk.rc'
    (tmp_path/'metro.rc').rename(trunk)
    supplement = tmp_path/'west.json'
    corners = [[100, -20, -260], [180, -20, -260], [180, -20, -242], [100, -20, -242]]
    stations = [dict(id=sid, fi=name, platform=corners, entrances=[]) for sid, name in
                [('2000106', 'Matinkylä'), ('2000105', 'Niittykumpu'), ('2000104', 'Urheilupuisto')]]
    supplement.write_text(json.dumps(dict(stations=stations)))
    args = ['audit', str(tmp_path), '--trunk', str(trunk), '--supplement', str(supplement),
            '--station', '2000106', '--station', STATION['id']]
    monkeypatch.setattr(sys, 'argv', args)
    assert main() == 2
    report = json.loads(capsys.readouterr().out)
    assert report['tileCoverageComplete'] and report['checkedTiles'] == 9
    assert not report['installedMetroComplete'] and not report['complete']
    assert report['withoutEntrancePoints'] == ['2000106']
    west, east = report['stations']
    assert west['platform'] == [140, -251] and west['name'] == 'Matinkylä'
    assert east['entranceSource'] == 'trunk' and east['checkedEntrances'] == 1
    assert not east['packed'] and east['entrances'] == 0

    access = tmp_path/'access.json'
    access.write_text(json.dumps(dict(nodes={'42': dict(xz=[193, -251])},
                                     routes=[dict(station='2000106', door=42)])))
    monkeypatch.setattr(sys, 'argv', args + ['--west-access', str(access)])
    assert main() == 2
    report = json.loads(capsys.readouterr().out)
    assert not report['tileCoverageComplete'] and not report['withoutEntrancePoints']
    assert report['stations'][0]['entranceSource'] == 'west-access'
    assert report['missingTiles'] == {key: 'outside-manifest' for key in ('2_-1', '2_-2', '2_-3')}

    monkeypatch.setattr(sys, 'argv', ['audit', str(tmp_path), '--station', '2000106'])
    with pytest.raises(SystemExit) as error:
        main()
    assert error.value.code == 2


def test_installed_entrances_take_priority(tmp_path):
    city(tmp_path)
    trunk = tmp_path/'trunk.rc'
    pack(trunk, dict(stations=[dict(STATION, entrances=[dict(x=193, z=-251)])]))
    report = audit(tmp_path, [STATION], trunk=trunk)
    assert report['complete'] and report['checkedTiles'] == 9
    assert report['stations'][0]['entranceSource'] == 'installed'
