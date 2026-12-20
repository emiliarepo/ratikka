import numpy as np
from rasterio.features import rasterize
from rasterio.transform import Affine
from shapely import Polygon, box

from compiler.space import burned


def test_surface_batches_preserve_order_holes_and_zero_material():
    base = box(-3, -3, 10, 10)
    overlay = Polygon(box(1, 1, 9, 9).exterior.coords, [box(3, 3, 7, 7).exterior.coords])
    entries = [(base, 7)] * 8192 + [(overlay, 3), (box(4, 4, 6, 6), 0)]
    transform = Affine.translation(-1.5, -1.5) @ Affine.scale(1/3)
    shape = (42, 42)
    expected = rasterize(entries, out_shape=shape, transform=transform, dtype='uint8')
    np.testing.assert_array_equal(burned(entries, shape, transform), expected)
    assert not burned([], shape, transform).any()
