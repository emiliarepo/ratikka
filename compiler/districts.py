"""Data-driven Helsinki architectural district profiles matching src/town/buildings/residential/districts.ts."""
from dataclasses import dataclass


@dataclass(frozen=True)
class DistrictBounds:
    min_x: float
    max_x: float
    min_z: float
    max_z: float

    def contains(self, x: float, z: float) -> bool:
        return self.min_x <= x <= self.max_x and self.min_z <= z <= self.max_z


@dataclass(frozen=True)
class DistrictProfile:
    id: str
    label: str
    bounds: tuple[DistrictBounds, ...]
    bay_width: float
    window_style: str
    plinth_height: float
    coping_height: float


DISTRICT_PROFILES: dict[str, DistrictProfile] = {
    'harbour': DistrictProfile(
        id='harbour',
        label='Kalasatama / Jätkäsaari / Kruunuvuorenranta',
        bounds=(
            DistrictBounds(1350, 2450, -2350, -600),
            DistrictBounds(-2650, -1050, 350, 2300),
            DistrictBounds(3400, 4800, -450, 1100),
        ),
        bay_width=3.25,
        window_style='balcony-grid',
        plinth_height=0.62,
        coping_height=0.26,
    ),
    'otaniemi': DistrictProfile(
        id='otaniemi',
        label='Otaniemi / Keilaniemi',
        bounds=(DistrictBounds(-8400, -5000, -1900, 1700),),
        bay_width=3.55,
        window_style='campus-brick',
        plinth_height=0.55,
        coping_height=0.30,
    ),
    'pasila': DistrictProfile(
        id='pasila',
        label='Pasila / Ilmala',
        bounds=(DistrictBounds(-1850, 250, -4250, -2050),),
        bay_width=3.45,
        window_style='ribbon-slab',
        plinth_height=0.72,
        coping_height=0.34,
    ),
    'vallila': DistrictProfile(
        id='vallila',
        label='Vallila / Käpylä / Hermanni',
        bounds=(DistrictBounds(-250, 2250, -4900, -1850),),
        bay_width=2.95,
        window_style='courtyard-timber',
        plinth_height=0.58,
        coping_height=0.22,
    ),
    'kallio': DistrictProfile(
        id='kallio',
        label='Kallio / Sörnäinen / Hakaniemi',
        bounds=(DistrictBounds(-450, 1350, -2050, -350),),
        bay_width=2.90,
        window_style='perimeter-grid',
        plinth_height=0.78,
        coping_height=0.28,
    ),
    'laajasalo': DistrictProfile(
        id='laajasalo',
        label='Laajasalo / Suburban East',
        bounds=(DistrictBounds(3400, 7200, -2200, 2800),),
        bay_width=3.30,
        window_style='suburban-low',
        plinth_height=0.48,
        coping_height=0.22,
    ),
    'central': DistrictProfile(
        id='central',
        label='Central / Kruununhaka / Punavuori',
        bounds=(DistrictBounds(-1550, 1350, -350, 2100),),
        bay_width=2.85,
        window_style='arched-paired',
        plinth_height=0.86,
        coping_height=0.30,
    ),
}

ORDERED_DISTRICTS: tuple[str, ...] = (
    'harbour',
    'otaniemi',
    'pasila',
    'vallila',
    'kallio',
    'laajasalo',
    'central',
)


def classify_district(
    x: float,
    z: float,
    *,
    kind: str = '',
    year: int | None = None,
    floors: int | None = None,
    sompa: bool = False,
) -> str:
    """Classify a building into a Helsinki architectural district profile."""
    if sompa:
        return 'harbour'
    for district_id in ORDERED_DISTRICTS:
        profile = DISTRICT_PROFILES[district_id]
        if any(b.contains(x, z) for b in profile.bounds):
            return district_id
    if kind == 'campus':
        return 'otaniemi'
    if kind in ('office', 'works'):
        return 'pasila'
    if kind == 'waterfront' or (kind == 'modern' and (year or 0) >= 2008):
        return 'harbour'
    if kind == 'timber':
        return 'vallila'
    if kind in ('classic', 'jugend', 'civic'):
        return 'central'
    if floors is not None and 0 < floors <= 3:
        return 'laajasalo'
    return 'pasila' if 1970 <= (year or 0) < 2000 else 'kallio'
