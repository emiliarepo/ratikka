"""One owner per coplanar patch of the packed, double-sided building shells."""
from base64 import b64decode, b64encode
from collections import defaultdict

import numpy as np
import shapely as sh

from .geo import ROOT, T, read

# The renderer can remove these shells independently. Never transfer shared
# coverage to a shell that may disappear when its bespoke replacement loads.
REPLACED = {'b740432','b743682','b740965','b740069','b743320','b792319',
            'b786836','b832741','b831889','b741097','b761168','b739969',
            'b873275','b873276','b873277','b873278',
            'b793735','b739766','b875020','b739675','b741006','b746149',
            'b740042','b739932','b740121'}


# Keep the existing collision/foundation input unchanged. The render pass also
# excludes independently replaced sites, checked against the live JS registry.
RENDER_EXCLUDED = REPLACED | {'b765817','b766658','b744793','b740267','b739700',
                              'b741324','b831827','b794282','b794284','b739664',
                              'b739694','b739782','b881427','b739621','b740009',
                              'b739940','b881279','b881280','b740067',
                              'bw459827472','bw8059222','bhsy1003715918','bhsy101792024N',
                              'bhsy103399529N','bhsy103399530P','bhsy103532949J',
                              'bhsy101572424T','bhsy1021879383','bw1267922277','bw91227660'}
for group in read(ROOT/'compiler/overrides/arcades.json').values():
    RENDER_EXCLUDED.update(group)


def conflicts(tri, owner=None):
    """Yield connected sets of triangles sharing positive area on an exact plane."""
    normal = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
    axis = abs(normal).argmax(axis=1)
    sign = np.sign(normal[np.arange(len(tri)), axis])
    n = normal // np.maximum(1, np.gcd.reduce(normal, axis=1))[:, None] * sign[:, None]
    eq = np.column_stack((n, (n*tri[:, 0]).sum(axis=1)))
    order = np.lexsort(eq.T)
    cuts = np.flatnonzero(np.any(np.diff(eq[order], axis=0), axis=1))+1
    bounds = np.r_[0, cuts, len(order)]
    for start in np.flatnonzero(np.diff(bounds)>1):
        ids = order[bounds[start]:bounds[start+1]]
        first = ids[0]
        if not sign[first]:
            continue
        j = axis[first]
        xy = tri[ids][:, :, [(j+1)%3, (j+2)%3]]
        if len(ids)==2:
            # Most pairs are the two halves of one rectangular wall.
            common = (xy[0,:,None]==xy[1]).all(axis=2)
            if common.sum()==2:
                a,b = xy[0,common.any(axis=1)]
                c,d = xy[0,~common.any(axis=1)][0],xy[1,~common.any(axis=0)][0]
                def side(p):
                    return np.sign((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))
                if side(c)!=side(d):
                    continue
        polygons = sh.polygons(xy)
        i,k = sh.STRtree(polygons).query(polygons)
        select = i<k
        i,k = i[select],k[select]
        hits = sh.relate_pattern(polygons[i],polygons[k],'2********')
        if not hits.any():
            continue
        involved = set(i[hits]) | set(k[hits])
        if owner is not None:
            # Include adjoining triangles of the same shell so that a party
            # wall clips against the neighbouring rectangle, not its diagonal.
            adjacent = (owner[ids[i]]==owner[ids[k]]) & ~hits
            hits[adjacent] = sh.relate_pattern(polygons[i[adjacent]],polygons[k[adjacent]],'****1****')
        graph = defaultdict(set)
        for a,b in zip(i[hits],k[hits]):
            graph[a].add(b)
            graph[b].add(a)
        while graph:
            a, todo = graph.popitem()
            component = {a}
            while todo:
                b = todo.pop()
                if b not in component:
                    component.add(b)
                    todo.update(graph.pop(b))
            if not component & involved:
                continue
            indices = sorted(component)
            yield j, eq[first], ids[indices], sign[ids[indices]], polygons[indices]


