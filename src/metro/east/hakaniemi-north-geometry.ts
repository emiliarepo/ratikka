import {Group,ShapeUtils,Vector2} from 'three'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {joinStationContact} from '../access/street-portal.js'
import {createHakaniemiDeepBank,hakaniemiDeepCars,hakaniemiDeepSlots} from './hakaniemi-deep-lifts.js'
import {Batch,type Point} from '../stations/frame.js'
import {createHakaniemiBStreetLift,hakaBHead,hakaBLevels,hakaBSlot} from './hakaniemi-b-street-lift.js'
import {hallFrontage,northFinish,northPanels} from './hakaniemi-north-finish.js'
import {
  hakaniemiNorthAnchors as anchors,hakaniemiNorthBank as flights,
  hakaniemiNorthCrossHall as crossHall,hakaniemiNorthFlightFit as profile,
  hakaniemiNorthHall as hall,hakaniemiNorthHallLevel as hallY,
  hakaniemiNorthLowerFit as lowerY,hakaniemiNorthPlatform as platformY,
} from './hakaniemi-north-fit.js'

type XY=readonly [number,number]
type Surface=Readonly<{
  name:string
  plan:readonly XY[]
  level:(x:number,z:number)=>number
  ceiling:number
  mode:'vestibule'|'hall'|'flight'|'apron'|'comb'
}>
const xy=([x,,z]:Point):XY=>[x,z]
const constant=(y:number)=>(_x:number,_z:number)=>y
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const interpolate=(a:XY,b:XY,t:number):XY=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]
const lift=([x,z]:XY,y:number):Point=>[x,y,z]
const edge=([x,y,z]:Point,from:Point,to:Point,w:number):Point=>{
  const a=to[0]-from[0],b=to[2]-from[2],n=Math.hypot(a,b)
  return [x-b*w/n,y,z+a*w/n]
}
const inside=(p:XY,ring:readonly XY[])=>{
  const [x,z]=p
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i]
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside
  }
  return inside
}
const side=(plan:readonly XY[])=>Math.sign(plan.reduce((area,p,i)=>{
  const q=plan[(i+1)%plan.length]
  return area+p[0]*q[1]-p[1]*q[0]
},0))

function room(name:string,mode:Surface['mode'],plan:readonly XY[],y:number,ceiling:number):Surface{
  return {name,mode,plan,ceiling,level:constant(y)}
}

function vestibule(label:'A'|'B'){
  const anchor=anchors[label],street=anchor.street,first=anchor.firstComb
  const half=label==='A'?1.75:1.1
  const h:Aperture=label==='A'?{point:[195.82,5.66,-1273.48],outward:Math.atan2(-.618,-.786),halfWidth:1.10}:
    {point:[217.13,5.92,-1272.98],outward:Math.atan2(.787,-.616),halfWidth:1.19}
  const width=h.halfWidth+.044,out=outward(h,.064),s=Math.sin(h.outward),c=Math.cos(h.outward)
  const corners:hullPair=[[out[0]-width*c,out[2]-width*s],[out[0]+width*c,out[2]+width*s]]
  const alignment=(p:XY)=>((p[0]-street[0])*(first[0]-street[0])+(p[1]-street[2])*(first[2]-street[2]))/
    ((first[0]-street[0])**2+(first[2]-street[2])**2)
  const apronPlan=(n:number,w:number)=>{
    const p=outward(h,n)
    return [p[0]+w*c,p[2]+w*s] as const
  }
  const apron=room('threshold-floor-'+label,'comb',[
    apronPlan(-.18,-width),apronPlan(1.04,-width),apronPlan(1.04,width),apronPlan(-.18,width),
  ],h.point[1]-.027,3.42)
  return {...h,apron,surface:{name:'vestibule-'+label,mode:'vestibule',ceiling:3.42,
    plan:[corners[0],corners[1],xy(edge(first,street,first,-half)),xy(edge(first,street,first,half))],
    level:(x:number,z:number)=>mix(h.point[1],first[1],Math.max(0,Math.min(1,alignment([x,z]))))} satisfies Surface}
}
type hullPair=[XY,XY]
interface Aperture {point:Point;outward:number;halfWidth:number}
function outward(d:Aperture,metres:number):Point{
  return [d.point[0]+Math.sin(d.outward)*metres,d.point[1],d.point[2]-Math.cos(d.outward)*metres]
}
const doors={A:vestibule('A'),B:vestibule('B')}
const boxes=flights.map((f,i)=>{
  const fit=profile(f)
  const [x,,z]=f.from,[u,,w]=f.to,dx=(u-x)/fit.run,dz=(w-z)/fit.run
  const lateral=f.halfWidth
  const p=(s:number,d:number)=>xy(fit.frame(s,d))
  const floor=(xw:number,zw:number)=>fit.level((xw-x)*dx+(zw-z)*dz)
  return {fit,surface:{
    name:'flight-'+i,mode:'flight',ceiling:i===2?4.45:3.25,
    plan:[p(0,-lateral),p(fit.run,-lateral),p(fit.run,lateral),p(0,lateral)],level:floor,
  } satisfies Surface}
})
const lowerApron=room('platform-apron','apron',[[223.90,-1218.0],[228.34,-1218.0],[228.34,-1214.26],[223.90,-1214.26]],platformY,3.25)
const rooms=[
  doors.A.apron,doors.B.apron,doors.A.surface,doors.B.surface,room('north-hall','hall',hall,hallY,3.73),
  room('cross-hall','hall',crossHall,lowerY,3.45),lowerApron,
]
const comb=(i:number,top:boolean)=>{
  const f=flights[i],fit=boxes[i].fit,s=top?0:fit.run,d=f.halfWidth-.055
  const patch=[fit.frame(s-.31,-d),fit.frame(s+.31,-d),fit.frame(s+.31,d),fit.frame(s-.31,d)].map(xy)
  return room('comb-'+i+'-'+top,'comb',patch,fit.level(s)+.002,3.25)
}
rooms.push(...flights.flatMap((_,i)=>[comb(i,true),comb(i,false)]))
const surfaces=[...rooms,...boxes.map(b=>b.surface)]
const copper=0x624738,steel=0x748181,terrazzo=0xc9c3b7


