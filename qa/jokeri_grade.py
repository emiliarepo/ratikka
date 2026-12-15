"""Run python -m qa.jokeri_grade to emit the crossing inventory and fit residuals."""
import json

import numpy as np

from compiler.jokeri import load
from compiler.jokeri_grade import fit, terrain


def audit(profile, inventory, ground):
    result = {}
    for key, route in profile.routes.items():
        s = route.station
        grade = np.diff(route.h) / np.diff(s)
        mid = (s[1:] + s[:-1])/2
        platform = np.zeros_like(grade, dtype=bool)
        for stop in route.stops:
            edge = profile.platforms.get(stop['code'], {})
            center = stop['s'] + edge.get('midOffset', 0)
            platform |= abs(mid-center) <= edge.get('length', 44)/2
        open_track = np.ones_like(s, dtype=bool)
        for row in inventory[key]:
            open_track &= (s < row['start']-16) | (s > row['end']+16)
        error = abs(ground[key] - route.h)
        worst = np.argmax(error * open_track)
        other = profile.routes['15-0' if key == '15-1' else '15-1']
        _, index = other.tree.query(route.xy)
        result[key] = dict(
            samples=int(open_track.sum()),
            median_m=float(np.median(error[open_track])),
            p95_m=float(np.percentile(error[open_track], 95)),
            max_m=float(error[worst]), worst_station_m=float(s[worst]),
            max_grade=float(abs(grade).max()),
            max_platform_grade=float(abs(grade[platform]).max()),
            max_grade_change_per_m=float(abs(np.diff(grade)/np.diff(mid)).max()),
            max_nearest_track_difference_m=float(abs(route.h-other.h[index]).max()),
        )
    return result


if __name__ == '__main__':
    profile = load()
    inventory = fit(profile)
    print(json.dumps(dict(metrics=audit(profile, inventory, terrain(profile)),
                          crossings=inventory), indent=2, allow_nan=False))
