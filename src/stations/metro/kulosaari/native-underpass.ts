import {Group} from 'three'
import type {Ground} from '../../../town/ground/spatial.js'
import type {MetroData,MetroDirection} from '../../../travel/metro/data.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point,type Station} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {tuckAway} from '../../../core/tuck.js'
import {information,paving,underpassFinish} from './panels.js'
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
export function gradedTrack(d:MetroDirection):MetroDirection{
  const track={...d,points:d.points.map((p):MetroDirection['points'][number]=>{
    const delta=gradeCorrection(p[1],p[2])
    return delta!==0&&p[3]<-2025&&p[3]>-2146?[p[0],p[1],p[2]+delta,p[3]]:p
  })}
  // These stay for the whole ride, and few read them again.
  tuckAway([track],['points'])
  return track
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
// 31145/1: the OSM marker lies at the front of the inlet grate, not
// the masonry/glass plane. Retain it as the stable player-facing ID.
const CAD_N=49.18,CAD_E=3.054
export const doorFace=xy(CAD_N,CAD_E)
const [doorS,doorL]=sl(...doorFace)
export const doorway={s:doorS,l:doorL,point:[doorFace[0],fitted.floor,doorFace[1]] as Point}
export const transom={soffit:fitted.floor+3.82,half:2.68,front:-1.64}
const start=fitted.southJoin,end=fitted.northJoin
type Band=readonly [number,number]
type Samples=readonly (readonly [number,number])[]

// E-E total 8 m. The choices of division alignment and deck thickness
// are geometry sensitivity inputs, NOT asserted as-built works.
const left=-4.82,right=3.18,split=-1.82,cycle=2.5,racks=1.4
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
  const mortar=typeof document==='undefined'?undefined:batchArtwork(512,512,underpassFinish)
  const concrete=new Batch(world,mortar,undefined,([s,y,l])=>[s/2.5,(y+l*.53)/2.5])
  const asphalt=new Batch(world,mortar,undefined,([s,,l])=>[s/1.76,l/1.76])
  const stone=new Batch(world,tile,undefined,([s,,l])=>[s/2.4,l/2.4])
  group.name='Ukko-Pekan porras · public underpass and retained headspace'
  const light=(s:number)=>.31+.14*Math.cos((s-1.5)*Math.PI*.8)+
    .85*Math.max(0,1-Math.min(s,56.7-s)/8)+.53*Math.max(0,1-Math.abs(s-doorS)/4)
  const slab=(s:number,t:number,l:number,r:number,p:number,q:number)=>{
    const shade=(h:number,d:number)=>{
      const wall=1-.56*Math.max(0,Math.abs(d+.83)-3)
      const spill=Math.max(0,1-Math.abs(h-doorS)/3)*Math.max(0,d*.27)
      const bike=d>1.69&&h>1.6&&h<38.8?.16*(1+Math.cos((h-2.28)*Math.PI*2/1.47)):0
      return wall*light(h)*(1+spill-bike+.13*Math.cos(d*Math.PI)*Math.cos((h-1.5)*Math.PI*.8))
    }
    const cycleway=r<split,paved=!cycleway&&(s<1.6||s>=42.9&&s<55.9),road=paved?stone:asphalt
    road.quad([s,floor(s,l),l],[t,floor(t,p),p],[t,floor(t,q),q],[s,floor(s,r),r],
      paved?0xa99e91:cycleway?0x78797e:0x98989a,[shade(s,l),shade(t,p),shade(t,q),shade(s,r)])
  }
  const ds=.40
  const {soffit,front,half}=transom
  const knots=[start,0,.65,1.35,1.6,8,19.5,31.6,34.5,40,42.9,44,49,54,55.9,56.7,57.8,fitted.northMouth,end,
    doorS-3.02,doorS+3.02,doorS-half,doorS+half].sort((a,b)=>a-b)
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
    if(s<.65||t>56.7){
      for(const [l,r,k] of [[a,c,-1],[z,d,1]]){
        const wall=(p:number,m:number)=>{
          const base=floor(p,m),height=native(...xy(p,m)).y
          const run=Math.min(p-start,end-p)
          return [base,Math.max(height+.075,base+Math.min(.62,run*.18))]
        }
        const [u,h]=wall(s,l),[v,j]=wall(t,r)
        concrete.quad([s,u-.05,l],[t,v-.05,r],[t,j,r],[s,h,l],0xb0aaa2,[.32,.32,1,1])
        b.quad([s,h,l],[t,j,r],[t,j,r+k*.34],[s,h,l+k*.34],0xbcb9ae)
        b.quad([s,h,l+k*.34],[t,j,r+k*.34],[t,v-.4,r+k*.34],[s,u-.4,l+k*.34],0x898581)
      }
      continue
    }
    const bay=Math.abs((s+t)*.5-doorS)<half
    const l=bay?front:z,r=bay?front:d
    concrete.quad([s,roof(s),l],[t,roof(t),r],[t,roof(t),c],[s,roof(s),a],0xc6beb3,
      [light(s),light(t),light(t)*.67,light(s)*.67])
    if(bay){
      b.quad([s,roof(s),front],[t,roof(t),front],[t,soffit,front],[s,soffit,front],0xc2bbb4,[.57,.54,.24,.25])
      concrete.quad([s,soffit,front],[t,soffit,front],[t,soffit,d+.14],[s,soffit,z+.14],0xcecac7,[.35,.35,.68,.68])
    }
    if(s>=1.35){
      const kerb=(p:number,d:number,h=0):Point=>[p,sectionFloor(d)+.003+h,d]
      b.quad(kerb(s,split),kerb(t,split),kerb(t,split+.14),kerb(s,split+.14),0xa47c6d)
      b.quad(kerb(s,split),kerb(t,split),kerb(t,split,-.05),kerb(s,split,-.05),0x6c5146)
      if(s>=1.6&&t<38.8){
        const x=z-racks,y=d-racks
        b.quad(kerb(s,x),kerb(t,y),kerb(t,y+.1),kerb(s,x+.1),0xaaa79a)
      }
    }
    for(const sign of [0,1]){
      // The one documented recess in the east wall; no second access.
      if(sign&&s>=doorS-3.02001&&t<=doorS+3.02001)continue
      const l=sign?z:a,r=sign?d:c
      const base=floor(s,l),next=floor(t,r),k=sign?-1:1
      concrete.quad([s,base,l],[t,next,r],[t,next+.27,r],[s,base+.27,l],0x818084,
        [light(s)*.35,light(t)*.35,light(t),light(s)])
      concrete.quad([s,base+.27,l],[t,next+.27,r],[t,roof(t)-.29,r],[s,roof(s)-.29,l],0xd3cfc6,
        [light(s)*.48,light(t)*.48,light(t)*1.18,light(s)*1.18])
      concrete.quad([s,roof(s)-.29,l],[t,roof(t)-.29,r],[t,roof(t),r],[s,roof(s),l],0xd3cfc6,
        [light(s)*1.18,light(t)*1.18,light(t)*.42,light(s)*.42])
      for(const h of [.28,1.42]){
        b.quad([s,base+h,l+k*.006],[t,next+h,r+k*.006],[t,next+h+.012,r+k*.006],[s,base+h+.012,l+k*.006],0x888684)
      }
    }
  }
  for(const s of [doorS-half,doorS+half])
    b.quad([s,roof(s),front],[s,roof(s),doorL+.15],[s,soffit,doorL+.15],[s,soffit,front],0xd0cecb,[.69,.75,.32,.26])
  for(let s=1.5;s<56.4;s+=2.5){
    const y=roof(s)
    for(const l of [-3.23,.42,2.3]){
      if(l>front&&Math.abs(s-doorS)<half+.1)continue
      b.box(s,y-.079,l,.18,.082,.97,0x596062)
      b.quad([s-.069,y-.081,l-.425],[s+.069,y-.081,l-.425],
        [s+.069,y-.081,l+.425],[s-.069,y-.081,l+.425],0xfffaeb,[1.55,1.55,1.55,1.55])
      for(const k of [-.032,.032])b.box(s+k,y-.089,l,.031,.007,.814,0xfffcf4)
      for(const k of [-.408,.408])b.box(s,y-.091,l+k,.16,.011,.036,0x869196)
    }
    const [left,right]=corridorLimits(s)
    for(const l of [left+.035,right-.035]){
      if(l>0&&Math.abs(s-doorS)<3.15)continue
      b.box(s,sectionFloor(l),l,.025,y-sectionFloor(l),.023,0x53504e)
      for(const h of [.46,1.22,2.01])b.box(s,sectionFloor(l)+h,l,.062,.047,.039,0x8c8987)
    }
  }
  for(const s of [doorS-half,doorS+half]){
    b.box(s,soffit-.082,(front+doorL)/2,.135,.086,doorL-front,0x8c8987)
    b.box(s,roof(s)-.027,(front+corridorLimits(s)[0])/2,.084,.031,front-corridorLimits(s)[0],0x57595b)
  }
  for(const s of [-1.76,-.85,0,.85,1.76])b.box(doorS+s,soffit-.046,doorL-.84,.032,.054,1.69,0xbebdbc)
  const binS=doorS-3.54,binL=doorL-.219
  const rim=(j:number,y:number,r:number):Point=>[binS+r*Math.cos(j*Math.PI/8),sectionFloor(binL)+y,binL+r*Math.sin(j*Math.PI/8)]
  for(let j=0;j<16;j++){
    const a=.79+.35*Math.cos(j*Math.PI/8),c=.79+.35*Math.cos((j+1)*Math.PI/8)
    b.quad(rim(j,.38,.18),rim(j+1,.38,.18),rim(j+1,1.07,.21),rim(j,1.07,.21),0x198369,[a*.62,c*.62,c,a])
    b.quad(rim(j,1.07,.21),rim(j+1,1.07,.21),rim(j+1,1.14,.176),rim(j,1.14,.176),0x30785c)
    b.quad(rim(j,1.14,.176),rim(j+1,1.14,.176),rim(j+1,1.14,0),rim(j,1.14,0),0x1e302e)
  }
  b.box(binS,sectionFloor(binL)+.32,binL+.144,.135,.78,.157,0x303d3d)
  for(const h of [.4,1.056])b.box(binS,sectionFloor(binL)+h,binL+.132,.402,.036,.171,0x254837)
  const signs=concourseSigns(b,'Kulosaari','Brändö')
  const trim=0x9ca1a1,steel=0x3b4145
  for(const [s,k] of [[.65,1],[56.7,-1]]){
    const y=roof(s),[a,d]=corridorLimits(s),mid=(a+d)*.5
    b.box(s,y,mid,.71,.64,d-a+1.07,0x656c6e)
    b.box(s,y+.55,mid,.83,.116,d-a+1.24,trim)
    for(let i=0;i<10;i++){
      const span=(d-a+1.07)/10
      b.box(s-k*.36,y+.021,a-.535+span*(i+.5),.041,.522,span-.012,0x3e525b)
    }
    b.box(s-k*.363,y+.11,mid,.019,.027,d-a+.97,steel)
    for(const l of [a-.255,d+.255]){
      b.box(s,sectionFloor(l)-.29,l,.71,y-sectionFloor(l)+.29,.53,0x9a9893)
      b.box(s-k*.36,sectionFloor(l)-.15,l,.021,.41,.534,0x656462)
      for(let j=0;j<4;j++)b.box(s-k*.363,sectionFloor(l)+.57+j*.44,l,.016,.009,.52,0x656462)
    }
    const signL=.75
    b.box(s-k*.417,y+.018,signL,.138,.465,3.54,steel)
    signs.face(xy(s-k*.493,signL),[u*k,v*k],y+.038,3.482,.418,{letter:'A',fascia:true,lift:true})
    const m=xy(s-k*.39,d-.065)
    b.box(s-k*.39,y+.536,d-.065,.062,.27,.059,trim)
    b.box(s-k*.39,y+.792,d-.065,.632,.64,.632,0xcd2c20)
    for(const [dx,dz] of [[u,v],[v,-u],[-u,-v],[-v,u]])
      signs.face([m[0]-.321*dx,m[1]-.321*dz],[dx,dz],y+.802,.62,.62,'metro')
  }
  for(let s=1.6;s<56.6;s+=2.2){
    const l=split-cycle/2,y=sectionFloor(l)+.003
    b.box(s,y,l,.86,.003,.075,0xb5b3ab)
  }
  for(let i=0;i<25;i++){
    const s=2.28+i*1.47,l=corridorLimits(s)[1]-.69,y=sectionFloor(l)
    for(const k of [-.35,.35]){
      b.box(s+k,sectionFloor(l+k)-.02,l+k,.048,.8,.048,trim)
      b.box(s+k,sectionFloor(l+k),l+k,.118,.026,.118,steel)
    }
    for(const h of [.31,.76]){
      const p=(a:number,q:number,v:number):Point=>[s+a+q,y+h+v,l+a-q]
      for(const d of [-.016,.016])
        b.quad(p(-.35,d,0),p(.35,d,0),p(.35,d,.043),p(-.35,d,.043),trim,[.45,.49,.95,.93])
      for(const k of [0,.043])
        b.quad(p(-.35,-.016,k),p(.35,-.016,k),p(.35,.016,k),p(-.35,.016,k),trim)
    }
  }
  const pump=39.48,post=2.7
  b.box(pump,sectionFloor(post),post,.159,.94,.158,0x296f97)
  b.box(pump,fitted.floor+.925,post,.28,.082,.231,steel)
  b.box(pump,fitted.floor+.96,post,.062,.221,.062,trim)
  b.box(pump,fitted.floor+1.16,post,.457,.053,.056,steel)
  for(const l of [2.03,2.67]){
    b.box(40.61,sectionFloor(l),l,.557,.91,.553,0x4a5354)
    b.box(40.61,sectionFloor(l)+.91,l,.472,.135,.469,0x202728)
    b.box(40.61,sectionFloor(l)+1.045,l,.589,.053,.573,trim)
  }
  const map=typeof document==='undefined'?undefined:batchArtwork(1024,384,c=>information(c,0))
  const board=new Batch(world,map)
  b.box(42.17,fitted.floor+.866,2.891,2.161,.84,.114,steel)
  board.quad([43.21,fitted.floor+.905,2.825],[41.13,fitted.floor+.905,2.825],
    [41.13,fitted.floor+1.67,2.825],[43.21,fitted.floor+1.67,2.825],0xffffff)
  for(const s of [41.38,42.95])b.box(s,sectionFloor(2.897),2.897,.048,.89,.06,trim)
  const freeBoard=board.finish(group)
  const freeSigns=signs.finish(group)
  const release=[b,stone,concrete,asphalt].map(batch=>batch.finish(group))
  const mesh=eastMeshProbe(group)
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
    dispose(){group.removeFromParent();release.forEach(f=>f());freeSigns();freeBoard();map?.dispose();tile?.dispose();mortar?.dispose();group.clear()},
  }
}