def lift(region, axis, plane, direction, *, fractional=False):
    """Retriangulate including holes, keeping source winding in centimetres."""
    faces = sh.get_parts(sh.constrained_delaunay_triangles(region))
    xyz = np.empty((len(faces),3,3))
    xy = sh.get_coordinates(faces).reshape(-1,4,2)[:,:3]
    axes = [(axis+1)%3,(axis+2)%3]
    xyz[:,:,axes] = xy
    xyz[:,:,axis] = (plane[3]-xy@plane[axes])/plane[axis]
    packed = xyz if fractional else np.rint(xyz).astype('int64')
    if not fractional and np.any(abs(packed-xyz)>1e-6):
        return None
    if not len(faces) and region.area:
        raise ValueError('Triangulation lost a facade')
    # GEOS winding is not part of the constrained triangulation contract.
    n = np.cross(packed[:,1]-packed[:,0], packed[:,2]-packed[:,0])
    flip = n[:,axis]*direction<0
    packed[flip] = packed[flip,::-1]
    return packed


def resolve(tri, owner, records):
    changes = {}
    for axis, plane, ids, signs, polys in conflicts(tri,owner):
        groups = defaultdict(list)
        for i,s,p in zip(ids,signs,polys):
            groups[owner[i],s].append((i,p))
        # Keep upward roof lighting. Prefer surveyed surfaces to extrusions,
        # then a stable feature ID, independent of tile traversal order.
        def priority(key):
            row,s = key
            b = records[row]
            return (axis==1 and s<0, not b['mesh'], b['id'], -s)
        # Intersections of interior diagonals need not land on the packed
        # grid. Dissolve those diagonals before making any cuts. On a
        # double-sided shell, keep the dominant winding for coincident regions.
        if len(set(owner[ids]))==1:
            region = sh.union_all(polys)
            surfaces = {s:sh.union_all(polys[signs==s]) for s in set(signs)}
            direction = max(surfaces, key=lambda s:(surfaces[s].area,s))
            faces = lift(region,axis,plane,direction)
            if faces is not None:
                if len(surfaces)>1:
                    axes = [(axis+1)%3,(axis+2)%3]
                    p = sh.polygons(faces[:,:,axes])
                    reverse = sh.area(sh.intersection(p,surfaces[-direction]))
                    forward = sh.area(sh.intersection(p,surfaces[direction]))
                    flip = reverse>forward
                    faces[flip] = faces[flip,::-1]
                for i in ids:
                    changes[i] = []
                changes[ids[0]] = faces
                continue
        covered = sh.GeometryCollection()
        for key in sorted(groups,key=priority):
            items = groups[key]
            region = sh.union_all([p for _,p in items])
            remaining = region.difference(covered)
            if len(items)>1 or remaining.area<region.area:
                faces = lift(remaining,axis,plane,key[1])
                if faces is None:
                    # A fractional intersection cannot be represented in RC.
                    # Never round a new cut into a crack in the adjacent shell.
                    for i,p in items:
                        if covered.covers(p):
                            changes[i] = []
                        else:
                            covered = covered.union(p)
                    continue
                for i,_ in items:
                    changes[i] = []
                changes[items[0][0]] = faces
            covered = covered.union(region)
    return changes


def outside(tri, cuts, most=5.):
    """Rows of `cuts` with a corner more than `most` centimetres outside the triangle that they replace."""
    out = []
    for n, *flat in cuts:
        if n >= len(tri):
            out.append(n)
            continue
        if not flat:
            continue
        face, p = tri[n].astype(float), np.reshape(flat, (-1, 3))
        edges = np.roll(face, -1, axis=0)-face
        normal = np.cross(edges[0], edges[1])
        size = np.linalg.norm(normal)
        if not size:
            out.append(n)
            continue
        inward = np.cross(normal, edges)
        inward /= np.linalg.norm(inward, axis=1)[:, None]
        beyond = -np.einsum('pej,ej->pe', p[:, None]-face, inward)
        if max(np.abs((p-face[0]) @ normal).max()/size, beyond.max()) > most:
            out.append(n)
    return out


def redundant(tri):
    """Catch collapsed edges and exact repeats left by off-grid intersections."""
    normal = np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    # Canonical vertex order is for comparison only. Keep the actual winding.
    indices = np.lexsort(tri.transpose(2,0,1))
    canonical = np.take_along_axis(tri,indices[:,:,None],axis=1).reshape(-1,9)
    order = np.lexsort((-normal[:,1], *canonical.T))
    repeated = np.all(canonical[order[1:]]==canonical[order[:-1]],axis=1)
    discard = ~np.any(normal,axis=1)
    discard[order[1:][repeated]] = True
    return discard


