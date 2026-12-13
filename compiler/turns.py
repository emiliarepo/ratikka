"""Operational crossovers assembled from exactly the stock shown by pointwork."""
import math

import numpy as np


def terminal_paths(rails):
    """Stitch all fragments. A tile boundary or frog must not shorten a return."""
    link = 'w1354191065'
    pieces = [[list(p[:3]) for p in samples] for lines in rails.values()
              for ident, samples in lines if ident == link]
    if not pieces:
        raise ValueError(f'Missing Yliskylä crossover {link}')
    # Northing increases towards Yliskylä. Reject ambiguous alternatives so an
    # upstream way change will be inspected instead of guessing at a switch.
    ends = {}
    for i, piece in enumerate(pieces):
        for end in (piece[0], piece[-1]):
            ends.setdefault(tuple(end), []).append(i)
    chain_ends = [e for e, sections in ends.items() if len(sections) == 1]
    if len(chain_ends) != 2 or any(len(indices) > 2 for indices in ends.values()):
        raise ValueError(f'Inspect connectivity of {link}')
    end = max(chain_ends, key=lambda p:p[2])
    path = [list(end)]
    visited = set()
    for _ in pieces:
        options = [n for n in ends[end] if n not in visited]
        if len(options) != 1:
            raise ValueError(f'Disconnected fragment of {link}')
        i, = options
        visited.add(i)
        piece = pieces[i]
        if tuple(piece[0]) != end:
            piece.reverse()
        path.extend(piece[1:])
        end = tuple(path[-1])
    delta = np.diff(np.asarray(path),axis=0)
    steps = np.hypot(delta[:,0], delta[:,2])
    if not 25 < math.fsum(steps) < 40 or steps.min() < 1e-5 or steps.max() > .5:
        raise ValueError(f'Inspect chainage of {link}')
    return {'12-0':dict(way=link,to='12-1',reverse=True,via=path),
            '12-1':dict(to='12-0',reverse=False)}
