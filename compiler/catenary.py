"""Place supports once against every main and secondary track centreline."""
import numpy as np
import shapely as sh
from .terrain import project_rail


def supports(city,rails):
    """Shift a conflicting support along the track, preserving the stagger."""
    f,r=city.routes[:2]
    lines=[sh.LineString(np.array(pts)[:,[0,2]]) for group in rails.values() for _,pts in group]
    tree=sh.STRtree([*lines,f.line,r.line])
    shifts={}
    for nominal in np.arange(17.5,f.line.length,35):
        key=str(float(nominal))
        for delta in [0,*[d*sign for d in range(1,15) for sign in (-1,1)]]:
            s=nominal+delta
            if s<0 or s>=f.line.length:
                continue
            x,_,z,tx,tz=f.pose(s)
            dist,j,_=project_rail(r,np.array([[x,z]]))
            x1,_,z1,_,_=r.pose(j[0])
            dx=-(x1-x)*tz+(z1-z)*tx
            span=next((b for b in city.land.bridges if b['s0']<=s<=b['s1']),None)
            if ((s>=1150 and 3.33<=dist[0]<7.36) or
                    (span and span['kind']!='granite' and 3.1<dist[0]<8)):
                offsets=[dx*.5]
            elif span and span['kind']=='granite':
                offsets=[-8.65,5.85]
            elif s<1530:
                offsets=[]  # Wire strung across the street between buildings.
            else:
                sides=[min(dx-5.8,-6.8),max(dx+5.8,6.8)] if 1<dist[0]<14 else [-9.,9.]
                offsets=[sides[int(nominal/35)%2]]
            poles=[sh.Point(x-tz*off,z+tx*off) for off in offsets]
            if any(len(tree.query(p,predicate='dwithin',distance=1.51)) for p in poles):
                continue
            if delta:
                shifts[key]=float(s)
            break
        else:
            shifts[key]=None
    return shifts
