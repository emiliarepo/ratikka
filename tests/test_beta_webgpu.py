from pathlib import Path
import re

import pytest

from scripts import beta_webgpu

ROOT = Path(__file__).resolve().parents[1]
PAGE = ('<html>\n<head>\n</head><body>{}<div id="recovery" hidden></div><div id="load" role="status"></div>'
        '<script type="module" src="./app/main-{}.js"></script></body></html>')


def site(folder, build, extra=()):
    files = {'index.html': PAGE.format('', build), 'data.html': build, '404.html': build, '_headers': build,
             f'app/main-{build}.js': build, 'app/three.js': 'same', 'ui/style.css': build,
             'audio/menu.mp3': 'music', **dict(extra)}
    for name, text in files.items():
        (folder / name).parent.mkdir(parents=True, exist_ok=True)
        (folder / name).write_text(text)
    return folder


def moved(folder):
    """The same site with the front page, which has the game at /play/."""
    (folder / 'play').mkdir()
    page = (folder / 'index.html').read_text().replace('"./', '"../')
    (folder / 'play/index.html').write_text(page)
    (folder / 'index.html').write_text('front page')
    (folder / 'news.html').write_text('news')
    return folder


def contents(folder):
    return {p.relative_to(folder).as_posix(): p.read_text() for p in folder.rglob('*') if p.is_file()}


def test_the_second_build_sits_beside_an_unchanged_beta(tmp_path):
    beta = site(tmp_path / 'beta', 'usual')
    webgpu = site(tmp_path / 'webgpu', 'webgpu', [('audio/new.mp3', 'new')])
    before = contents(beta)
    count = beta_webgpu.combine(beta, webgpu)
    after = contents(beta)
    assert count == len(after)
    assert {k: v for k, v in after.items() if k in before and k != 'index.html'} == \
        {k: v for k, v in before.items() if k != 'index.html'}
    assert set(after) - set(before) == {'app/main-webgpu.js', 'audio/new.mp3', 'webgpu/index.html',
                                        'webgpu/data.html', 'webgpu/ui/style.css'}
    assert after['index.html'].replace('\n  ' + beta_webgpu.TAG.format('usual'), '') == before['index.html']
    page = after['webgpu/index.html']
    assert beta_webgpu.TAG.format('webgpu') in page and 'src="../app/main-webgpu.js"' in page
    # While it loads or fails to start, and after the graphics are lost.
    assert re.search(r'id="load"[^>]*>\s*<p[^>]*><a href="\.\./play/"', page)
    assert re.search(r'id="recovery"[^>]*>\s*<p[^>]*><a href="\.\./play/"', page)


@pytest.mark.parametrize('both', [False, True])
def test_the_switch_is_in_the_game_and_never_on_the_front_page(tmp_path, both):
    beta = moved(site(tmp_path / 'beta', 'usual'))
    webgpu = site(tmp_path / 'webgpu', 'webgpu')
    beta_webgpu.combine(beta, moved(webgpu) if both else webgpu)
    after = contents(beta)
    assert after['index.html'] == 'front page' and beta_webgpu.TAG.format('usual') in after['play/index.html']
    page = after['webgpu/index.html']
    assert 'src="../app/main-webgpu.js"' in page and 'href="../play/"' in page
    assert not [name for name in after if name.startswith(('webgpu/play', 'webgpu/news'))]


@pytest.mark.parametrize('spoil', [
    {'index.html': 'broken'},
    {'app/three.js': 'other'},
    {'index.html': PAGE.format('', 'webgpu').replace('./app/', './')},
    {f'ui/{n}.css': '' for n in range(beta_webgpu.MAX_FILES)},
])
def test_a_bad_build_leaves_the_beta_alone(tmp_path, spoil):
    beta = site(tmp_path / 'beta', 'usual')
    before = contents(beta)
    with pytest.raises(ValueError):
        beta_webgpu.combine(beta, site(tmp_path / 'webgpu', 'webgpu', spoil.items()))
    assert contents(beta) == before


def test_the_real_page_has_room_for_the_way_back():
    page = (ROOT / 'web/index.html').read_text().replace('"../main.js"', '"../app/main.js"')
    assert beta_webgpu.webgpu_page(page).count('Go back to the usual graphics') == 2


def test_releases_never_carry_it():
    marks = re.compile(r'scripts[/.]beta_webgpu|import beta_webgpu|ratikka-graphics')
    for folder in ('.github', 'scripts', 'desktop', 'web'):
        for file in (ROOT / folder).rglob('*'):
            if file.suffix in {'.yml', '.yaml', '.py', '.mts', '.html', '.json', '.sh'} and marks.search(
                    file.read_text(errors='ignore')):
                assert file.name in {'deploy-beta.yml', 'beta_webgpu.py'}, file
    for name in ('deploy-cloudflare.yml', 'release.yml'):
        assert 'webgpu' not in (ROOT / '.github/workflows' / name).read_text().lower()
    beta = (ROOT / '.github/workflows/deploy-beta.yml').read_text()
    assert re.findall(r'--branch=(\S+)', beta) == ['beta']
    # The branch is built without secrets, and its failure stops nothing.
    job = beta[beta.index('\n  webgpu:'):beta.index('\n  beta:')]
    assert 'secrets.' not in job and 'continue-on-error: true' in job
