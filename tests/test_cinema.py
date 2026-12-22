"""Verify the shot boundary without needing the city, Blender or FFmpeg."""
from pathlib import Path

import pytest
from PIL import Image


@pytest.fixture
def two_shots(monkeypatch, tmp_path):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / 'media/film'))
    import cut
    monkeypatch.setattr(cut, 'FILM', tmp_path)
    monkeypatch.setattr(cut, 'CUT', [('one', 5, 1, None), ('two', 1, 1, None)])
    for name, start, _, _ in cut.CUT:
        folder = tmp_path / 'frames' / name
        folder.mkdir(parents=True)
        Image.new('RGB', (32, 18)).save(folder / f'{start:04d}.jpg', subsampling=2)
    return cut


def test_ordered_stills(two_shots):
    two_shots.playlist()
    pictures = (two_shots.FILM / 'picture.ffconcat').read_text().splitlines()
    assert [s for s in pictures if s.startswith('file ')] == [
        "file 'frames/one/0005.jpg'", "file 'frames/two/0001.jpg'"
    ]


@pytest.mark.parametrize('size,sampling', [((32, 18), 0), ((64, 36), 2)])
def test_reject_filter_reset_before_export(two_shots, size, sampling):
    frame = two_shots.FILM / 'frames' / 'two' / '0001.jpg'
    Image.new('RGB', size).save(frame, subsampling=sampling)
    with pytest.raises(ValueError, match='two/0001.jpg'):
        two_shots.playlist()
    assert not (two_shots.FILM / 'picture.ffconcat').exists()
