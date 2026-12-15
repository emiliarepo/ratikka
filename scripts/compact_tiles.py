"""Lossless representation of a 193 by 193 signed centimetre grid for web delivery."""
from base64 import b64decode, b64encode
import gzip
import json

import numpy as np


SIDE = 193


def planes(encoded):
    """Fold signed differences into low bits, then pack each bit plane separately."""
    if not isinstance(encoded, str):
        raise ValueError('Missing RC height grid')
    grid = np.frombuffer(b64decode(encoded, validate=True), dtype='<i2')
    if grid.size != SIDE * SIDE:
        raise ValueError('Bad RC height grid')
    # Both differences wrap in int16. A missing neighbour is zero.
    delta = grid.reshape(SIDE, SIDE).copy()
    delta[:, 1:] -= delta[:, :-1]
    delta[1:, :] -= delta[:-1, :]
    folded = ((delta << 1) ^ (delta >> 15)).astype('uint16')
    bits = folded.reshape(1, -1) >> np.arange(16, dtype='uint16')[:, None]
    packed = np.packbits(bits & 1, axis=1, bitorder='little')
    return b64encode(packed).decode('ascii')


def unpack_heights(encoded):
    """Return a downloaded tile's original signed N2000 centimetre grid."""
    data = b64decode(encoded, validate=True)
    bits = np.frombuffer(data, dtype='uint8').reshape((16, (SIDE * SIDE + 7) // 8))
    if np.any(bits[:, -1] > 1):
        raise ValueError('Bad RC height padding')
    columns = np.unpackbits(bits, axis=1, count=SIDE * SIDE, bitorder='little')
    folded = np.arange(16, dtype='uint16')
    values = (columns.astype('uint16') << folded[:, None]).sum(axis=0, dtype='uint16')
    signed = ((values >> 1) ^ -(values & 1)).view('int16').reshape(SIDE, SIDE)
    return signed.cumsum(axis=0, dtype='int16').cumsum(axis=1, dtype='<i2')


def compact(data):
    tile = json.loads(gzip.decompress(data))
    if tile.get('version') != 1 or 'hPlanes' in tile:
        raise ValueError('Expected an unpacked RC v1 tile')
    tile['hPlanes'] = planes(tile.pop('h', None))
    raw = json.dumps(tile, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()
    return gzip.compress(raw, compresslevel=7, mtime=0)
