import {footprint} from '../../parts/access/footprint.js'
import {Group,Mesh} from 'three'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {universityWaterSection,universityStageWaterY} from './native-water.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {universityB,universityPublicLevels as levels} from './public-fit.js'

type Plan=readonly [number,number]
const dot=(a:Plan,b:Plan)=>a[0]*b[0]+a[1]*b[1]
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(t:number)=>Math.max(0,Math.min(1,t))
const xy=([x,,z]:Point):Plan=>[x,z]

// The Service Map's address marker is approximate. The public door's
// 95846367 alignment continues behind the actual faceted street facade.
const door:Point=[117.730,5.952,-240.816],head:Point=[120.133,5.952,-239.533]
const middle:Point=[115.569,2.796,-231.035],foot:Point=[108.200,levels.hall,-234.996]
const east:Point=[100.974,levels.hall,-222.490],hall=universityB.toe
const wall:[Plan,Plan]=[[88.0626,-209.768],[98.5581,-231.4082]]
const route=[door,head,middle,foot,east,hall] as const
const flightCounts=[0,19,19,0,0] as const
const widths=[1.192,1.285,1.365,1.487,1.57,1.57] as const
const parts=route.slice(0,-1).map((a,i)=>{
  const b=route[i+1],x=b[0]-a[0],z=b[2]-a[2],run=Math.hypot(x,z)
  return {a,b,run,t:[x/run,z/run] as Plan,n:[-z/run,x/run] as Plan}
})
const first=parts[0],last=parts.at(-1)!
const slip=(i:number):Plan=>{
  const p=parts[Math.max(0,i-1)].n,q=parts[Math.min(parts.length-1,i)].n
  const n:Plan=[p[0]+q[0],p[1]+q[1]],s=dot(n,q)
  return [n[0]/s,n[1]/s]
}
const steps=(i:number,s:number)=>{
  const d=parts[i],n=flightCounts[i]
  if(!n)return d.a[1]
  const a=i===1?.48:.57,b=i===1?.58:.59
  return mix(d.a[1],d.b[1],Math.floor(n*clamp((s-a)/(d.run-a-b))+1e-8)/n)
}
function trace(i:number,s:number,w=0,y=steps(i,s)):Point{
  const {a,b,run}=parts[i],v=s/run,L=slip(i),R=slip(i+1)
  if(i===0&&s<0)return [a[0]+first.t[0]*s+first.n[0]*w,y,a[2]+first.t[1]*s+first.n[1]*w]
  return [mix(a[0]+L[0]*w,b[0]+R[0]*w,v),y,mix(a[2]+L[1]*w,b[2]+R[1]*w,v)]
}
const cross=(a:Plan,b:Plan)=>a[0]*b[1]-a[1]*b[0]
const joinAlong=(w:number)=>{
  const a=xy(trace(4,0,w)),b=xy(trace(4,last.run,w))
  const d:Plan=[b[0]-a[0],b[1]-a[1]],delta:Plan=[wall[0][0]-a[0],wall[0][1]-a[1]]
  const edge:Plan=[wall[1][0]-wall[0][0],wall[1][1]-wall[0][1]]
  return last.run*cross(delta,edge)/cross(d,edge)
}
export function universityEastWaterSections(){
  const ring=(i:number,l:number,r:number)=>{
    const rim=(s:number,k:number)=>{
      const w=k*mix(widths[i],widths[i+1],s/parts[i].run)
      return xy(trace(i,i===4&&s===r?joinAlong(w)+.025:s,w))
    }
    const floor=steps(i,l)
    return universityWaterSection([rim(l,-1),rim(r,-1),rim(r,1),rim(l,1)],Array(4).fill(floor),Array(4).fill(floor+2.95),true)
  }
  const run=parts[2].run
  const wet=Math.ceil(flightCounts[2]*(middle[1]-universityStageWaterY)/(middle[1]-foot[1]))
  return [...ring(2,.57+(run-.57-.59)*wet/flightCounts[2],run),...ring(3,0,parts[3].run),...ring(4,0,joinAlong(0))]
}
const eJoin=trace(4,joinAlong(0))
const beyond=trace(4,joinAlong(0)+2.0)
const outer=(s:number,w:number,y:number)=>trace(0,s,w,y)
const sidewalk=outer(-3.92,0,5.916)
const beforeDoor=.93
export const universityEast={
  landmarkId:'n1110723793',addr:'Kaisaniemenkatu 9–11',cityRecord:57961,stepFree:false,
  ways:{head:'95846367',steps:'300629901',east:'300629897',returnB:'300629898',bankBranch:'300629900'},
  points:route,door,sidewalk,half:1.089,head,middle,foot,east,join:eJoin,beyond,
  outerPlane:outer(-1.834,0,5.933),outward:Math.atan2(-first.t[0],first.t[1]),
  supportedBankBranch:false,
  hallOpening:[-widths[4],widths[4]].map(w=>xy(trace(4,joinAlong(w),w))),
} as const
export const universityEastHallWalk=[
  sidewalk,door,head,trace(1,parts[1].run*.48),middle,trace(2,parts[2].run*.51),foot,
  trace(3,parts[3].run*.52),east,trace(4,joinAlong(0)*.70),eJoin,beyond,hall,
] satisfies Point[]