def shells(tiles, excluded):
    records, origins, arrays = [], [], []
    for (x,z), buildings in tiles.items():
        origin = np.array([x*T+T//2,0,z*T+T//2])*100
        for b in buildings:
            if b.get('landmark') or b['id'] in excluded:
                continue
            records.append(b)
            origins.append(origin)
            arrays.append(np.frombuffer(b64decode(b['tri']),'<i4' if b.get('wide') else '<i2').reshape(-1,3,3)+origin)
    if not arrays:
        return [], [], []
    # Deterministic tie break even when an input layer changes iteration order.
    records,origins,arrays = map(list,zip(*sorted(zip(records,origins,arrays),
                                               key=lambda r:(not r[0]['mesh'],r[0]['id']))))
    return records, origins, arrays


def consolidate(tiles, skyline):
    """Work in city centimetres across tile edges, then repack both LODs."""
    records, origins, arrays = shells(tiles, REPLACED)
    if not arrays:
        return 0
    lengths = list(map(len,arrays))
    owner = np.repeat(np.arange(len(records)),lengths)
    tri = np.concatenate(arrays)
    changes = resolve(tri,owner,records)
    offsets = np.cumsum([0,*lengths])
    for row in sorted({owner[i] for i in changes}):
        a,end = offsets[row:row+2]
        arrays[row] = np.asarray([t for i in range(a,end)
                                  for t in changes.get(i,tri[i:i+1])]).reshape(-1,3,3)
    discard = redundant(np.concatenate(arrays))
    offsets = np.cumsum([0,*map(len,arrays)])
    total = 0
    changed = {}
    for row in range(len(records)):
        b = records[row]
        a,end = offsets[row:row+2]
        faces = arrays[row][~discard[a:end]]
        if not len(faces):
            raise ValueError(f"Fully covered building requires review: {b['id']}")
        local = np.asarray(faces)-origins[row]
        kind = '<i4' if b.get('wide') else '<i2'
        if np.any(abs(local)>np.iinfo(kind).max):
            raise ValueError(b['id'])
        packed = b64encode(local.astype(kind)).decode('ascii')
        if packed==b['tri']:
            continue
        b['tri'] = packed
        changed[b['id']] = b['tri']
        total += len(faces)-lengths[row]
    for rows in skyline.values():
        for r in rows:
            if r[8] and r[4] in changed:
                r[8] = changed[r[4]]
    return total


def partition(axis, plane, ids, signs, polys, owner, records, raw):
    """Node once so both sides of each fractional cut use the same vertices."""
    edges = sh.union_all(sh.boundary(polys))
    cells = sh.get_parts(sh.polygonize(sh.get_parts(edges)))
    # An enclosed cell with no source triangle is an opening. Keep it empty.
    cell, source = sh.STRtree(polys).query(sh.point_on_surface(cells), predicate='covered_by')
    def priority(j):
        b = records[owner[ids[j]]]
        # A tiny building may have no distant mesh. Never give it part of
        # a raw skyline shell which still needs coverage when the tile retires.
        return (b['id'] not in raw, axis == 1 and signs[j] < 0,
                not b['mesh'], b['id'], -signs[j], ids[j])
    winners = {}
    for c,j in zip(cell,source):
        if c not in winners or priority(j) < priority(winners[c]):
            winners[c] = j
    parts = defaultdict(list)
    for c,j in sorted(winners.items()):
        parts[j].append(cells[c])
    result = {}
    for j,i in enumerate(ids):
        region = sh.coverage_union_all(parts[j])
        result[i] = lift(region,axis,plane,signs[j],fractional=True)
    axes = [(axis+1)%3,(axis+2)%3]
    faces = sh.polygons(np.concatenate(list(result.values()))[:,:,axes])
    final = sh.union_all(faces)
    # Square centimetres. Allow only overlay arithmetic noise.
    if (sh.union_all(polys).symmetric_difference(final).area > 1e-5 or
            abs(sh.area(faces).sum()-final.area) > 1e-5):
        raise ValueError(f'Facade coverage mismatch at {records[owner[ids[0]]]["id"]}')
    return result


def pieces(groups, tri, owner, records, origins, raw):
    """Rows of `cuts` for each house, from sets of triangles on one plane that share area."""
    first = np.searchsorted(owner,np.arange(len(records)))
    changed = {}
    for group in groups:
        for i,faces in partition(*group,owner,records,raw).items():
            if len(faces)==1 and any(np.array_equal(np.roll(faces[0],k,axis=0),tri[i]) for k in range(3)):
                continue
            row = owner[i]
            key = records[row]['id']
            coords = (faces-origins[row]).ravel()
            changed.setdefault(key,[]).append([int(i-first[row]),*coords.tolist()])
    return changed


def redivide(tiles, before, raw):
    """Give the walls that some houses share with others an owner again, after a change to their triangles.

    `tiles` holds the houses, `before` the old triangles of the changed ones by id, `raw` the ids on the skyline.
    Returns the houses that have other rows now."""
    was = {at:[{**b,'tri':before.get(b['id'],b['tri'])} for b in houses] for at,houses in tiles.items()}
    touched, rows = set(), None
    for state in (was,tiles):
        records, origins, arrays = shells(state,RENDER_EXCLUDED)
        if not arrays:
            return []
        lengths = list(map(len,arrays))
        owner = np.repeat(np.arange(len(records)),lengths)
        place = np.arange(len(owner))-np.repeat(np.cumsum([0,*lengths[:-1]]),lengths)
        tri = np.concatenate(arrays)
        groups = []
        for group in conflicts(tri):
            faces = {(records[owner[i]]['id'],int(place[i])) for i in group[2]}
            if any(name in before for name,_ in faces) or faces & touched:
                touched |= {f for f in faces if f[0] not in before}
                groups.append(group)
        rows = pieces(groups,tri,owner,records,origins,raw) if state is tiles else None
    out = []
    for b in records:
        kept = [r for r in b.get('cuts',()) if b['id'] not in before and (b['id'],r[0]) not in touched]
        now = sorted(kept+rows.get(b['id'],[]),key=lambda r:r[0])
        if now!=b.get('cuts',[]):
            b.pop('cuts',None)
            if now:
                b['cuts'] = now
            out.append(b)
    return out


def supplement(tiles, skyline):
    """Finish visual meshes after deriving collision from the surveyed floors."""
    from .wall_faces import repair
    records, origins, arrays = shells(tiles, RENDER_EXCLUDED)
    if not arrays:
        return 0
    raw = {r[4]:r for rows in skyline.values() for r in rows if r[8]}
    restored = 0
    for b, origin, faces in zip(records, origins, arrays):
        mirror = raw.get(b['id'])
        if mirror and (mirror[8]!=b['tri'] or bool(len(mirror)>10 and mirror[10])!=bool(b.get('wide'))):
            raise ValueError(f"Different skyline mesh for {b['id']}")
        if not b['mesh']:
            continue
        changes = repair(faces)
        if not changes:
            continue
        for index, replacement in changes.items():
            faces[index] = replacement
        kind = '<i4' if b.get('wide') else '<i2'
        local = faces - origin
        if np.any(abs(local)>np.iinfo(kind).max):
            raise ValueError(f"Façade outside tile storage for {b['id']}")
        b['tri'] = b64encode(local.astype(kind)).decode('ascii')
        if mirror:
            mirror[8] = b['tri']
        restored += len(changes)
    lengths = list(map(len,arrays))
    owner = np.repeat(np.arange(len(records)),lengths)
    tri = np.concatenate(arrays)
    changed = pieces(conflicts(tri),tri,owner,records,origins,raw)
    for b in records:
        b.pop('cuts',None)
        r = raw.get(b['id'])
        # What follows the cuts in a row keeps its place.
        if r and len(r)>11:
            r[11:12] = [None]*(len(r)>12)
        if b['id'] not in changed:
            continue
        b['cuts'] = sorted(changed[b['id']])
        if r:
            if len(r)==9:
                r.append(None)
            if len(r)==10:
                r.append(False)
            r[11:12] = [b['cuts']]
    return restored
