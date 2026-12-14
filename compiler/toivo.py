"""Hopealaakso. Keep the surveyed asphalt cycle link across the turning rails."""
from .geo import Feature, Layer
from .layout import ASPHALT_CYCLE


def prepare(city):
    strip = city.streets.by_id.get('s658348')
    if strip is None:
        return
    ends = [city.streets.by_id.get(key) for key in ('s575650', 's575651')]
    if (strip.get('materiaali') != 'Asfalttibetoni' or strip.get('alatyyppi') != 'Ajorata, muu'
            or strip.g.bounds[3] >= 155 or not 16 < strip.g.area < 20
            or any(f is None or f.get('material') != ASPHALT_CYCLE
                   or f.g.distance(strip.g) > .05 for f in ends)):
        raise ValueError('Review Hopealaakso cycle crossing and adjoining lanes')
    # The generic transverse-way pass can select the N-S cycle crossing instead.
    # This narrow E-W inventory polygon already supplies both kerb returns.
    link = Feature('cycle-'+strip.id, strip.g, dict(material=ASPHALT_CYCLE, priority=16,
                   path=True, source=strip.id))
    city.surfaces = Layer([*city.surfaces, link])