const source={
  owner:'b740978',tile:'0_-2',sourceFaces:250,
  sourceSha256:'03c48f038e1695da7f891f3b5c140f0de9df098a49e06e9943ded0f263bff059',
    upright:{faces:476,sha256:'a02d31e2d8b0ecb46a8c382f0ba51ed2f0d66f210acf78a580e2c49255e12da6'},
} as const
const notch=(s:number,w:number)=>xy(outer(s,w,0))
const slabCut=(i:number,end:number)=>{
  const side=(s:number,k:number)=>xy(trace(i,s,k*(mix(widths[i],widths[i+1],s/parts[i].run)+.012)))
  return {vertices:[side(0,-1),side(end,-1),side(end,1),side(0,1)],y:[5.70,5.72]} as const
}
export const fitUniversityEastThreshold=(tile:Tile)=>cutStreetShell(tile,{
  ...source,prisms:[{vertices:[notch(-2.03,-1.333),notch(-2.03,1.333),notch(2.46,1.333),notch(2.46,-1.333)],
    y:[5.735,8.630]},slabCut(1,parts[1].run),slabCut(2,.92)],
})
function doorLocal([x,,z]:Point){
  const delta:Plan=[x-door[0],z-door[2]]
  return {s:dot(delta,first.t),w:dot(delta,first.n)}
}
export function universityEastPaving([x,y,z]:Point){
  const {s,w}=doorLocal([x,y,z])
  return s> -2.78&&s<.118&&Math.abs(w)<1.135&&Math.abs(y-door[1])<.19
}
export function universityEastSight(at:Point){
  const {s,w}=doorLocal(at)
  return s>-2.65&&s<2.72&&Math.abs(w)<1.55&&Math.abs(at[1]-door[1])<.55
}
// The diagonal wall at a dogleg is NOT the bounding rectangle of the two
// centreline strips. Use the actual mitered corridor rim for the visual
// terrain cut: a coincident point can be metres outside a naïve strip.
const terrainRims=[
  [xy(outer(-1.864,-1.275,0)),xy(outer(-.012,-1.275,0)),xy(outer(-.012,1.275,0)),xy(outer(-1.864,1.275,0))],
  [xy(trace(0,-.038,-1.275)),xy(trace(0,first.run,-1.301)),xy(trace(0,first.run,1.301)),xy(trace(0,-.038,1.275))],
  [xy(trace(1,0,-1.302)),xy(trace(1,6.24,-1.347)),xy(trace(1,6.24,1.347)),xy(trace(1,0,1.302))],
] as const
const opening=footprint(terrainRims,5.7,10.32)
export const universityEastCutsTerrain=opening.contains
export const universityEastTerrainCut=opening.terrain
export function universityEastContains([x,y,z]:Point){
  return parts.some(({a,t,n,run},i)=>{
    const d:Plan=[x-a[0],z-a[2]],s=dot(d,t),w=dot(d,n),end=i===4?joinAlong(w):run
    return s>(i===0?-beforeDoor:-1.3)&&s<end+.74&&Math.abs(w)<Math.max(widths[i],widths[i+1])+.06&&
      Math.abs(y-steps(i,Math.max(0,Math.min(s,run))))<.315
  })
}
const blue=0x34434a,slate=0x747e7c,brown=0x75655f,black=0x353635,stone=0xc2bab0,
  pale=0xd6cfc2,cream=0xfff4dd,pad=0x9b9b92,metal=0x9eaaa8