// The shaft straddles the concourse's inset wall. Subtract its
// exact rectangle from each sourced polygon face; Earcut holes that
// touch or overflow an outer contour can silently fill that opening.
function quads(poly:readonly XY[],base:(x:number,z:number)=>number,batch:Batch,col:number,holes:readonly (readonly XY[])[]=[]){
  function clip(shape:readonly XY[],axis:0|1,at:number,sign:number){
    const keep:XY[]=[],discard:XY[]=[]
    for(const [i,a] of shape.entries()){
      const b=shape[(i+1)%shape.length],u=(a[axis]-at)*sign,v=(b[axis]-at)*sign
      if(u>=0)keep.push(a)
      if(u<=0)discard.push(a)
      if(u*v<0){
        const p=interpolate(a,b,u/(u-v))
        keep.push(p);discard.push(p)
      }
    }
    return {keep,discard}
  }
  const plan=poly.map(([x,z])=>new Vector2(x,z))
  for(const tri of ShapeUtils.triangulateShape(plan,[])){
    let out=[tri.map(i=>poly[i])]
    for(const hole of holes)out=out.flatMap(part=>{
      let core=part
      const remaining:XY[][]=[]
      for(const [axis,at,sign] of [[0,hole[0][0],1],[0,hole[1][0],-1],[1,hole[0][1],1],[1,hole[2][1],-1]] as const){
        if(core.length<3)break
        const {keep,discard}=clip(core,axis,at,sign)
        if(discard.length>=3)remaining.push(discard)
        core=keep
      }
      return remaining
    })
    for(const part of out){
      const point=(i:number)=>lift(part[i],base(part[i][0],part[i][1]))
      for(let i=1;i+1<part.length;i++)batch.quad(point(0),point(i),point(i+1),point(i+1),col)
    }
  }
}

