from qa.check_layers import EXCEPTIONS, ROOT, check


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
