"""Run one function over many items in forked workers that share the loaded city."""
from concurrent.futures import ProcessPoolExecutor
import gc
from multiprocessing import get_all_start_methods, get_context
import time

from . import robust

_job = None
STOP = object()


def _call(n):
    """The result of item n, and the faults that a worker has to tell the parent."""
    work, items = _job
    seen = len(robust.faults)
    return work(items[n]), robust.faults[seen:]


def spread(work, items, workers=1, chunk=1, lost=STOP, at=None):
    """The results of `run`, with a line in the log at the start, every minute and at the end, so that a stuck step shows.

    An item that fails gives `lost`, and robust.py lists it with its place at(item). Without `lost` it ends the bake.
    """
    items = list(items)
    name, start = (getattr(work, '__module__', None) or 'work').rpartition('.')[2], time.monotonic()
    shown = start
    if lost is not STOP:
        work = robust.spare(work, name, lost, at)

    def note(done):
        print(f'  {name}: {done} of {len(items)} in {time.monotonic()-start:.0f} s', flush=True)
    if len(items) > 1:
        note(0)
    for n, result in enumerate(run(work, items, workers, chunk), 1):
        robust.check(name)
        yield result
        if time.monotonic()-shown > 60 and n < len(items):
            shown = time.monotonic()
            note(n)
    if len(items) > 1:
        note(len(items))


def run(work, items, workers=1, chunk=1):
    """Yield work(item) in the order of the items, whatever the number of workers.

    Workers fork, so they read the parent's data without a copy, and what work changes stays in the worker.
    It must return everything the parent needs. Without fork, as on Windows, all items run here.
    """
    global _job
    if workers == 1 or len(items) < 2 or 'fork' not in get_all_start_methods():
        yield from map(work, items)
        return
    # The first item builds lazy spatial indices and caches once, for every worker.
    yield work(items[0])
    # Frozen objects are left alone by the workers' garbage collection, which would copy their pages.
    gc.collect()
    gc.freeze()
    _job = work, items
    try:
        with ProcessPoolExecutor(workers, mp_context=get_context('fork')) as pool:
            for result, faults in pool.map(_call, range(1, len(items)), chunksize=chunk):
                robust.faults += faults
                yield result
    finally:
        _job = None
        gc.unfreeze()
