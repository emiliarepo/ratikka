"""Find independently supported edges on a measured lowest floor."""
from collections import Counter

import numpy as np
import shapely as sh


def surveyed_rim(tri):
    """Return the entire CCW rim for terrain checks and a wall evidence mask."""
    y = tri[:,:,1]
    bottom = y == y.min()
    n = np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    flat = bottom.all(axis=1)
    if not flat.any() or (n[flat,1]>=0).any():
        return
    floors = sh.polygons(tri[flat][:,:,[0,2]])
    slab = sh.union_all(floors)
    if (slab.geom_type!='Polygon' or slab.interiors or not slab.is_valid
            or slab.area != -.5*n[flat,1].sum()):
        return
    # Never round an intersection into a new wall endpoint.
    ring = sh.get_coordinates(slab.exterior)
    if not np.array_equal(ring,np.rint(ring)):
        return
    if not sh.is_ccw(slab.exterior):
        ring = ring[::-1]
    edges = np.stack((ring[:-1],ring[1:]),axis=1).astype(np.int64)
    vertical = abs(n[:,1]) <= .04*np.linalg.norm(n,axis=1)
    ids = np.flatnonzero(bottom.sum(axis=1)==2)
    high = np.argmin(bottom[ids],axis=1)
    walls = tri[ids[:,None],(high[:,None]+[2,1])%3][:,:,[0,2]]
    counts = Counter(map(tuple,walls.reshape(-1,4)))
    # Demand a closed measured side even where it leans too far to
    # extend. A truncated floor or doorway cannot supply this witness.
    if any(counts[tuple(edge.flat)]!=1 or counts[tuple(edge[::-1].flat)] for edge in edges):
        return
    upright = set(map(tuple,walls[vertical[ids]].reshape(-1,4)))
    take = np.array([tuple(edge.flat) in upright for edge in edges])
    # Even a matched edge adjoining a leaning wall could flank a recess.
    take &= np.roll(take,1) & np.roll(take,-1)
    if not take.any():
        return
    # Keep upper galleries, ramps and their approaches clear in plan.
    upper = ~flat & ~vertical & (n[:,1]<0)
    if upper.any():
        projections = sh.polygons(tri[upper][:,:,[0,2]])
        take &= sh.distance(sh.linestrings(edges),sh.union_all(projections))>65
    if take.any():
        return edges,take
