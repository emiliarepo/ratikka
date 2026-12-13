"""The running rails, deck strips, rock cut and landing share one surface."""
from pathlib import Path
import json
import subprocess
import numpy as np
from scipy.spatial import cKDTree
from .geo import compact
from .landings import Patch, ease


def profiles(land):
    """Reuse the engine-independent section solver for every renderer."""
    spec=dict(bridges=land.bridges,routes={r.key:r.export() for r in land.routes})
    script=Path(__file__).with_name('sections.mjs')
    rows=json.loads(subprocess.check_output(['node',str(script)],input=compact(spec)))
    for b,data in zip(land.bridges,rows,strict=True):
        b.update(data)


def cut(land):
    for b in land.bridges:
        axis=np.array(b['points'])
        x,y,z,u,v=axis.T
        s=np.linspace(0,b['b']-b['a'],len(x))
        tree=cKDTree(axis[:,[0,2]])
        spans=np.array(b['surface']['rows'])
        # Keep the existing undercrossings, exposed rock, piers and sea below.
        # The cap is an upper bound only. A 3 cm tolerance below the lowest
        # walking surface covers centimetre packing and rail section camber.
        for start in range(0,len(s)-1,45):
            sub=axis[start:start+46]
            p=Patch(land,(sub[:,0].min()-22,sub[:,2].min()-22,
                          sub[:,0].max()+23,sub[:,2].max()+23))
            _,j=tree.query(p.pts)
            dx,dz=p.pts[:,0]-x[j],p.pts[:,1]-z[j]
            at=s[j]+dx*u[j]+dz*v[j]
            lateral=dz*u[j]-dx*v[j]
            crown=np.interp(at,s,y)
            floor=np.full_like(at,100.)
            for i in range(len(b['surface']['bands'])):
                l,r,ya,yb=[np.interp(at,spans[:,0],spans[:,n+i*4]) for n in range(1,5)]
                in_band=(l-2.85<=lateral)&(lateral<=r+2.85)
                floor=np.where(in_band,np.minimum(floor,np.minimum(ya,yb)),floor)
            # At the outer ends, taper height below the edge of the crossing.
            distance=np.minimum(at,s[-1]-at)
            w=ease((distance+3.4)/2.05)
            # Outer pavement falls faster than the rail at the crown approaches.
            # Reserve the height of its first run so dry terrain cannot show
            # through the deck in the first few metres.
            if b['left']==4.65:
                shoulder=(lateral>3.1)&(lateral<14.)
                d=at if b['kind']=='passage' else s[-1]-at
                floor=np.where(shoulder,np.minimum(floor,-.035-.56*ease((d+2.4)/7)),floor)
            cap=(crown+floor-.030).reshape(p.h.shape)
            p.blend(np.minimum(p.h,cap),w.reshape(p.h.shape))
