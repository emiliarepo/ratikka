"""Measure connected ground widths along known cycle and walking approaches."""
import gzip
import json
from statistics import median

import numpy as np

from compiler.bridge_paths import bank, plane
from compiler.geo import OUT, registry
from compiler.olympiaranta import BASIS, COURT, world
from .bridge_alignment import audit
from .packed_lanes import City

FINISHES = {'cycle': {'cycle', 'asphalt cycleway'}, 'walk': {'pavement', 'asphalt pavement'}}


def profile(city, kind, sections):
    """Sections give station, expected centre and a unit transverse vector."""
    widths = []
    for station, centre, normal in sections:
        def matches(i):
            sample = city.at(*(centre + normal * (i / 10)))
            return sample and sample[0] in FINISHES[kind]

        match = matches(0)
        if not match:
            return dict(status='unjudged' if match is None else 'interrupted',
                        station=station, centre=centre.tolist())
        edges = [next((i for i in range(1, 61) if not matches(i * sign)), 61)
                 for sign in (-1, 1)]
        widths.append((station, (sum(edges) - 1) / 10))
    # Compare one-metre medians to suppress single diagonal raster steps.
    steps = [(abs(median(w for _, w in widths[i-4:i]) - median(w for _, w in widths[i:i+4])), s)
             for i, (s, _) in enumerate(widths) if 4 <= i <= len(widths)-4]
    if not steps:
        return dict(status='unjudged', reason='less than two metres of samples')
    jump, station = max(steps)
    return dict(status='width-step' if round(jump, 2) > .7 else 'continuous', station=station,
                jump=round(jump, 2), minimum=min(w for _, w in widths))


def olympia(city):
    # Independent survey and deck centres, in the Olympia frame.
    stations = [-155, -140, -134, -125, -116, -106]
    normal = BASIS[1]
    for kind, centres in [('cycle', [16.7, 18.93, 20.14, 22.03, 24.66, 26.91]),
                          ('walk', [14.5, 16.55, 17.45, 19.42, 22.03, 24.27])]:
        sections = [(u, world([[u, np.interp(u, stations, centres)]])[0], normal)
                    for u in np.arange(-155., -105.99, .25)]
        yield dict(way=COURT, kind=kind, **profile(city, kind, sections))


def bridges(city, streets):
    with gzip.open(OUT/'paths.rc') as source:
        spans = json.load(source)['bridges']
    for bridge in spans:
        for row in audit(bridge, streets):
            if row['status'] == 'unjudged':
                yield row
                continue
            end = -1 if row['end'] == 'exit' else 0
            side, kind = row['side'], row['kind']
            point = bridge['points'][end]
            (lo, hi), slope, _ = bank(streets, bridge, end, side)[kind]
            normal = np.subtract(plane(point, 0, 1), plane(point, 0, 0))
            sections = [(d, np.array(plane(point, d if end else -d, side*((lo+hi)/2+d*slope))), normal)
                        for d in np.arange(1., 14.01, .25)]
            yield dict(way=bridge['way'], end=row['end'], side=side, kind=kind, deck=row['status'],
                       **profile(city, kind, sections))


if __name__ == '__main__':
    city = City(lambda name: (OUT/name).read_bytes())
    print(json.dumps([*olympia(city), *bridges(city, registry('streets'))], indent=2))
