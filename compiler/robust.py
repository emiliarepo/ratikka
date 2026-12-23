"""A bad shape must not end a bake of several hours, and must not pass unseen either.

The shape library can fail on valid shapes whose edges almost coincide. Such an operation runs again on
cleaned shapes and a millimetre grid. If that fails too, a step that can do without the tile leaves it as
it was. The bake writes all of these to audit.json, and qa/bake_faults.py refuses a city that lost
something beside a served line.
"""
import functools
import os
import pickle

import numpy as np
import shapely as sh

GRID = .001
# So many lost tiles mean a fault in the code, not in a shape.
MANY = 20
OPERATIONS = dict(union_all=1, unary_union=1, union=2, intersection=2, difference=2, symmetric_difference=2)

faults = []
# Folder for the shapes of each fault, or none.
inputs = None


def around(value):
    """The bounds of the first shape among nested arguments, or none."""
    if isinstance(value, sh.Geometry):
        return None if value.is_empty else [round(v, 1) for v in value.bounds]
    if isinstance(value, (list, tuple, np.ndarray)):
        return next((at for v in value if (at := around(v))), None)
    return None


def square(tile):
    """The bounds of a tile (i, k, ...)."""
    i, k = tile[:2]
    return [i*192, k*192, i*192+192, k*192+192]


def note(kind, step, error, shapes, at=None):
    """List a fault: an operation that was repaired or failed, or a place that a step lost."""
    row = dict(kind=kind, step=step, error=str(error)[:200], at=at or around(shapes))
    if inputs:
        os.makedirs(inputs, exist_ok=True)
        row['inputs'] = f'{step}-{os.getpid()}-{len(faults)}.pkl'
        with open(os.path.join(inputs, row['inputs']), 'wb') as out:
            pickle.dump(shapes, out)
    faults.append(row)
    print(f'  fault {kind} in {step} at {row["at"]}: {row["error"]}', flush=True)


def _cleaned(shapes):
    return sh.make_valid(shapes if isinstance(shapes, sh.Geometry) else np.asarray(shapes, dtype=object))


def _wrap(operation, inputs):
    """`operation` with a second try. Its first `inputs` arguments are shapes."""
    @functools.wraps(operation)
    def call(*args, **options):
        try:
            return operation(*args, **options)
        except sh.errors.GEOSException as error:
            shapes, rest = args[:inputs], args[inputs:]
            if inputs == 2 and any(np.ndim(a) for a in shapes):
                # Keep the exact result of all pairs that work.
                pairs = np.broadcast(*(np.asarray(a, dtype=object) for a in shapes))
                out = np.empty(pairs.shape, dtype=object)
                out.flat = [call(a, b, *rest, **options) for a, b in pairs]
                return out
            try:
                result = operation(*map(_cleaned, shapes), *rest, **{**options, 'grid_size': options.get('grid_size') or GRID})
            except sh.errors.GEOSException:
                note('failed', operation.__name__, error, shapes)
                raise
            note('repaired', operation.__name__, error, shapes)
            return result
    call.exact = operation
    return call


def spare(work, step, lost, at):
    """`work` that gives `lost` for an item it fails on, and lists that."""
    def attempt(item):
        try:
            return work(item)
        except Exception as error:
            note('lost', step, f'{type(error).__name__}: {error}', item, at(item))
            return lost
    return attempt


def check(step):
    if sum(f['kind'] == 'lost' and f['step'] == step for f in faults) > MANY:
        raise RuntimeError(f'{step} lost more than {MANY} places')


def install():
    """Give the overlay functions of shapely their second try. The methods of a shape call these functions."""
    for name, inputs in OPERATIONS.items():
        if not hasattr(getattr(sh, name), 'exact'):
            setattr(sh, name, _wrap(getattr(sh, name), inputs))