// This is a local geometry candidate, not a new planner capability. Its
// authoring probes evaluate those exact visible meshes for floor and
// collision. Lifts, the escalator belts and shell switches are separate work.
export function createHakaniemiNorthGeometry(quality:'high'|'light',withStreetLift=false,withDeepLift=false){
  const bLift=withStreetLift?createHakaniemiBStreetLift():undefined
  const deep=withStreetLift&&withDeepLift?createHakaniemiDeepBank():undefined
  const approach=bLift?room('B lift lobby','hall',hakaBHead,hakaBLevels[0],3.02):undefined
  const allRooms=approach?[...rooms,approach]:rooms
  const allSurfaces=approach?[...surfaces,approach]:surfaces
  const nearest=(p:Point)=>allSurfaces.filter(s=>inside(xy(p),s.plan)&&Math.abs(s.level(p[0],p[2])-p[1])<.32)
  const shaftSlots=[...bLift?[hakaBSlot]:[],...deep?hakaniemiDeepSlots:[]]
  const slot=(p:Point,x:number,z:number)=>!!bLift&&inside([x,z],hakaBSlot)||
    !!deep&&Math.abs(p[1]-hallY)<.297&&hakaniemiDeepSlots.some(s=>inside([x,z],s))
  const group=new Group(),q=new Batch(p=>p),finish=northFinish()
  group.name='Hakaniemi north • physical geometry study'
  for(const s of allRooms){
    const isUpper=s.name==='north-hall'
    quads(s.plan,s.level,isUpper||s===approach?finish.slab:q,isUpper||s===approach?0xffffff:s.mode==='hall'?terrazzo:0xa8a6a0,
      isUpper?shaftSlots:[])
    if(s.mode==='comb')continue
    quads(s.plan,(x,z)=>s.level(x,z)+s.ceiling,s===approach?finish.roof:q,s===approach?0xfff9e9:isUpper?0x615d5b:0x908e84,
      bLift&&isUpper?[hakaBSlot]:[])
    if(isUpper){
      const panel:readonly XY[]=[[194.4,-1285.04],[216.5,-1285.04],[216.5,-1288.72],[194.4,-1288.72]]
      quads(panel,(x,z)=>s.level(x,z)+s.ceiling-.025,finish.roof,0xfbf8f2)
      for(const [x,z] of [[199.4,-1288.29],[211.8,-1288.11]]){
        const n=quality==='high'?24:12
        for(let i=0;i<n;i++){
          const a=i/n*2*Math.PI,b=(i+1)/n*2*Math.PI
          const place=(angle:number,h:number,r=.234):Point=>[x+r*Math.cos(angle),hallY+h,z+r*Math.sin(angle)]
          const tone=(angle:number)=>.87+.17*Math.cos(angle-.55)+.11*Math.cos((angle-.28)*2)**6
          q.quad(place(a,.086),place(b,.086),place(b,s.ceiling-.027),place(a,s.ceiling-.027),0xa7a9a9,
            [tone(a),tone(b),tone(b)*1.03,tone(a)*1.03])
          q.quad(place(a,0,.242),place(b,0,.242),place(b,.087,.242),place(a,.087,.242),0x555b5b)
        }
      }
    }
  }
  for(const [i,{fit,surface}] of boxes.entries()){
    const flight=flights[i]
    const d=flight.halfWidth,q0=flight.flatAtEachEnd
    const pts=[0,q0,fit.run-q0,fit.run]
    for(let j=1;j<pts.length;j++){
      const a=pts[j-1],b=pts[j],n=Math.ceil((b-a)/(j===2?.29:1.36))
      for(let k=0;k<n;k++){
        const u=mix(a,b,k/n),v=mix(a,b,(k+1)/n)
        const maxY=fit.level(u)
        const floor=(s:number,w:number)=>lift(xy(fit.frame(s,w)),maxY)
        q.quad(floor(u,-d),floor(v,-d),floor(v,d),floor(u,d),i===2?0x85868a:0xa6a49a)
        const foot=fit.level(v)
        if(maxY>foot+.004)q.quad(floor(v,-d),floor(v,d),lift(xy(fit.frame(v,d)),foot),lift(xy(fit.frame(v,-d)),foot),0x565657)
        const roof=(s:number,w:number)=>lift(xy(fit.frame(s,w)),fit.level(s)+surface.ceiling)
        q.quad(roof(u,-d),roof(v,-d),roof(v,d),roof(u,d),i===2?0x3c3737:0x79786e)
        if(i===2){
          const span=2*d/3
          for(const centre of [-span,0,span]){
            const w=.11,rising=(s:number,w:number)=>lift(xy(fit.frame(s,w)),fit.level(s)+surface.ceiling-.055)
            q.quad(rising(u,centre-w),rising(v,centre-w),rising(v,centre+w),rising(u,centre+w),0xf9eedf)
          }
          for(const w of [-span/2,span/2]){
            const rail=(s:number,h:number)=>lift(xy(fit.frame(s,w)),fit.level(s)+h)
            // There is a real separator between lanes, not a dashed floor.
            if(j===2)q.quad(rail(u,.12),rail(v,.12),rail(v,.88),rail(u,.88),0x6b8388)
          }
        }
      }
    }
  }
  for(const s of allSurfaces){
    if(s.mode==='comb')continue
    const dir=side(s.plan)
    for(const [i,a] of s.plan.entries()){
      const b=s.plan[(i+1)%s.plan.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
      if(s.mode==='vestibule'&&i===0||s.mode==='apron'&&i===2||s===approach&&i===3||len<.012)continue
      const n=Math.ceil(len/(quality==='high'?.27:.40))
      for(let j=0;j<n;j++){
        const u=interpolate(a,b,j/n),v=interpolate(a,b,(j+1)/n),m=interpolate(u,v,.5)
        const h=s.level(m[0],m[1]),p:Point=[m[0]+.11*dz*dir/len,h,m[1]-.11*dx*dir/len]
        const neighbours=nearest(p).filter(adjoining=>adjoining!==s)
        const t=(p:XY,dy:number)=>lift(p,s.level(p[0],p[1])+dy)
        if(neighbours.length){
          const roof=neighbours.find(n=>n.mode!=='comb')
          if(roof){
            // Join differently sized corridors over the actual clear head.
            // Do not leave a slit into the black space above a shorter bay.
            const lintel=(p:XY)=>Math.max(2.14,roof.level(p[0],p[1])+roof.ceiling-s.level(p[0],p[1])-.015)
            const left=lintel(u),right=lintel(v)
            if(Math.max(left,right)<s.ceiling-.022)
              q.quad(t(u,left),t(v,right),t(v,s.ceiling),t(u,s.ceiling),copper)
          }
          continue
        }
        q.quad(t(u,0),t(v,0),t(v,2.48),t(u,2.48),s.name==='north-hall'?0x677678:s===approach?0x9a9b96:steel,[.52,.58,.98,.94])
        q.quad(t(u,2.48),t(v,2.48),t(v,s.ceiling),t(u,s.ceiling),copper)
        if(s.name==='north-hall'){
          hallFrontage(finish.metal,u,v,[-dz*dir/len,dx*dir/len],h,i,quality==='high')
        }
        if(s.name==='north-hall'&&i<7){
          q.quad(t(u,2.51),t(v,2.51),t(v,2.65),t(u,2.65),0xeee9df)
          q.quad(t(u,2.65),t(v,2.65),t(v,2.81),t(u,2.81),0xce3a23)
        }
      }
    }
  }
  const release=q.finish(group)
  const disposeFinish=finish.finish(group),mesh=eastMeshProbe(group)
  const panels=northPanels(group,[
    {...doors.A,half:1.23,bottom:2.28,height:.45,top:'M  Hakaniemi  Hagnäs',bottomLine:'Toinen linja',letter:'A'},
    {...doors.B,half:1.23,bottom:2.28,height:.45,top:'M  Hakaniemi  Hagnäs',bottomLine:'Porthaninkatu',letter:'B'},
    {point:[205.55,hallY,-1283.49],outward:0,half:1.38,bottom:2.66,height:.49,
      top:'↑  Laiturit',bottomLine:'Plattformar'},
    ...deep?hakaniemiDeepCars.flatMap(c=>[
      {point:[c.x,hallY,c.z-.98] as Point,outward:0,half:.57,bottom:2.32,height:.36,top:'Hissi · Laiturit',bottomLine:'Hiss · Plattformar'},
      {point:[c.x,platformY,c.z+.98] as Point,outward:Math.PI,half:.57,bottom:2.32,height:.36,top:'Hissi · Lippuhalli',bottomLine:'Hiss · Biljetthall'},
    ]):[],
  ])
  const dispose=()=>{release();disposeFinish();panels();bLift?.dispose();deep?.dispose()}
  if(bLift)group.add(bLift.group)
  if(deep)group.add(deep.group)
  const original={
    floor:(from:Point,x:number,z:number)=>bLift?.contact.floor(from,x,z)??(!slot(from,x,z)?mesh.contact(from,x,z):undefined),
    obstructed:(from:Point,to:Point)=>!!bLift?.contact.obstructed(from,to)||mesh.body(from,to),
    ...(bLift?{advanceSupport:bLift.contact.advanceSupport,interaction:bLift.contact.interaction,
      canSave:bLift.contact.canSave,ownsFloor:bLift.contact.ownsFloor}:{}),
  }
  const contact=deep?joinStationContact(deep.contact,original):original
  return {group,contact,doors,contains:(at:Point)=>nearest(at).length>0||!!bLift?.contains(at)||!!deep?.contains(at),dispose,
    update:()=>{bLift?.update();deep?.update()},liftState:bLift?.state,deepStates:deep?.liftStates}
}
