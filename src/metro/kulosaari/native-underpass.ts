import {Group} from 'three'
import type {Ground} from '../../core/spatial.js'
import type {MetroData,MetroDirection} from '../data.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {paving} from './panels.js'
import {kulosaariA as A} from './source-plan.js'

// Only called under the exact immutable Kulosaari A loopback profile.
export const fitted={
  floor:7.905,deck:13.255,rail:12.155,packed:13.35,southJoin:-4,northJoin:64.8,
  southMouth:0,northMouth:Math.hypot(A.publicApproaches.south.xz[0]-A.publicApproaches.north.xz[0],
                                  A.publicApproaches.south.xz[1]-A.publicApproaches.north.xz[1]),
  westBlend:[3184,3336],eastBlend:[3548,3597],
} as const
const [sx,sz]=A.publicApproaches.south.xz,[nx,nz]=A.publicApproaches.north.xz
const u=(nx-sx)/fitted.northMouth,v=(nz-sz)/fitted.northMouth
export const xy=(s:number,l:number):[number,number]=>[sx+s*u-l*v,sz+s*v+l*u]
export const sl=(x:number,z:number):[number,number]=>[(x-sx)*u+(z-sz)*v,-(x-sx)*v+(z-sz)*u]
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const smooth=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
export function gradeCorrection(x:number,existing:number=fitted.packed){
  const [a,b]=fitted.westBlend,[c,d]=fitted.eastBlend
  return x<=a||x>=d?0:(fitted.rail-existing)*smooth((x-a)/(b-a))*smooth((d-x)/(d-c))
}
function gradedTrack(d:MetroDirection):MetroDirection{
  return {...d,points:d.points.map(p=>{
    const delta=gradeCorrection(p[1],p[2])
    return delta!==0&&p[3]<-2025&&p[3]>-2146?[p[0],p[1],p[2]+delta,p[3]]:p
  })}
}
function gradedStation(station:Station):Station{
  if(station.id!==A.station)return station
  if(!station.platform.every(p=>p[1]===14.45)||station.entrances.length!==1||
    station.entrances[0].id!==A.entrance||station.entrances[0].landing[1]!==14.45)
    throw Error('Unrecognised stock Kulosaari station; do not apply fit')
  return {...station,
    platform:station.platform.map(([x,,z])=>[x,fitted.deck,z]),
    entrances:station.entrances.map(e=>({...e,x:A.door[0],y:fitted.floor,z:A.door[1],
      landing:[e.landing[0],fitted.deck,e.landing[2]]})),
  }
}
export function gradePrototype(data:MetroData):MetroData{
  return {...data,directions:data.directions.map(gradedTrack),stations:data.stations.map(gradedStation)}
}
export const publicMarker=A.door
// 31145/1: the OSM marker lies at the front of the inlet grate, not
// the masonry/glass plane. Retain it as the stable player-facing ID.
const CAD_N=49.18,CAD_E=3.054
export const doorFace=xy(CAD_N,CAD_E)
const [doorS,doorL]=sl(...doorFace)
export const doorway={s:doorS,l:doorL,point:[doorFace[0],fitted.floor,doorFace[1]] as Point}
const start=fitted.southJoin,end=fitted.northJoin
type Band=readonly [number,number]
type Samples=readonly (readonly [number,number])[]

// E-E total 8 m. The choices of division alignment and deck thickness
// are geometry sensitivity inputs, NOT asserted as-built works.
const left=-4.82,right=3.18,split=-1.82,margin=.5,cycle=2.5,foot=3.6,racks=1.4
export const clearSection={left,right,split,margin,cycle,foot,racks}
export function corridorLimits(s:number):Band {
  const width=s<0?smooth((s-start)/-start):s>fitted.northMouth?smooth((end-s)/(end-fitted.northMouth)):1
  // At A the registered base section turns slightly left in this
  // local frame. No compression of the main 8 m carriage.
  const crossShift=-.126*smooth((s-35)/11)
  return [mix(-1.95,left+crossShift,width),mix(2.12,right+crossShift,width)]
}
const walkBand=(s:number,l:number)=>{
  const band=corridorLimits(s)
  return l>=band[0]&&l<=band[1]
}
export function sectionFloor(l:number){
  // Same crossfall, plus the 5 cm kerb at the split.
  return fitted.floor+.02*(l-doorL)-(l<split?.05:0)
}
function lerpTable(table:Samples,x:number){
  const i=table.findIndex(([p])=>p>x),a=table[Math.max(0,i-1)],b=table[i<0?table.length-1:i]
  return i<0?b[1]:i===0?a[1]:mix(a[1],b[1],(x-a[0])/(b[0]-a[0]))
}
// The supported inner envelope also owns the clip in the four old rail
// formation skins that used to span its physically open corridor.
export const underpassCeiling=(s:number)=>lerpTable([[.65,10.365],[8,10.265],[19.5,10.28],[31.6,10.235],
  [34.5,10.43],[40,10.69],[44,10.53],[49,10.67],[54,10.61],[56.7,10.565]],s)
