import json
import os
import subprocess
import sys

from compiler.geo import CENTRAL
from compiler.sources.extent.build import REGIONAL_INNER, REGIONAL_STRIP, REGIONAL_TILES


def test_bake_keeps_players_inside_the_margin(tmp_path):
    (tmp_path/'manifest.json').write_text(json.dumps(
        dict(tiles=REGIONAL_TILES, inner=REGIONAL_INNER, strip=REGIONAL_STRIP)))
    code = '''
from compiler import geo
cells = [(i, k) for i, k, _ in geo.cells()]
print(len(cells), sum(geo.inside(*c) for c in cells), sum(c in geo.STRIP for c in cells))
'''
    env = {**os.environ, 'RATIKKA_GEODATA': str(tmp_path), 'RATIKKA_LINES': ','.join((*CENTRAL, '15'))}
    out = subprocess.run([sys.executable, '-c', code], env=env, capture_output=True, text=True, check=True).stdout
    left, top, right, bottom = REGIONAL_INNER
    assert out.split() == ['22479', str((right-left)*(bottom-top)), '10']


def test_fence_goes_round_the_whole_tile():
    from compiler.bake import fence
    _, [ring] = fence(36, -100)
    assert ring == [[6912, -19200], [7104, -19200], [7104, -19008], [6912, -19008]]
