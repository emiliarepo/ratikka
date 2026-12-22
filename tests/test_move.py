import os
from pathlib import Path
import subprocess

import pytest

from scripts import move

RULES = {'demo': '''
src/core/           src/core/
src/tram/           src/vehicles/artic/
src/view/lens.ts    src/scene/lens.ts
src/view/menu.ts    src/ui/menu.ts
sources/            compiler/sources/
types/              tests/types/
'''}
FILES = {
    '.gitignore': '/web/**/*.js\n/.local/\n',
    'src/core/rc.ts': 'export const rc=1\n',
    'src/tram/index.ts': "import {rc} from '../core/rc.js'\nimport {lens} from '../view/lens.js'\nexport const tram=rc+lens\n",
    'src/view/lens.ts': 'export const lens=2\n',
    'src/view/menu.ts': 'export const menu=3\n',
    'sources/osm/fetch.py': "from pathlib import Path\nROOT = Path(__file__).resolve().parents[2]\nOUT = ROOT/'.local/sources/osm'\n",
    'sources/osm/score.py': 'import fetch\n',
    'fetch.py': 'mine = 1\n',
    'types/node.d.ts': 'declare const node:1\n',
    'compiler/city.py': "from types import SimpleNamespace\nfrom sources.osm import fetch\n\ndef read(sources):\n    return sources/'osm/city.pbf'\n",
    'qa/look.py': "page.evaluate(\"import('/tram/index.js')\")\npage.goto(f'{url}/view/lens.js')\nrun('sources/osm/fetch.py')\n"
                  "node('''import './web/view/lens.js' ''')\nneeds(dist/'tram/index.js', ['view/menu'])\n"
                  "read(ROOT / 'sources' / name, Path(__file__).parents[1] / 'sources', base/'sources')\n",
    'docs/guide.md': '[Tram](../src/tram/index.ts) and `src/view/lens.ts`, once `src/view/gone.ts`.\n',
}


@pytest.fixture
def repo(tmp_path, monkeypatch):
    monkeypatch.setattr(move, 'STAGES', RULES)
    monkeypatch.setattr(move, 'PATCHES', {'demo': {}})
    for name, text in FILES.items():
        (tmp_path/name).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path/name).write_text(text)
    monkeypatch.setitem(os.environ, 'GIT_CONFIG_GLOBAL', os.devnull)
    subprocess.run(['git', 'init', '-q'], cwd=tmp_path, check=True)
    commit(tmp_path)
    return tmp_path


def commit(repo):
    subprocess.run(['git', 'add', '-A'], cwd=repo, check=True)
    subprocess.run(['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.org',
                    'commit', '-qm', 'step'], cwd=repo, check=True)


def test_every_kind_of_path_follows(repo):
    (repo/'web/tram').mkdir(parents=True)
    (repo/'web/tram/index.js').write_text('old output')
    move.apply('demo', repo)
    text = lambda name: (repo/name).read_text()
    assert text('src/vehicles/artic/index.ts') == ("import {rc} from '../../core/rc.js'\n"
        "import {lens} from '../../scene/lens.js'\nexport const tram=rc+lens\n")
    assert "parents[3]\nOUT = ROOT/'.local/sources/osm'" in text('compiler/sources/osm/fetch.py')
    assert text('compiler/sources/osm/score.py') == 'import fetch\n'  # The module beside it.
    assert text('compiler/city.py') == FILES['compiler/city.py'].replace('from sources', 'from compiler.sources')
    assert text('qa/look.py') == ("page.evaluate(\"import('/vehicles/artic/index.js')\")\n"
        "page.goto(f'{url}/scene/lens.js')\nrun('compiler/sources/osm/fetch.py')\n"
        "node('''import './web/scene/lens.js' ''')\nneeds(dist/'vehicles/artic/index.js', ['ui/menu'])\n"
        "read(ROOT / 'compiler/sources' / name, Path(__file__).parents[1] / 'compiler/sources', base/'sources')\n")
    assert text('docs/guide.md') == ('[Tram](../src/vehicles/artic/index.ts) and `src/scene/lens.ts`, '
                                     'once `src/view/gone.ts`.\n')
    assert not (repo/'web/tram').exists() and not (repo/'src/tram').exists()


def test_second_run_changes_nothing(repo, capsys):
    move.apply('demo', repo)
    commit(repo)
    move.apply('demo', repo)
    assert 'already in place' in capsys.readouterr().out
    assert not move.git('status', '--porcelain', cwd=repo)


