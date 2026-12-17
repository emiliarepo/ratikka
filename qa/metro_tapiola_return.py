"""Fit the mapped terminal pocket to both real preview through routes."""
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from shapely import LineString, Point
from shapely.ops import substring

from compiler.metro import TRAIN,require
from qa.metro_tapiola_turnback import geometry,envelope

MIN_RADIUS=190.
HALF=TRAIN['length']/2
MAX_DISPLACEMENT=3.
MAX_GRADE=.01

def chain(points):
    return np.r_[0.,np.linalg.norm(np.diff(points,axis=0),axis=1).cumsum()]

def fit_side(old,route,direction,turnout,fork, span=28.):
    # Work outward from the station on both sides. A tight turnout is
    # not a teleporter: the branches inherit position and tangent from
    # the exact two game mainlines, then head through the mapped siding.
    if direction==0:
        tracks=np.array(route['points'])[::-1]
        station=route['stops'][0]['s']
    else:
        tracks=np.array(route['points'])
        station=route['stops'][-1]['s']
    s=(tracks[:,0]-station)*(2*direction-1)
    own=np.array(old)
    ss=np.r_[np.arange(0,np.ceil(LineString(own).length-.01)),LineString(own).length]
    obs=np.array([LineString(own).interpolate(at).coords[0] for at in ss])
    ground_truth=obs.copy()
    # Strongly keep the departure berth and exact main-line lead. Four
    # metres before the switch remain fitted main-track tie points.
    same=ss<turnout-5
    main=ss<=turnout
    obs[main]=np.column_stack([np.interp(ss[main],s,tracks[:,k]) for k in (1,3)])
    # Keep one shared rail through the reversing point on both routes.
    frozen=ss>=fork+36.
    w=np.ones(len(ss));w[same|frozen]=1e10
    size=len(ss)
    d2=sparse.diags([1.,-2.,1.],[0,1,2],shape=(size-2,size))
    path=spsolve((sparse.diags(w)+span**4*(d2.T@d2)).tocsc(),w[:,None]*obs)
    path[same|frozen]=obs[same|frozen]
    d=chain(path)
    # x/z points are metres apart except the exact pivot or final 1m.
    # Take curvature over adjacent pads ≥1m, not over a sub-metre tail.
    length=np.linalg.norm(np.diff(path,axis=0),axis=1)
    tangent=np.diff(path,axis=0)/length[:,None]
    radius=1/(np.linalg.norm(np.diff(tangent,axis=0),axis=1)/(length[:-1]+length[1:])*2+1e-12)
    residual=np.linalg.norm(path-ground_truth,axis=1).max()
    # Pull rail heights from the same through-track until the turnout.
    # Ease to a common provisional −26.35 m at the fork/pocket. The
    # whole branch below the turnout has bounded gradient, not surveyed.
    y=np.interp(np.minimum(ss,turnout),s,tracks[:,2])
    h=float(np.interp(turnout,s,tracks[:,2]))
    v=np.clip((ss-turnout)/(fork-turnout-14),0,1)
    y+=(v*v*(3-2*v))*(-26.35-h)
    grades=np.abs(np.diff(y)/np.diff(d))
    return path,y,d,dict(minRadius=round(float(radius.min()),3),maxMappedResidual=round(float(residual),3),
                        maxGrade=round(float(grades.max()),6))

def build_return(pbf,data):
    model=geometry(pbf)
    w=model['facts']
    a,ha,sa,ka=fit_side(model['westApproach'],data['directions'][1],1,w['westSwitchFromBerth'],w['westForkFromBerth'])
    b,hb,sb,kb=fit_side(model['eastApproach'][::-1],data['directions'][0],0,w['eastSwitchFromBerth'],w['eastForkFromBerth'])
    for k in (ka,kb):
        require(k['minRadius']>=MIN_RADIUS and k['maxMappedResidual']<MAX_DISPLACEMENT and k['maxGrade']<=MAX_GRADE,
                'Tapiola actual pocket fit '+str((ka,kb)))
    go,back=LineString(a),LineString(b[::-1])
    require(np.max(np.abs(a[-1]-b[-1]))<.001 and abs(ha[-1]-hb[-1])<.001,'Tapiola same rail at cab reversal')
    # Recompute after smooth fitting, never inherit straight-line
    # segment safety claims untested.
    west_hold=262.
    east_hold=140.
    east_release=185.
    c0,c1=envelope(go,back,west_hold,east_release)
    require(c0>=3.2 and c1>=3.5,'Tapiola physical staged pose clearance')
    # Safety, rendered chain and heights all use the same validated
    # final coordinates. No claimed surveyed y or live signals.
    return dict(schema=1,approval='local-simulation-only',
                west=np.column_stack([sa,a[:,0],ha,a[:,1]]).round(5).tolist(),
                east=np.column_stack([sb[-1]-sb[::-1],b[::-1,0],hb[::-1],b[::-1,1]]).round(5).tolist(),
                westHold=west_hold,eastHold=east_hold,eastRelease=east_release,
                surveyed=False,checks=dict(west=ka,east=kb,waitGap=c0,exitGap=c1))
