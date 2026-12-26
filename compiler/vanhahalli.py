"""Eteläranta 9. Use the register at grade and the two YLRE stair strips at w0."""
import numpy as np
import shapely as sh

from .geo import T
from .walls import outlines

HALL = 'b741324'
RADII = {'flowers':.445, 'tub':.259, 'gantry':.109, 'cycle':.046, 'crossing':.046}
A = np.array([405.98, 416.63])
B = np.array([400.63, 459.92])
L = float(np.linalg.norm(B-A))
ALONG = (B-A)/L
INLAND = np.array([-ALONG[1], ALONG[0]])


def steps(streets, sea):
    """Four courses down to the sea. Use RC triangle levels for the actual treads."""
    stone = streets.by_id['s481180']
    nosing = streets.by_id['s481152']
    edge = sh.LineString([A, B])
    if (stone.get('alatyyppi') != 'Portaat' or nosing.get('alatyyppi') != 'Portaat'
            or edge.difference(sea.by_id['w0'].g.boundary.buffer(.08)).length > .1
            or sh.LineString([A+INLAND*.63, B+INLAND*.63]).intersection(stone.g).length < 42
            or sh.LineString([A+INLAND*1.49, B+INLAND*1.49]).intersection(nosing.g).length < 42):
        raise ValueError('Recheck Eteläranta steps on the municipal shoreline')

    def at(s, d, drop=0):
        x, z = A+s*ALONG+d*INLAND
        return [round(float(x), 4), round(1.932-.062*s/L-drop, 4), round(float(z), 4)]

    faces = []
    # The upper lip reaches the dry apron beyond the DEM's one metre shore cell.
    # Vertical returns share the stone finish but are ignored by indexMesh.
    for i, (a, b) in enumerate([(2.08, 1.38), (1.38, 1.035), (1.035, .69), (.69, .345), (.345, 0)]):
        drop = .158*i
        points = []
        def quad(p, q, r, t):
            points.extend([*p, *q, *r, *p, *r, *t])
        quad(at(0,a,drop), at(L,a,drop), at(L,b,drop), at(0,b,drop))
        base = drop+.158 if i < 4 else 2.2
        quad(at(0,b,drop), at(L,b,drop), at(L,b,base), at(0,b,base))
        if i == 0:
            quad(at(L,a), at(0,a), at(0,a,.55), at(L,a,.55))
        for end in (0, L):
            quad(at(end,a,drop), at(end,b,drop), at(end,b,2.2), at(end,a,2.2))
        faces.append([12, stone.id if i else nosing.id, points])
    outline = [at(s,d)[::2] for s,d in [(0,2.08),(L,2.08),(L,0),(0,0)]]
    return dict(way=stone.id, name='Etelärannan laituriportaat', meshLevels=True,
                axis=[*A,*ALONG,L,1.932,1.87,0], outline=outline, faces=faces,
                rim=[], supports=[])


def lower_bed(x, z, h):
    """Recess only the metre grid beneath the stonework to prevent intersections."""
    along=(x-A[0])*ALONG[0]+(z-A[1])*ALONG[1]
    d=(x-A[0])*INLAND[0]+(z-A[1])*INLAND[1]
    use=(along>=-.15)&(along<=L+.15)&(d>=-.1)&(d<2)
    ceiling=1.932-.062*along/L-.056-np.maximum(0.,1.62-d)*.465
    return np.where(use,np.minimum(h,ceiling),h)


def prepare(city):
    from .landings import Patch
    panel=steps(city.streets,city.land.sea)
    patch=Patch(city.land,(396,414,409,463))
    patch.put(lower_bed(patch.x,patch.z,patch.h))
    return panel


def street(height):
    # Surveyed signposts. End flower tubs are inferred from the 2022 photographs.
    props=[('gantry',369.265,406.528,'w255909295'),
           ('crossing',367.379,372.534,'n2104693350'),
           ('cycle',372.526,457.124,'n2271420868')]
    for end in (-1,1):
        for side in (-1,1):
            x,z=(side*6.18,-43.29) if end<0 else (side*2.135,43.53)
            props.append(('flowers' if end<0 else 'tub',round(378.15+x*.99857+z*.05347,3),
                         round(413.9+z*.99857-x*.05347,3),f'{HALL}/pot/{end}/{side}'))
    return [[kind,x,round(float(height(x,z)),3),z,key] for kind,x,z,key in props]


def index_walls(walls, buildings, props):
    # LoD2 joins the returns of the transept diagonally. Use the municipal ground
    # ring on all four seam copies, preserving the original ID and adjacent enclosure.
    poly, = outlines(buildings.by_id[HALL].g)
    keys={row[-1] for row in props}
    for rows in walls.values():
        rows[:]=[row for row in rows if row[0] not in keys]
        for i, (source, _) in enumerate(rows):
            if source==HALL:
                rows[i]=[HALL,poly]
    for kind,x,_,z,key in props:
        base=sh.Point(x,z).buffer(RADII[kind],quad_segs=3)
        ring = [sh.get_coordinates(base.exterior)[:-1].round(2).tolist()]
        for i in range(int((x-1.5)//T),int((x+1.5)//T)+1):
            for k in range(int((z-1.5)//T),int((z+1.5)//T)+1):
                walls.setdefault((i,k),[]).append([key,ring])