export function appendUniversityEast(root:Group,quality:'high'|'light'){
  const q=new Batch(p=>p),glass=new Batch(p=>p),group=new Group()
  group.name='Helsingin yliopisto E · Kaisaniemenkatu eastern stair'
  root.add(group)
  const near=(s:number)=>door[1]+Math.min(0,s)*.0088
  // The walker needs support beyond the grille to cross the shell.
  // Tuck its toe below the sloping pavement, which carries the snow.
  const toe=(w:number)=>outer(-2.86,w,sidewalk[1]-.04)
  q.quad(toe(-1.275),outer(.067,-1.275,door[1]),outer(.067,1.275,door[1]),toe(1.275),pad,[.82,.93,.95,.83])
  for(const k of [-1,1]){
    // A real masonry return closes the reveal between the known faceted
    // source shell and the dark Metro frame. No view into the city through
    // the few centimetres reserved for the cut tolerance.
    const returnAt=(s:number,w:number,y:number)=>outer(s,k*w,y)
    q.quad(returnAt(-1.897,1.248,5.737),returnAt(-1.897,1.464,5.737),
      returnAt(-1.897,1.464,8.642),returnAt(-1.897,1.248,8.642),0x71645d,[.8,.83,.97,.95])
    q.quad(returnAt(-1.900,1.257,5.737),returnAt(-1.66,1.257,5.737),
      returnAt(-1.66,1.257,8.636),returnAt(-1.900,1.257,8.636),stone)
    const w=k*1.259,side=(s:number,h:number)=>outer(s,w,door[1]+h)
    q.quad(side(-1.857,-.247),side(.196,-.247),side(.196,2.666),side(-1.857,2.666),stone,[.57,.59,.88,.86])
    for(const s of [-1.862,-.025]){
      const column=(offset:number,d:number,h:number)=>outer(s+offset,k*d,door[1]+h)
      q.quad(column(0,1.08,0),column(0,1.26,0),column(0,1.26,2.66),column(0,1.08,2.66),blue)
      glass.quad(column(.009,1.089,.18),column(.009,1.227,.18),column(.009,1.227,2.37),column(.009,1.089,2.37),0x91a7ad)
    }
  }
  q.quad(outer(-1.862,-1.26,8.617),outer(.198,-1.26,8.617),
    outer(.198,1.26,8.617),outer(-1.862,1.26,8.617),stone)
  q.quad(outer(-.019,-1.116,8.319),outer(-.019,1.116,8.319),
    outer(-.019,1.116,8.618),outer(-.019,-1.116,8.618),blue)
  const sill=(s:number,t:number,d:number,h:number,c:number)=>{
    const at=(u:number,w:number)=>outer(u,w,near(u)+h)
    q.quad(at(s,-d),at(t,-d),at(t,d),at(s,d),c)
  }
  sill(-1.864,-.024,1.11,.005,0x44484a)
  for(let j=0;j<52;j++)sill(-1.81+j*.034,-1.794+j*.034,1.06,.009,j%3?slate:metal)
  sill(-.056,.059,1.104,.012,metal)
  sill(-1.62,-.22,.119,2.614,black)
  sill(-1.59,-.25,.088,2.611,cream)
  sill(-.095,.071,1.124,2.351,metal)
  for(const k of [-1,1]){
    const edge=(s:number,y:number,d=1.084)=>outer(s,k*d,door[1]+y)
    q.quad(edge(-.11,0),edge(.133,0),edge(.133,2.362),edge(-.11,2.362),metal,[.46,.73,1.17,.92])
    q.quad(edge(-.11,0),edge(-.11,0,1.25),edge(-.11,2.362,1.25),edge(-.11,2.362),blue)
    q.quad(edge(-.123,.84,1.11),edge(-.123,.84,1.208),edge(-.123,1.086,1.208),edge(-.123,1.086,1.11),black)
    q.quad(edge(-.126,1.024,1.134),edge(-.126,1.024,1.185),edge(-.126,1.052,1.185),edge(-.126,1.052,1.134),0x65efbd)
  }
  for(let k=0;k<parts.length;k++){
    const {run}=parts[k],n=flightCounts[k],a=k===1?.48:.57,b=k===1?.58:.59,cut=k===4?joinAlong(0):run
    const margins=(s:number)=>mix(widths[k],widths[k+1],s/run)
    // Each floor triangle joins the measured stair line or the real
    // edge of the common hall, without a second coplanar slab.
    const forW=(s:number,w:number,y:number)=>{
      // A 25 mm metal lip straddles the concrete joint. The four-point
      // body support cannot depend on which float32 edge rounded first.
      const lip=k===4&&s>=cut-.001
      return trace(k,lip?joinAlong(w)+.025:s,w,lip&&y===levels.hall?y+.003:y)
    }
    const sections=Math.ceil(cut/(quality==='high'?.56:.88))
    const cuts=n?[0,...Array.from({length:n+1},(_,j)=>a+(run-a-b)*j/n),run]:
      Array.from({length:sections+1},(_,j)=>cut*j/sections)
    for(let j=1;j<cuts.length;j++){
      const s=cuts[j-1],t=cuts[j],l=margins(s),r=margins(t)
      const y=steps(k,s),v=steps(k,t),af=forW(s,-l,y),bf=forW(t,-r,y),cf=forW(t,r,y),df=forW(s,l,y)
      const shade=(s:number)=>.89+.039*Math.cos((s+k*12.41)*.79)
      q.quad(af,bf,cf,df,k===0?0xa5a49a:pad,[shade(s),shade(t),shade(t),shade(s)])
      if(v!==y)q.quad(bf,cf,forW(t,r,v),forW(t,-r,v),slate)
      const lightOn=(s:number)=>n?mix(parts[k].a[1],parts[k].b[1],Math.max(0,Math.min(1,(s-a)/(run-a-b)))):parts[k].a[1]
      const top=(s:number)=>lightOn(s)+(k===4?2.95+.71*clamp((s-cut+3.2)/3.2):k===0?2.665:3.04)
      q.quad(forW(s,-l,top(s)),forW(t,-r,top(t)),forW(t,r,top(t)),forW(s,l,top(s)),pale,[.80,.86,.83,.79])
      for(const sign of [-1,1]){
        const point=(s:number,d:number,p:number)=>forW(s,sign*(margins(s)-d),p)
        const set=(a:number,b:number,c:number,vs=[.77,.78,.92,.91])=>{
          q.quad(point(s,0,lightOn(s)+a),point(t,0,lightOn(t)+a),
            point(t,0,Math.min(top(t),lightOn(t)+b)),point(s,0,Math.min(top(s),lightOn(s)+b)),c,vs)
        }
        set(-.197,.13,black);set(.13,2.03,k<2?stone:0xb4b4a8)
        set(2.03,2.12,k===1?0x7e7c71:0x85877f);set(2.12,3.72,k===0?brown:pale)
        if(n){
          const rail=(i:number,ext:number,y:number)=>point(i,ext,lightOn(i)+y)
          q.quad(rail(s,.071,.91),rail(t,.071,.91),rail(t,.105,.945),rail(s,.105,.945),metal,[.68,.70,1.03,1.08])
          q.quad(rail(s,.105,.945),rail(t,.105,.945),rail(t,.086,.970),rail(s,.086,.970),0xb3bcbb)
          q.quad(rail(s,.069,.942),rail(t,.069,.942),rail(t,.087,.970),rail(s,.087,.970),0x727b7b)
          // Thin enamel joints, not decorative breaks in the collision face.
          if(j%3===2)q.quad(point(s,.003,lightOn(s)+.13),point(s+.011,.003,lightOn(s)+.13),
            point(s+.011,.003,lightOn(s)+2.03),point(s,.003,lightOn(s)+2.03),0x96978f)
        }
      }
      if(j%3===2){
        const at=(s:number,k:number)=>forW(s,k,top(s)-.022)
        const ts=t-(t-s)*.21
        q.quad(at(s,-.142),at(ts,-.142),at(ts,.142),at(s,.142),cream,[1.19,1.24,1.24,1.19])
      }
      if(n&&v!==y)q.quad(forW(t-.061,-r+.014,y+.003),forW(t-.013,-r+.014,y+.003),
        forW(t-.013,r-.014,y+.003),forW(t-.061,r-.014,y+.003),0x575950)
    }
  }
  const lintel=(k:number,h:number)=>trace(1,0,k*widths[1],head[1]+h)
  q.quad(lintel(-1,2.665),lintel(1,2.665),lintel(1,3.04),lintel(-1,3.04),brown)
  const floors=q.finish(group),panes=glass.finish(group),mesh=group.children.at(-1)
  if(mesh instanceof Mesh){mesh.material.transparent=true;mesh.material.opacity=.22;mesh.material.depthWrite=false;mesh.castShadow=false}
  let label=()=>{}
  return {addSigns(){label=signage(group)},dispose(){floors();panes();label();root.remove(group)}}
}

function signage(group:Group){
  if(typeof document==='undefined')return ()=>{}
  const frame=new Batch(p=>p),sign=concourseSigns(frame,'Helsingin yliopisto','Helsingfors universitet')
  sign.face(xy(outer(-1.91,0,door[1])),first.t,8.274,2.1,.344,{letter:'E',fascia:true})
  const p=trace(3,parts[3].run*.5)
  sign.hanging(xy(p),parts[3].t,p[1],2.42,'platform',['E','Kaisaniemenkatu','Kajsaniemigatan','↑'],3.05)
  const done=frame.finish(group),labels=sign.finish(group)
  return ()=>{done();labels()}
}
