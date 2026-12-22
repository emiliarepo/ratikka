import {Group,Mesh,MeshBasicMaterial,PlaneGeometry} from 'three'
import {footprint} from '../../parts/access/footprint.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import {guideBend} from '../../parts/platforms/floor-guide.js'
import type {Point} from '../../parts/platforms/frame.js'
import {paint} from '../../parts/platforms/finishes.js'
import {clearOfIsland,insideFloor,type HallFloor} from '../west/contact.js'
import {finishFinnoonsilta} from './finnoonsilta-view.js'
import {liftDepth,liftFan} from './lift-fan.js'
import {axis,meritiePortals} from './meritie.js'
import type {createFinnooWest,finnooWestPlan} from './west.js'

type Pair=[number,number]
type West=ReturnType<typeof finnooWestPlan>

// OSM 10110998628. The façade follows the mapped footprint 988405304.
const doorAt:Pair=[-13138.7944,1799.2806]
const facade=[.823,.568] as const
// Centre of the lift arc on PES-Architects' plan (ARK 1/2023), fitted to OSM
// 10132487407–10 and the mapped shell. The bank opens towards Finnoonsilta.
const bankAt:Pair=[-13151.3927,1791.5423]
const bankAxis=-1.9798900093071317
export const shaftOpenings=footprint(liftFan(bankAt,bankAxis).cars.map(({offset})=>
  [offset(1.7,-1.1),offset(1.7,1.1),offset(-1.7,1.1),offset(-1.7,-1.1)]),-4,5)

/** Hall frame at C. Its u axis runs along the glass façade and v runs indoors. */
export function siltaFrame({dx,dz}:Pick<West,'dx'|'dz'>){
  const [a,b]=facade
  return axis(doorAt,dx*a-dz*b,dz*a+dx*b)
}

const flat=([x,,z]:Point):Pair=>[x,z]
export function finnoonsiltaPath(west:West){
  const {world}=siltaFrame(west),{C}=west.levels
  return {door:[...west.local(...doorAt)] as Pair,path:[world(0,C,0),world(0,C,-3)]}
}

export function finnoonsiltaPlan(west:West){
  const {local,dx,dz,high:V,wall,end}=west,{C}=west.levels
  const silta=siltaFrame(west),tilt=Math.atan2(facade[1],facade[0])
  const below=liftFan([...local(...bankAt)] as Pair,Math.PI/2)
  const above=liftFan(silta.local(...bankAt),Math.PI/2-tilt)
  const wide=14.1
  // Corridor walls run from the V lobby to the gate, then open round the bank.
  const recess:Pair[]=[[17.8,13.02],[59,92.98]]
  const gallery=below.arc(1.05,-1.294,wide,1.1)
  const passage:HallFloor={y:V,open:[],plan:[[20,wall],[20,12],[62.6,94.5],[65.4,101.4],[60.6,107.2],
    ...gallery,[70.8,99.4],[69.3,94.5],[end,11],[end,wall]]}
  passage.open.push(passage.plan.length-1)
  const lining=gallery.map((_,i)=>4+i)
  const bay:HallFloor={...passage,open:passage.open.map(i=>i+2),
    plan:[...passage.plan.slice(0,2),...recess,...passage.plan.slice(2)]}
  const sweep=above.arc(1.005,-1.341,wide,1.1)
  const street:HallFloor={y:C,open:[0],plan:[[2.4,0],[-2.4,0],[-5.2,0],[-5.2,17.5],[5.2,11.9],
    ...sweep,[26.9,0]]}
  const islands={C:above.island(C,true),V:below.island(V,false)}
  const gate:Pair=[66,94.1],jamb=1.28
  const ring=12.2,near=5.2
  const at=(y:number)=>([x,z]:Pair):Point=>[x,y,z]
  // One continuous line from the common lobby to the outer lift doors.
  const start:Pair=[22.12,11.5]
  const south:Pair[]=[[32.25,-27.95],[26.8,-25.5],[22.12,-16]]
  const neck:Pair[]=[[67.4,101.4],[62.2,108.2]]
  const nodes=[...south,start,gate,...neck,below.polar(1.02,ring)].map(at(V))
  const bend=(i:number,reach:number)=>guideBend(nodes[i-1],nodes[i],nodes[i+1],reach)
  const beyond=[...bend(4,2),...bend(5,2.6),...bend(6,1.6)]
  const trunk=[nodes[0],...bend(1,2),...bend(2,3),...bend(3,2.5),...beyond]
  // Rings run on by half a band, so the last branch meets a full width.
  const outer=below.arc(1.02,below.cars[3].angle-.5/ring,ring)
  const inner=above.arc(above.cars[0].angle+.5/near,above.cars[3].angle-.5/near,near)
  const lobby=above.centre
  const line=[[0,0],[0,5.15],lobby,above.polar(0,near-.4)].map(([x,z]):Point=>[x,C,z])
  const approach:Pair[]=[line[0],...guideBend(line[0],line[1],line[2],1.8),
    ...guideBend(line[1],line[2],line[3],2.4),line[3]].map(flat)
  const rearPath=(i:number)=>{
    const {angle}=below.cars[i]
    return [...beyond.map(flat),...below.arc(1.02,angle,ring)]
  }
  const rails:Pair[][]=[[[6,1.2],[6,4]],[[6,6.3],[6,9.1]]]
  const column:Pair=[11.4,7.4]
  const plazaHalf=6,plazaDepth=6,recessDepth=2,clearHalf=1.7
  function apron(x:number,z:number,y:number){
    if(Math.abs(y-C)>=.24||z>.25||z< -plazaDepth)return false
    return Math.abs(x)<(z< -recessDepth-.25?plazaHalf:clearHalf)
  }
  return {C,V,silta,below,above,passage,bay,recess,lining,street,islands,gate,jamb,trunk,outer,inner,approach,
    rearPath,lobby,rails,column,start,cars:below.cars,frontCars:above.cars,depth:liftDepth,
    apron,plazaHalf,plazaDepth,recessDepth,clearHalf,screenEnd:2.2,reader:3.45,
    facing:[dx,dz] as Pair,...finnoonsiltaPath(west)}
}
export type Finnoonsilta=ReturnType<typeof finnoonsiltaPlan>

