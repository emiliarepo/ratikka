import {Group} from 'three'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'
import {createCentralQFinish} from './asematunneli-q-finish.js'

// Physical fit, not a survey: EPSG:3879 registration to the 2026 Helsinki
// 5 cm orthophoto and Kantakartta. K2S Sep 2025 plans pp. 96–97 confirm
// the opposed street wells; Sponda's exterior shows both low casings;
// City 2019 p.27 records the ordinary Q gate and fixed stone treads.
// OSM's Q pin lies INSIDE the casing. It is not an outdoor threshold.
// No portal, route or city asset owns this proposed geometry by default.
const low=[-228.55,-.8,-43.70] as const
const sill=[-217.48,3.707,-44.22] as const
const run=Math.hypot(sill[0]-low[0],sill[2]-low[2])
const ex=(sill[0]-low[0])/run,ez=(sill[2]-low[2])/run
const halfInner=1.08,halfWall=1.35,stepFoot=.22,stepHead=run-.24,count=28,wellFoot=.32
const stepLen=(stepHead-stepFoot)/count
const dz=(side:number)=>.028*side
export const centralQFitFloorY=(u:number,v:number)=>{
  const t=Math.min(1,Math.max(0,Math.ceil(Math.max(0,u-stepFoot)/stepLen-1e-8)/count))
  return low[1]+(sill[1]-low[1]+dz(v))*t
}
export const centralQId='n4733960685'
export const centralQFitSill=sill
export const centralQOutward=[ex,ez] as const
export const centralQHalfWidth=halfInner
export const centralQFitRun=run
export const centralQFitFrame=(u:number,y:number,v=0):Point=>[low[0]+u*ex-v*ez,y,low[2]+u*ez+v*ex]
export function centralQFitLocal(x:number,z:number){
  return [(x-low[0])*ex+(z-low[2])*ez,-(x-low[0])*ez+(z-low[2])*ex] as const
}
export const centralQFitRoof=[
  centralQFitFrame(wellFoot,0,-halfWall),centralQFitFrame(run,0,-halfWall),
  centralQFitFrame(run,0,halfWall),centralQFitFrame(wellFoot,0,halfWall),
] as const

// Only the surface patch physically occupied by the casing should be
// opened. The player, tram lane and underpass outside the well are not
// affected. An independently gated integration must own these cuts.
export function centralQFitSurfaceCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x>-216||x+size<-230||z>-42||z+size<-46))return ''
  return `{vec2 q=worldPos.xz-vec2(${low[0]},${low[2]});float ss=dot(q,vec2(${ex},${ez}));
      float dd=dot(q,vec2(${-ez},${ex}));if(ss>${wellFoot}&&ss<${run-.02}&&abs(dd)<${halfInner})discard;}`
}
export function centralQFitStreetHole(x:number,z:number){
  const [u,v]=centralQFitLocal(x,z)
  return u>wellFoot-.08&&u<run-.22&&Math.abs(v)<halfWall+.19
}
export function centralQFitRoofContains(x:number,z:number,margin=0){
  const [u,v]=centralQFitLocal(x,z)
  return u>wellFoot-margin&&u<run+margin&&Math.abs(v)<halfWall+margin
}
export function createCentralQFit(art=true){
  const group=new Group(),b=new Batch(([u,y,v])=>centralQFitFrame(u,y,v))
  group.name='Rautatientori Q · physically fitted stone stair and original Kaivokatu sill'
  const tread=0x9e978d,riser=0x776e65,side=0x6f6860,bronze=0x4b4034,nosing=0xbbafa2
  const uAt=(u:number,v:number)=>[u,centralQFitFloorY(u,v),v] as Point
  const floor=(a:number,c:number,h:(v:number)=>number)=>b.quad([a,h(-halfInner),-halfInner],[c,h(-halfInner),-halfInner],
    [c,h(halfInner),halfInner],[a,h(halfInner),halfInner],tread)
  for(let i=0;i<count;i++){
    const a=stepFoot+i*stepLen,c=a+stepLen
    floor(a,c,v=>centralQFitFloorY(a+.5*stepLen,v))
    for(const [r,l] of [[-halfInner,halfInner]]){
      b.quad(uAt(a,r),uAt(a,l),[a,centralQFitFloorY(a+.5*stepLen,l),l],[a,centralQFitFloorY(a+.5*stepLen,r),r],riser)
      b.quad([a,centralQFitFloorY(a+.5*stepLen,r)+.006,r],[a+.022,centralQFitFloorY(a+.5*stepLen,r)+.006,r],
        [a+.022,centralQFitFloorY(a+.5*stepLen,l)+.006,l],[a,centralQFitFloorY(a+.5*stepLen,l)+.006,l],nosing)
    }
  }
  floor(stepHead,run+.40,v=>centralQFitFloorY(run,v))
  for(const v of [-halfInner,halfInner]){
    // This is a fitted exposed well, not the railway pavilions or an
    // escalator. Preserve the lower glazed gate, lined low parapet,
    // outside opening, and distinctly visible fixed treads.
    const lowWall=(u:number)=>uAt(u,v)[1]-.18
    const top=3.707+.70
    b.quad([wellFoot,lowWall(wellFoot),v],[run,lowWall(run),v],[run,top,v],[wellFoot,top,v],side,[.68,.9,.92,.73])
    for(let i=0;i<9;i++){
      const a=wellFoot+(run-wellFoot)*i/9,c=wellFoot+(run-wellFoot)*(i+1)/9
      const y=(u:number)=>uAt(u,v)[1]+.87
      b.quad([a,y(a),v],[c,y(c),v],[c,y(c)+.038,v],[a,y(a)+.038,v],bronze)
    }
    b.box(0,.28,v,.11,2.15,.085,bronze)
  }
  b.box(0,1.38,0,.088,.095,2*halfInner,bronze)
  const release=b.finish(group),probe=eastMeshProbe(group)
  // The physical probe must use precisely the accepted fit. Glass,
  // sign and lining never create a second walk surface or collider.
  const finish=art?createCentralQFinish({frame:centralQFitFrame,outward:centralQOutward}):undefined
  if(finish)group.add(finish.group)
  const contains=(at:Point)=>{
    const [u,v]=centralQFitLocal(at[0],at[2])
    return u>-.95&&u<run+.30&&Math.abs(v)<halfInner+.015&&Math.abs(at[1]-centralQFitFloorY(u,v))<.21
  }
  const contact:StationContact={
    floor(from,x,z){return probe.contact(from,x,z)},
    obstructed(from,to){return probe.body(from,to,false)}
  }
  return {group,contact,contains,dispose:()=>{finish?.dispose();release();group.removeFromParent();group.clear()}}
}
