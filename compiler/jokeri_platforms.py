"""Line 15 design edges. Leave the source measurements on Profile intact."""


def fit(profile):
    for rail in profile.routes.values():
        rail.jokeri_platforms = {}
        for stop in rail.stops:
            code = stop['code']
            edge = profile.platforms.get(code)
            if edge is None:
                if code not in ('H0744', 'H0745'):
                    raise ValueError(f'No boarding face for {code}')
                # Huopalahti has two open ways. Retain the HSL projections.
                edge = dict(length=45., width=3., midOffset=0., way=[])
            # Allow for two whole mesh intervals at the ramps, including
            # Itäkeskus where the mapped edge extends beyond the buffer.
            stop['s'] = round(min(stop['s'], rail.line.length-19), 3)
            half = edge['length']/2
            mid = stop['s'] + edge['midOffset']
            a = max(0., min(mid-half, stop['s']-19))
            b = min(rail.line.length, max(mid+half, stop['s']+19))
            # The 8.8 m end sections cut inside bends at these ramp toes.
            if code in ('E0757', 'E0763', 'E0766', 'H0747'):
                a += 6
            if code in ('E0757', 'H0747'):
                b -= 2
            rail.jokeri_platforms[code] = dict(
                length=b-a, midOffset=(a+b)/2-stop['s'],
                width=edge['width'], way=edge['way'])
    return profile


def settings(rail, stop):
    if rail.key not in ('15-1', '15-0'):
        return {}
    return rail.jokeri_platforms[stop['code']]


def platform_pose(rail, stop, seq):
    return rail.pose(seq)