// OSM 10132487407–10. Passengers walk through each car, from the concave
// front at C to the outer gallery at V.
export function createFinnoonsilta(group:Group,west:West){
  const plan=finnoonsiltaPlan(west)
  const {C,V,silta,gate,jamb,bay,street,islands,rails,column,apron,clearHalf,screenEnd,reader}=plan
  const lifts=liftFan(bankAt,bankAxis).cars.map(({centre,facing},i)=>{
    const lift=orientedLift({cx:0,cz:0,width:1,depth:liftDepth,door:.69,levels:[C,V],upperSide:1,
      glazed:true,atBottom:true,travel:35,name:'Finnoonsilta C '+(i+1),
      cab:'Finnoonsilta '+(i+1),
      destinations:['C · Finnoonsilta / Finnobron','V · M · Vaihda hissiä / Byt hiss']},centre,facing)
    group.add(lift.group)
    return lift
  })
  const release:(()=>void)[]=[]
  if(typeof document!=='undefined'){
    const map=paint(512,96,c=>{
      c.fillStyle='#252830'
      c.fillRect(0,0,512,96)
      c.fillStyle='#fffef5'
      c.font='bold 48px sans-serif'
      c.textAlign='center'
      c.fillText('40 hlö  /  3 000 kg',256,65)
    })
    const plate=new PlaneGeometry(.96,.18),ink=new MeshBasicMaterial({map})
    for(const lift of lifts)for(const side of [-1,1]){
      const sign=new Mesh(plate,ink)
      sign.position.set(0,(side===1?C:V)+2.66,side*(liftDepth+.07))
      sign.rotation.y=side===1?0:Math.PI
      lift.group.add(sign)
    }
    release.push(()=>{plate.dispose();ink.dispose();map.dispose()})
  }
  function floor(from:Point,X:number,Z:number){
    const [x,z]=west.local(X,Z)
    if(Math.abs(from[1]-V)<.24&&z>=west.wall){
      if(Math.abs(z-gate[1])<.315&&Math.abs(x-gate[0])>jamb-.28)return
      if(insideFloor(bay,x,z)&&clearOfIsland(islands.V,x,z))return V
    }
    if(Math.abs(from[1]-C)>=.24)return
    const [u,v]=silta.local(X,Z),lateral=Math.abs(u)
    if(apron(u,v,from[1]))return C
    if(Math.hypot(u-column[0],v-column[1])<.53)return
    if(v<screenEnd+.29&&lateral>=clearHalf&&lateral<2.64)return
    if(Math.abs(v-reader)<.28&&lateral>1.82&&lateral<3.68)return
    if(rails.some(([[a,b],[,d]])=>Math.abs(u-a)<.3&&v>b-.28&&v<d+.28))return
    if(insideFloor(street,u,v)&&clearOfIsland(islands.C,u,v))return C
  }
  // Walking and the lifts need only the plan. The rooms are drawn near the station.
  function* finishing(host:Group){
    const built:(()=>void)[]=[]
    yield* finishFinnoonsilta(host,west,plan,built)
    return ()=>built.forEach(f=>f())
  }
  return {plan,lifts,floor,finishing,dispose:()=>release.forEach(f=>f())}
}

export function finnooWestPortals(scene:ReturnType<typeof createFinnooWest>,surfaceKey:string):StreetPortal[]{
  const {finnoonsilta:{silta,path,C,apron,clearHalf,recessDepth}}=scene
  const meritie=meritiePortals(scene,surfaceKey)
  const [base]=meritie
  const shared={
    roomName:'Finnoo · Meritie / Finnoonsilta',
    streetSurface(x:number,z:number,y:number){
      if(apron(...silta.local(x,z),y))return {x,y:C,z,blocked:false,kind:'metro-access'}
      return base.streetSurface?.(x,z,y)
    },
    streetMove(from:Point,x:number,z:number){
      const [u,v]=silta.local(x,z)
      if(apron(u,v,from[1]))return C
      // The paving runs out level with the street. Only the portal walls stop a body.
      if(apron(...silta.local(from[0],from[2]),from[1]))return v> -recessDepth-.25?false:undefined
      return base.streetMove?.(from,x,z)
    },
  }
  return [...meritie.map(door=>({...door,...shared})),{
    ...base,...shared,streetName:'Finnoonsilta 36',label:'C',entrance:'n10110998628',streetStart:path[1],
    threshold:{point:path[0],outward:Math.atan2(silta.dz,silta.dx),halfWidth:clearHalf},
  }]
}
