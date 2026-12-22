"""Classify Tapiola's apparent platform controls without fitting a runtime berth."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import osmium as osm
from pyproj import Transformer
from shapely import Point, Polygon
from shapely.ops import unary_union

from compiler.metro import CACHE, ROOT, TRAIN, require, rows
from qa.metro_tapiola import DOCK_LENGTH, TAPIOLA, source
from qa.metro_tapiola_fixture import axis_for, fit

BANK_IDS=(474426740,474426732)   # west, east
BANK_FEET=(4683865933,4683865912)
STOP_NODES=(5320337648,5320337649)
STOP_CODES=('E0005','E0006')
DOOR_CENTRE_BUDGET=DOCK_LENGTH/2-max(TRAIN['doors'])-TRAIN['doorWidth']/2

# Pixel-box picks of recognizable lower tread/apron features.
# HSL 11.08.2025: render @150 dpi 5230x7090, crop x=2039..4916,
# y=1418..2836. Axial projection is visual-only; this is a stylized cutaway.
HSL_LEFT=((950,967),(1142,1150))
HSL_RIGHT=((2107,2123),(1004,1013))
HSL_FEET=(((1071,1095),(1100,1110)),((1909,1940),(991,1009)))
# JCDecaux full 4270x2421 render @180 dpi. Adaptation for signage,
# including wide apron boxes immediately beyond the lower treads.
AD_EDGES=(1097.,3118.)
AD_FEET=((1145.,1234.),(2974.,3064.))
AD_TREAD_GLYPHS=((893.,1145.),(3064.,3317.))


def picks(bounds,axis):
    return [float(np.dot([x,y],axis)) for x in bounds[0] for y in bounds[1]]


def schematic():
    t=np.array([1161.,-138.]); t/=np.linalg.norm(t)
    hsl=[picks(q,t) for q in (HSL_LEFT,HSL_RIGHT,*HSL_FEET)]
    pl=[min(hsl[1])-max(hsl[0]),max(hsl[1])-min(hsl[0])]
    h=[min(hsl[3])-max(hsl[2]),max(hsl[3])-min(hsl[2])]
    ad=AD_EDGES[1]-AD_EDGES[0]
    return dict(
        metricGeoregistration=False,
        adLowerTreadGlyphWidths=[b-a for a,b in AD_TREAD_GLYPHS],
        hslFigurativeProjectionAtNominal90m=[round(DOCK_LENGTH*h[0]/pl[1],3),round(DOCK_LENGTH*h[1]/pl[0],3)],
        adTreadOrApronAtNominal90m=[
            round(DOCK_LENGTH*(AD_FEET[1][0]-AD_FEET[0][1])/ad,3),
            round(DOCK_LENGTH*(AD_FEET[1][1]-AD_FEET[0][0])/ad,3)],
        adWestInsetIfScaled=[round(DOCK_LENGTH*(x-AD_EDGES[0])/ad,3) for x in AD_FEET[0]],
        adEastInsetIfScaled=[round(DOCK_LENGTH*(AD_EDGES[1]-x)/ad,3) for x in AD_FEET[1][::-1]],
    )


def inspect(pbf,feed):
    refer=set((*TAPIOLA['platforms'],*BANK_IDS))
    refs={}
    for obj in osm.FileProcessor(pbf,osm.osm.WAY).with_filter(osm.filter.IdFilter(refer)):
        refs[obj.id]=tuple(n.ref for n in obj.nodes)
    require(set(refs)==refer and all(n in refs[w] for n,w in zip(BANK_FEET,BANK_IDS,strict=True)),
            'Tapiola lower bank source references')
    shared=[[w for w in TAPIOLA['platforms'] if n in refs[w]] for n in BANK_FEET]
    require(all(shared),'Tapiola reused boarding outline nodes')
    proj=Transformer.from_crs(4326,3879,always_xy=True)

    def xy(lon,lat):
        x,y=proj.transform(lon,lat)
        return np.array([x-25497000,6673000-y])
    controls={}
    head_ids=tuple(next(n for n in refs[w] if n!=foot) for w,foot in zip(BANK_IDS,BANK_FEET,strict=True))
    for obj in osm.FileProcessor(pbf,osm.osm.NODE).with_filter(osm.filter.IdFilter(set((*BANK_FEET,*STOP_NODES,*head_ids)))):
        controls[obj.id]=xy(obj.lon,obj.lat),dict(obj.tags)
    require(len(controls)==6 and all(controls[n][1].get('public_transport')=='stop_position'
          and controls[n][1].get('ref')==code for n,code in zip(STOP_NODES,STOP_CODES,strict=True)),
          'Tapiola stop-position tag semantics')
    _,_,ways=source(pbf)
    origin=unary_union([Polygon(ways[p]) for p in TAPIOLA['platforms']]).centroid
    with ZipFile(feed) as f:
        stops={r['stop_code']:r for r in rows(f,'stops') if r['parent_station']==TAPIOLA['id']}
        has_paths='pathways.txt' in f.namelist()
    require(set(stops)==set(STOP_CODES),'Tapiola GTFS stop inventory')
    result=[]
    branches=schematic()
    branches['osmLowerWayLengthMetres']=[round(float(np.linalg.norm(controls[n][0]-controls[h][0])),3)
                                         for n,h in zip(BANK_FEET,head_ids,strict=True)]
    for i,code in enumerate(STOP_CODES):
        axis=axis_for(ways,i)
        c,t,n,_,_=fit(axis,axis.project(origin))
        east_t=t*(1-2*i)
        first,last=[float((controls[k][0]-c)@east_t) for k in BANK_FEET]
        feed=stops[code]
        gtfs=xy(float(feed['stop_lon']),float(feed['stop_lat']))
        stop=controls[STOP_NODES[i]][0]
        if_front=stop-t*TRAIN['length']/2
        width=DOCK_LENGTH-(last-first)
        # Allow either observed deck foot to reach an actual end, no
        # assumed equal inset, margins or front marker; endpoints each
        # have this full interval of ambiguity.
        starts=(last-DOCK_LENGTH, first)
        target_i=(-DOOR_CENTRE_BUDGET,DOOR_CENTRE_BUDGET)
        allow=float(max(abs(x+DOCK_LENGTH/2) for x in starts))
        west=branches['adWestInsetIfScaled']
        east=branches['adEastInsetIfScaled']
        conditional=(
            max(first-west[1]+DOCK_LENGTH/2,last+east[0]-DOCK_LENGTH/2),
            min(first-west[0]+DOCK_LENGTH/2,last+east[1]-DOCK_LENGTH/2))
        result.append(dict(
            code=code,mappedFootSeparation=round(last-first,3),
            footOnlyWestEdgeInterval=[round(x,3) for x in starts],
            footOnlyEastEdgeInterval=[round(x+DOCK_LENGTH,3) for x in starts],
            footOnlyUncertaintyMetres=round(width,3),maxCentreOffsetIfFeetAnywhere=round(allow,3),
            cappedDoorCentreInterval=[round(x,3) for x in target_i],
            adApparentCentreIntervalIfDiagramScaled=[round(x,3) for x in conditional],
            gtfsLocationType=feed['location_type'],
            gtfsAlongTrackFromCandidate=round(float((gtfs-c)@east_t),3),
            gtfsLateralFromCandidate=round(float((gtfs-c)@n),3),
            osmAlongTrackFromCandidate=round(float((stop-c)@east_t),3),
            osmIfLeadingCabAlongTrackFromCandidate=round(float((if_front-c)@east_t),3),
            osmGtfsDistance=round(float(np.linalg.norm(stop-gtfs)),3)))
    return dict(status='not independently registered; no playable pack',bankFeet=shared,
                reusedFootNodeIds=list(BANK_FEET),schematics=branches,
                gtfsIncludesPathways=has_paths,byDirection=result)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pbf',type=Path,default=CACHE/'osm/Helsinki.osm.pbf')
    parser.add_argument('--feed',type=Path,default=CACHE/'hsl/hsl.zip')
    args=parser.parse_args()
    pin=json.loads((ROOT/'compiler/sources/metro/central.json').read_text())
    for k,path in [('pbf',args.pbf),('gtfs',args.feed)]:
        with path.open('rb') as f:
            require(hashlib.file_digest(f,'sha256').hexdigest()==pin[k],'pinned '+k)
    print(json.dumps(inspect(args.pbf,args.feed),indent=2))


if __name__=='__main__':
    main()
