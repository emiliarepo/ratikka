import type {Cut} from './ground-cuts.js'
import type {Group} from 'three'
import {positionLocal} from 'three/tsl'
import {cutOpening,openings} from '../../render/gpu/openings.js'
import {paint,xyz,type Batch,type Point,type LinePose} from '../../render/mesh.js'
import {aviapolis} from './aviapolis.js'
import {lentoasema} from './lentoasema.js'
import {ringKit} from './ring-kit.js'
import {airportPrints} from './lentoasema-print.js'
import {aviapolisPrints} from './aviapolis-print.js'
import {frames,arch} from './vault.js'
import {airportAccess} from './airport-access.js'
import {glowing} from './station-batch.js'

export type AirportTunnel={tubes:Point[][],airport:Point[],aviapolis:Point[]}

export function tubeSections(points:Point[],register:(points:Point[],draw:(m:Batch)=>void)=>void,width=4){
  const poses=frames(points)
  for(let start=1;start<poses.length;start+=30){
    const end=Math.min(start+30,poses.length)
    register(points.slice(start-1,end),m=>tube(poses,start,end,m,width))
  }
}

function tube(poses:LinePose[],start:number,end:number,m:Batch,width:number){
  for(let i=start;i<end;i++){
    const a=poses[i-1],b=poses[i]
    m.stripe(a,b,-width,width,-.46,0x353639)
    for(let j=0;j<12;j++){
      const colour=[0x302f2e,0x363537,0x3a393a,0x323234][(i+j*j)%4]
      m.quad(arch(a,j,12,width,6.1),arch(a,j+1,12,width,6.1),
        arch(b,j+1,12,width,6.1),arch(b,j,12,width,6.1),colour)
    }
    for(const side of [-1,1]){
      const r=side*width
      m.quad(xyz(a,r,-.46),xyz(b,r,-.46),xyz(b,r,1.2),xyz(a,r,1.2),0x47474a)
      m.stripe(a,b,side*(width-1.3),r,.11,0x5c5b5c)
      m.beam(xyz(a,side*(width-.15),.85),xyz(b,side*(width-.15),.85),.08,.08,0x929190)
    }
    if(i%3===0)m.axis(a,width-.2,1.85,0,.13,.14,1.3,glowing)
  }
}

/** The ground gives way where a tunnel opens to the air. The track runs inwards from its first point. */
export function mouthCut(inwards:Point[],width=4):Cut{
  const p=frames(inwards)[0]
  return {p,s:[-5,30],r:[-width-.05,width+.05],below:p.y+7.3,floor:p.y-.5}
}

/** A short tunnel brings its own floor. Clear all the ground there, as far in as the bore runs straight. */
export function shortCut(inwards:Point[],width:number):Cut{
  const cut=mouthCut(inwards,width),{p}=cut
  let end=30
  for(const [x,,z] of inwards){
    const s=(x-p.x)*p.tx+(z-p.z)*p.tz,r=(z-p.z)*p.tx-(x-p.x)*p.tz
    if(Math.abs(r)>.6)end=Math.min(end,Math.max(8,s))
  }
  return {...cut,s:[-5,end],floor:p.y-1}
}

/** A concrete face around an open end, wide enough to hide the edge of the cut ground. */
export function mouthFace(inwards:Point[],width:number,m:Batch){
  const p=frames(inwards)[0],side=width+1.4,top=8.4,concrete=0x8f8b84
  for(let j=0;j<12;j++){
    const a=arch(p,j,12,width,6.1),b=arch(p,j+1,12,width,6.1)
    const edge=(k:number)=>{
      const u=Math.cos(Math.PI*k/12),v=Math.sin(Math.PI*k/12),reach=Math.min(side/Math.max(1e-6,Math.abs(u)),(top-1.2)/Math.max(1e-6,v))
      return xyz(p,reach*u,1.2+reach*v)
    }
    m.quad(a,b,edge(j+1),edge(j),concrete)
    // The corner between a side and the top.
    if(j===2||j===3||j===8||j===9)m.quad(edge(j),edge(j+1),xyz(p,j<6?side:-side,top),edge(j),concrete)
  }
  for(const s of [-1,1])m.quad(xyz(p,s*width,-.46),xyz(p,s*width,1.2),xyz(p,s*side,1.2),xyz(p,s*side,-.46),concrete)
  m.beam(xyz(p,-side,top),xyz(p,side,top),.5,.35,0xa5a19a)
  // A hill can stand higher than the tunnel just outside it. Wing walls and a floor close the cut there.
  const rim:[s:number,h:number][]=[[0,7.3],[-2,7.3],[-5,2.6]]
  m.quad(xyz(p,-width,-.47),xyz(p,width,-.47),xyz(p,width,-.47,-5),xyz(p,-width,-.47,-5),0x353639)
  for(const side of [-1,1])for(let i=1;i<rim.length;i++){
    const [s0,h0]=rim[i-1],[s1,h1]=rim[i]
    const [near,far]=[side*width,side*(width+.3)].map(r=>
      [xyz(p,r,-.46,s0),xyz(p,r,-.46,s1),xyz(p,r,h1,s1),xyz(p,r,h0,s0)] as const)
    m.quad(...near,concrete)
    m.quad(...far,concrete)
    m.quad(far[3],far[2],near[2],near[3],concrete)
    if(i===rim.length-1)m.quad(near[1],near[2],far[2],far[1],concrete)
  }
}

export function airportPortals(data:AirportTunnel){
  return [data.tubes[0],data.tubes[1],data.tubes[4].slice().reverse(),data.tubes[5].slice().reverse()].map(p=>mouthCut(p))
}

export function* airportTunnel(data:AirportTunnel,root:Group,structures:Batch[],floor:Batch,terminal:boolean){
  const place=terminal?{terminal,kit:yield* ringKit('Lentoaseman',airportPrints)} as const:{terminal,kit:yield* ringKit('Aviapoliksen',aviapolisPrints)} as const
  const access=yield* airportAccess(root,structures,place),lining=paint()
  const keep=openings({worldPos:positionLocal})(access.openings)
  if(keep)cutOpening(lining,keep)
  const hall=place.terminal?yield* lentoasema(data.airport,root,structures,floor,lining,data.tubes.slice(2),place.kit,o=>{if(keep)cutOpening(o,keep)}):
    yield* aviapolis(data.aviapolis,root,structures,floor,lining,data.tubes.slice(0,4),place.kit,o=>{if(keep)cutOpening(o,keep)})
  yield* place.kit.hang(root)
  return {...access,blocked:hall.blocked,dispose(){lining.dispose();hall.dispose();place.kit.dispose();access.dispose()}}
}