@pytest.mark.parametrize('name, text', [
    ('qa/look.py', "import('/tram/gone.js')\n"),
    ('qa/look.py', "run('sources/osm/gone.py')\n"),
    ('src/tram/index.ts', "new URL('../view/gone.js',import.meta.url)\n"),
    # Paths in parts, also below ROOT, and a folder whose files go to several places.
    ('qa/look.py', "from pathlib import Path\nopen(Path('.') / 'web' / 'tram' / 'index.js')\n"),
    ('qa/look.py', "ROOT = 1\nopen(ROOT/'src'/'tram'/'index.ts')\n"),
    ('qa/look.mjs', "link(join(root,'web','tram'),there)\n"),
    ('qa/look.mjs', "import('../web/view/'+name)\n"),
])
def test_unknown_path_in_code_stops_before_any_change(repo, name, text):
    (repo/name).write_text(text)
    commit(repo)
    with pytest.raises(SystemExit, match='1 unknown'):
        move.apply('demo', repo)
    assert not move.git('status', '--porcelain', cwd=repo)


def test_new_file_without_a_rule_stops(repo):
    monkey = move.Moves('demo', move.tracked(repo))
    assert monkey.place('src/tram/new.ts') == 'src/vehicles/artic/new.ts'
    monkey.stage = 'src'
    with pytest.raises(SystemExit, match='No rule places'):
        monkey.place('src/view/new.ts')


def test_proof_accepts_only_what_the_table_explains(repo):
    moves = move.Moves('demo', move.tracked(repo))
    old, new = 'src/tram/index.ts', 'src/vehicles/artic/index.ts'
    was = "import {rc} from '../core/rc.js';\nexport const tram = rc + 1;\n"
    now = was.replace('../core', '../../core')
    assert move.compare(moves, old, new, was, now) == []
    assert move.compare(moves, old, new, was, now.replace('+ 1', '+ 2'))
    assert move.compare(moves, old, new, was, now.replace('+ 1', '- 1'))
    assert move.compare(moves, old, new, was, now.replace('../../core', '../core'))
    assert move.compare(moves, 'qa/look.py', 'qa/look.py', 'from types import A\n', 'from tests.types import A\n')


@pytest.mark.parametrize('stage', move.STAGES)
def test_tables_are_plain_pairs_without_repeats(stage):
    olds = [old for old, _ in move.rules(stage)]
    assert len(olds) == len(set(olds))
    for old, new in move.rules(stage):
        assert old.endswith('/') == new.endswith('/') and not Path(old).is_absolute()
        assert '/city/' not in new.removeprefix('docs/')


def test_search_for_old_names_does_not_need_the_rewriter(repo):
    moves = move.Moves('demo', move.tracked(repo))
    left = lambda text: [row.partition(' still says ')[2] for row in move.leftovers(moves, 'qa/look.py', text)]
    assert left("load('web/tram/index.js', f'{base}/tram/index.js') # view/lens.ts") == [
        'web/tram/index.js', '/tram/index.js', 'view/lens.ts']
    assert left("ROOT / 'sources' / name") == ["ROOT / 'sources'"]
    assert left("names = ['core/rc', 'view/menu']") == ['view/menu']
    assert left("load('web/vehicles/artic/index.js', 'core/rc.js', 'a/b')") == []


def test_an_open_branch_follows(repo, monkeypatch):
    monkeypatch.setitem(move.STAGES, 'demo', RULES['demo'] + 'src/view/stage.ts   src/scene/stage.ts\n')
    git = lambda *args: subprocess.run(['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.org', *args],
                                       cwd=repo, check=True, stdout=subprocess.PIPE, text=True).stdout.strip()
    for key in ('AUTHOR', 'COMMITTER'):
        monkeypatch.setenv(f'GIT_{key}_NAME', 'Test')
        monkeypatch.setenv(f'GIT_{key}_EMAIL', 'test@example.org')
    stage = "import {lens} from './lens.js'\nimport {menu} from './menu.js'\nexport const stage=lens\n"
    (repo/'src/view/stage.ts').write_text(stage)
    commit(repo)
    before = git('rev-parse', 'HEAD')

    git('switch', '-qc', 'topic')
    (repo/'src/view/stage.ts').write_text(stage.replace("{menu}", "{menu as list}"))
    (repo/'src/tram/bell.ts').write_text("import {rc} from '../core/rc.js'\nexport const bell=rc\n")
    commit(repo)

    git('switch', '-qc', 'moved', before)
    move.apply('demo', repo)
    commit(repo)
    (repo/'src/core/rc.ts').write_text('export const rc=5\n')
    commit(repo)

    git('switch', '-q', 'topic')
    with pytest.raises(SystemExit, match='has not moved yet'):
        move.carry(before, before, repo)
    assert not move.carry(before, 'moved', repo)
    assert (repo/'src/scene/stage.ts').read_text() == (
        "import {lens} from './lens.js'\nimport {menu as list} from '../ui/menu.js'\nexport const stage=lens\n")
    assert (repo/'src/vehicles/artic/bell.ts').read_text().startswith("import {rc} from '../../core/rc.js'")
    assert (repo/'src/core/rc.ts').read_text() == 'export const rc=5\n'
    assert not (repo/'src/view').exists() and git('status', '--porcelain') == ''
    assert git('log', '-1', '--format=%P').split()[1] == git('rev-parse', 'moved')
