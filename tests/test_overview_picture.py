"""The overview picture of the whole city that the horizon step paints."""
from types import SimpleNamespace as N

import numpy as np
from PIL import Image
import pytest

from compiler import bake
from compiler.layout import WATER


def city(shape):
    ground = np.zeros(shape, dtype='uint8')
    ground[:, 40:] = WATER
    blocks = np.zeros(shape, dtype=bool)
    blocks[:20, :20] = True
    return N(ground=ground, blocks=blocks, city=N(land=N(h=np.zeros(shape, dtype='f4'), water=ground == WATER)))


@pytest.mark.parametrize('limit, size', [(16383, (61, 41)), (61, (61, 41)), (60, (41, 27)), (30, (25, 17))])
def test_the_picture_shows_the_whole_city_within_the_limit_of_the_format(tmp_path, monkeypatch, limit, size):
    monkeypatch.setattr(bake, 'OUT', tmp_path)
    monkeypatch.setattr(bake, 'WEBP', limit)
    bake.horizon(city((81, 121)), N(skyline={}), {})
    with Image.open(tmp_path/'map.webp') as picture:
        assert picture.size == size
        assert np.abs(np.subtract(picture.getpixel((2, 2)), (177, 171, 162))).max() < 12       # A house
        assert np.abs(np.subtract(picture.getpixel((size[0]-3, 5)), (128, 181, 203))).max() < 12  # and the sea
