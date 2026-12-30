from qa.check_layers import EXCEPTIONS, ROOT, check, missing_addons


def write(src, files):
    for name, text in files.items():
        (src/name).parent.mkdir(parents=True, exist_ok=True)
        (src/name).write_text(text)


def test_a_folder_imports_only_from_earlier_ones(tmp_path):
    write(tmp_path, {
        'main.ts': "import './scene/stage.js'\n",
        'core/route.ts': '',
        'town/stops/index.ts': "import {a} from '../../core/route.js'\nimport * as T from 'three'\n",
        'scene/stage.ts': "import type {\n  A} from '../town/stops/index.js'\nawait import('../ui/hud.js')\n",
        'ui/hud.ts': "import type {Stage} from '../scene/stage.js'\n",
    })
    assert check(tmp_path, 'ui/hud.ts scene/stage.ts') == []
    assert check(tmp_path, '') == ['src/ui/hud.ts imports scene/stage.ts, but scene/ comes after ui/.']
    write(tmp_path, {'ui/hud.ts': '', 'tram/index.ts': ''})
    problems = check(tmp_path, 'ui/hud.ts scene/stage.ts')
    assert problems[0].startswith('src/tram/index.ts is in none of the folders')
    assert problems[1:] == ['Remove "ui/hud.ts scene/stage.ts" from EXCEPTIONS: it is gone.']


def test_the_game_keeps_the_order():
    assert check(ROOT/'src', EXCEPTIONS) == []


def test_the_game_ships_every_part_of_three_that_it_imports(tmp_path):
    write(tmp_path, {
        'render/scans.ts': "await import('three/addons/loaders/KTX2Loader.js')\n",
        'town/flags.ts': "import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'\n",
    })
    vendor = (ROOT/'scripts/vendor.mts').read_text()
    assert missing_addons(tmp_path, vendor) == [('town/flags.ts', 'utils/BufferGeometryUtils.js')]
    assert missing_addons(ROOT/'src', vendor) == []


def test_world_effects_do_not_stop_at_a_coordinate(tmp_path):
    write(tmp_path, {
        'scene/stage.ts': 'const wet=p.x > 725 && p.x < 4020',
        'render/sea.ts': 'If(positionWorld.z.lessThan(-671),paint)',
        'audio/street.ts': 'const busy=x<670',
        'render/weather.ts': 'if(distance<150)rain()',
        'scene/station.ts': 'const entrance=x>725',
    })
    messages = check(tmp_path, '')
    assert {line.split(':')[0] for line in messages} == {'scene/stage.ts', 'render/sea.ts', 'audio/street.ts'}