const roomSection=([a,b]:Band):number[]=>[a,split-.002,split,b].filter(p=>p>=a&&p<=b)
const railClear=2.257
export function nativeUnderpass(g:Ground){
  const native=g.surface.bind(g)
  const floor=(s:number,l:number)=>{
    const ref=sectionFloor(l)
    if(s<1.35){
      const edge=native(...xy(start,l))
      return mix(edge.y,ref,smooth((s-start)/(1.35-start)))
    }
    if(s>57.8){
      const edge=native(...xy(end,l))
      return mix(ref,edge.y,smooth((s-57.8)/(end-57.8)))
    }
    return ref
  }
  // Lower headspace envelope: a conservative public-person section.
  // This is not a claim about the concealed original highway soffit.
  const roof=underpassCeiling
  const world=([s,h,l]:Point):Point=>{
    const [x,z]=xy(s,l)
    return [x,h,z]
  }
  const group=new Group(),b=new Batch(world),tile=paving()
  const stone=new Batch(world,tile,undefined,([s,,l])=>[s/2.4,l/2.4])
  group.name='Ukko-Pekan porras · public underpass and retained headspace'
  const light=(s:number)=>.5+.18*Math.cos((s-1.5)*Math.PI*.8)+
    .6*Math.max(0,1-Math.min(s,56.7-s)/6)+.33*Math.max(0,1-Math.abs(s-doorS)/4)
  const slab=(s:number,t:number,l:number,r:number,p:number,q:number)=>{
    const shade=(h:number,d:number)=>light(h)*(1-.46*Math.max(0,Math.abs(d+.83)-3))*
      (1+.11*Math.cos(d*Math.PI)*Math.cos((h-1.5)*Math.PI*.8))
    const cycleway=r<split,road=cycleway?b:stone
    road.quad([s,floor(s,l),l],[t,floor(t,p),p],[t,floor(t,q),q],[s,floor(s,r),r],
      cycleway?0x626568:0xb1aaa5,[shade(s,l),shade(t,p),shade(t,q),shade(s,r)])
  }
  const ds=.40
  const knots=[start,0,.65,1.35,8,19.5,31.6,34.5,40,44,49,54,56.7,57.8,fitted.northMouth,end,doorS-3.02,doorS+3.02].sort((a,b)=>a-b)
  const bins=knots.flatMap((s,i)=>{
    if(i===0)return [s]
    const a=knots[i-1],n=Math.ceil((s-a)/ds)
    return Array.from({length:n},(_,l)=>mix(a,s,(l+1)/n))
  })
  for(let i=1;i<bins.length;i++){
    const s=bins[i-1],t=bins[i]
    const [a,z]=corridorLimits(s),[c,d]=corridorLimits(t)
    const one=roomSection([a,z]),two=roomSection([c,d])
    for(let j=1;j<one.length;j++){
      // Grade the actual transverse samples: one triangle spanning the
      // full footway borrowed up to 2.7 cm from the outer crown at the seam.
      const n=j===2?1:26
      for(let k=0;k<n;k++){
        slab(s,t,mix(one[j-1],one[j],k/n),mix(one[j-1],one[j],(k+1)/n),
          mix(two[j-1],two[j],k/n),mix(two[j-1],two[j],(k+1)/n))
      }
    }
    if(s<.65||t>56.7)continue
    // Low-volume explicit underside. The existing motorway isn't hidden.
    b.quad([s,roof(s),z],[t,roof(t),d],[t,roof(t),c],[s,roof(s),a],0xc1bdb7,[light(s),light(t),light(t),light(s)])
    for(const l of [split-.045,split+.045]){
      const y=sectionFloor(l)+.002
      b.quad([s,y,l-.032],[t,y,l-.032],[t,y,l+.032],[s,y,l+.032],l<split?0xe7dcb8:0x6c6965)
    }
    for(const sign of [0,1]){
      // The one documented recess in the east wall; no second access.
      if(sign&&s>=doorS-3.02001&&t<=doorS+3.02001)continue
      const l=sign?z:a,r=sign?d:c
      const base=floor(s,l),next=floor(t,r),k=sign?-1:1
      b.quad([s,base,l],[t,next,r],[t,next+.27,r],[s,base+.27,l],0x777777,
        [light(s)*.35,light(t)*.35,light(t),light(s)])
      b.quad([s,base+.27,l],[t,next+.27,r],[t,roof(t),r],[s,roof(s),l],0xcac9c6,
        [light(s)*.63,light(t)*.63,light(t)*1.28,light(s)*1.28])
      for(const h of [.28,1.42]){
        b.quad([s,base+h,l+k*.006],[t,next+h,r+k*.006],[t,next+h+.012,r+k*.006],[s,base+h+.012,l+k*.006],0x888684)
      }
    }
  }
  for(let s=1.5;s<56.4;s+=2.5){
    const y=roof(s)
    for(const l of [-3.23,.42,2.3]){
      b.box(s,y-.079,l,.18,.082,.97,0x596062)
      b.quad([s-.069,y-.081,l-.425],[s+.069,y-.081,l-.425],
        [s+.069,y-.081,l+.425],[s-.069,y-.081,l+.425],0xfffaeb,[1.55,1.55,1.55,1.55])
    }
    const [left,right]=corridorLimits(s)
    for(const l of [left+.035,right-.035]){
      if(l>0&&Math.abs(s-doorS)<3.15)continue
      b.box(s,sectionFloor(l),l,.081,y-sectionFloor(l),.046,0x767771)
    }
  }
  const signs=concourseSigns(b,'Kulosaari','Brändö')
  const trim=0x9ca1a1,steel=0x3b4145
  for(const [s,k] of [[.65,1],[56.7,-1]]){
    const y=roof(s),[a,d]=corridorLimits(s),mid=(a+d)*.5
    b.box(s,y,mid,.71,.64,d-a+1.07,0x93908d)
    b.box(s,y+.55,mid,.83,.116,d-a+1.24,trim)
    b.box(s-k*.363,y+.11,mid,.019,.027,d-a+.97,steel)
    for(const l of [a-.255,d+.255]){
      b.box(s,sectionFloor(l)-.29,l,.71,y-sectionFloor(l)+.29,.53,0x9a9893)
      b.box(s-k*.36,sectionFloor(l)-.15,l,.021,.41,.534,0x656462)
      for(let j=0;j<4;j++)b.box(s-k*.363,sectionFloor(l)+.57+j*.44,l,.016,.009,.52,0x656462)
    }
    const signL=.75
    b.box(s-k*.417,y+.018,signL,.138,.465,3.54,steel)
    signs.face(xy(s-k*.493,signL),[u*k,v*k],y+.038,3.482,.418,'platform')
    const m=xy(s-k*.39,d-.065)
    b.box(s-k*.39,y+.536,d-.065,.062,.27,.059,trim)
    b.box(s-k*.39,y+.792,d-.065,.632,.64,.632,0xcd2c20)
    for(const [dx,dz] of [[u,v],[v,-u],[-u,-v],[-v,u]])
      signs.face([m[0]-.321*dx,m[1]-.321*dz],[dx,dz],y+.802,.62,.62,'metro')
  }
  for(const s of [40.7,53.01]){
    const limit=corridorLimits(s)[1]
    b.box(s+1.2,sectionFloor(limit)-.024,limit-.11,2.52,.144,.158,steel)
    for(let i=0;i<5;i++){
      const x=s+i*.6,l=limit-.73,y=sectionFloor(l)
      for(const d of [l-.43,l+.43]){
        b.box(x,sectionFloor(d)-.022,d,.041,.81,.041,trim)
        b.box(x,sectionFloor(d),d,.12,.031,.12,steel)
      }
      b.box(x,y+.76,l,.041,.047,.903,trim)
      b.box(x,y+.36,l,.03,.044,.85,trim)
    }
  }
  const blade=doorS+2.47
  b.box(blade,roof(blade)-.52,1.897,.112,.481,.481,0xd91f20)
  b.box(blade,roof(blade)-.048,1.897,.05,.058,.045,steel)
  for(const k of [-1,1])signs.face(xy(blade-.064*k,1.897),[u*k,v*k],roof(blade)-.511,.459,.459,'metro')
  const freeSigns=signs.finish(group)
  const dispose=b.finish(group),release=stone.finish(group),mesh=eastMeshProbe(group)
  function move(from:Point,x:number,z:number){
    const [s,l]=sl(x,z),[a,c]=sl(from[0],from[2])
    if(s<start||s>end)return
    if(a<start-.10||a>end+.10||Math.abs(from[1]-floor(s,l))>.205)return
    if(!walkBand(s,l)||!walkBand(a,c)){
      if(Math.abs(s-doorS)<1.13&&Math.abs(l-doorL)<.58)return
      return false
    }
    const level=mesh.contact(from,x,z,(p,u,v)=>{
      const [j,k]=sl(u,v)
      if(j>=start&&j<=end&&walkBand(j,k))return undefined
      if(j<start+.19||j>end-.19){
        const g=native(u,v,p[1])
        if(!g.blocked&&Math.abs(g.y-p[1])<.11)return g.y
      }
    })
    if(level===undefined||mesh.body(from,[x,level,z]))return false
    return level
  }
  return {group,floor,roof,mesh,move,minimumHeadroom:railClear,
    step(s:number,l:number){
      const [x,z]=xy(s,l)
      return {x,z,y:native(x,z).y}
    },
    dispose(){group.removeFromParent();dispose();release();freeSigns();tile?.dispose();group.clear()},
  }
}
