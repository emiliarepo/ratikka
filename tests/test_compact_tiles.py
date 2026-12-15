import base64
import gzip
import json

import numpy as np
import pytest

from scripts.compact_tiles import compact, planes, unpack_heights


def b64(buf):
    return base64.b64encode(buf).decode('ascii')


def test_endpoints_mixed_signs_and_signed_wrap():
    values = np.random.default_rng(42).integers(-32768, 32768, size=(193, 193), dtype='<i2')
    values[0, :3] = [-32768, 32767, 0]
    values[-1, -3:] = [0, 32767, -32768]
    tile = dict(version=1, i=-38, k=7, h=b64(values), props=[['tree', 2, 0, 'Mänty']], edges='a')
    src = gzip.compress(json.dumps(tile).encode())
    data = compact(src)
    assert data == compact(src)
    packed = json.loads(gzip.decompress(data))
    recovered = unpack_heights(packed.pop('hPlanes'))
    assert recovered.dtype == '<i2'
    assert recovered.shape == (193, 193)
    assert dict(packed, h=b64(recovered)) == tile


def test_constant_field_and_plane_order():
    heights = np.full((193, 193), -2, dtype='<i2')
    raw = base64.b64decode(planes(b64(heights)))
    assert raw == (b'\1' + bytes(4656)) * 2 + bytes(14 * 4657)
    assert len(gzip.compress(raw)) < 200


def test_reject_bad_grids_and_padding():
    with pytest.raises(ValueError):
        planes(b64(bytes(193 * 193)))
    with pytest.raises(ValueError):
        unpack_heights(b64(bytes(16 * 4657 - 1)))
    with pytest.raises(ValueError):
        unpack_heights(b64(bytes(16 * 4657 - 1) + b'\x08'))
    with pytest.raises(ValueError):
        compact(gzip.compress(b'{"version":1,"hPlanes":""}'))
    with pytest.raises(ValueError):
        compact(gzip.compress(b'{"version":2}'))
