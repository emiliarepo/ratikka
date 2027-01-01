import json

from scripts.add_shaders import add


def start(*texts):
    return json.dumps(dict(texts=list(texts), orders=[dict(layout='auto', vertex=dict(module=i)) for i in range(len(texts))]))


def test_a_list_keeps_each_text_once_and_the_page_finds_it(tmp_path):
    site, recorded = tmp_path / 'site', tmp_path / 'recorded'
    for folder in (site / 'app', site / 'play', recorded / 'a', recorded / 'part'):
        folder.mkdir(parents=True)
    (site / 'play/index.html').write_text('<head><title>Game</title></head>')
    (recorded / 'a/winter.12.json').write_text(start('a', 'b'))
    (recorded / 'part/winter.6.json').write_text(start('b', 'c'))
    address, = add(site, recorded)
    made = json.loads((site / address).read_text())
    assert made['texts'] == ['a', 'b', 'c']
    assert [(o['order']['vertex']['module'], o['lines']) for o in made['orders']] == [(0, ['12']), (1, ['12', '6']), (2, ['6'])]
    assert f'content="../{address}"' in (site / 'play/index.html').read_text()


def test_without_recordings_the_package_stays(tmp_path):
    (tmp_path / 'none').mkdir()
    assert add(tmp_path, tmp_path / 'none') == []
