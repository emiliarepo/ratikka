import {ShapeUtils,Vector2,type Group} from 'three'
import {lerp3,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import type {Access} from './access.js'
import type {Canopy} from './canopy.js'
import {coastPlan,type Shaft,type Spot} from './coast-plan.js'
import {cutAround,type Cut} from './ground-cuts.js'
import {platformBoard} from './platform-boards.js'
import {heightOn} from './platform-ground.js'
import {wellPose,type Well} from './stairwell.js'
import type {StationLift} from './station-lifts.js'

export interface Hole {pose:LinePose,r:number,s:number,w:number,l:number}
interface Deck {ids:string[],points:Point[],faces?:number[][],wells?:Well[],roofs?:Canopy[],shafts?:Hole[],coast?:true}

/** People need this much between the stairs and the paving above them, and the paving is .4 m thick. */
const HEADROOM=2.8
/** Lifts and stairs stand up to 18 m past the end of a platform. Farther away there is no platform height. */
const REACH=20

const tops=new WeakMap<Point[],ReturnType<typeof heightOn>>()
/** The height of the paving, where the point is on it. */
function paving({points,faces}:Deck,x:number,z:number){
  let top=tops.get(points)
  if(!top){
    const rim=points.slice(0,-1)
    tops.set(points,top=heightOn(rim,faces??ShapeUtils.triangulateShape(rim.map(([u,,v])=>new Vector2(u,v)),[])))
  }
  return top(x,z)
}

/** The platform at a point, or else the nearest one, with its height there. */
function edge(decks:readonly Deck[],x:number,z:number){
  for(const deck of decks){
    const y=paving(deck,x,z)
    if(y!==undefined)return {deck,y}
  }
  let best:{deck:Deck,y:number}|undefined,near=Infinity
  for(const deck of decks)for(let i=1;i<deck.points.length;i++){
    const a=deck.points[i-1],b=deck.points[i],dx=b[0]-a[0],dz=b[2]-a[2]
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)))
    const d=Math.hypot(a[0]+t*dx-x,a[2]+t*dz-z)
    if(d<near){near=d;best={deck,y:a[1]+t*(b[1]-a[1])}}
  }
  return near<=REACH?best:undefined
}

/** The stations of the coast line that have every platform here. */
function present<T extends Deck>(islands:readonly T[]){
  return coastPlan.flatMap(station=>{
    const decks=station.decks.flatMap(id=>islands.filter(i=>i.ids.includes(id)))
    return decks.length===station.decks.length?[{station,decks}]:[]
  })
}

const level=(decks:readonly Deck[],[x,z,y]:Spot)=>{
  const h=y??edge(decks,x,z)?.y
  if(h===undefined)throw Error(`No platform at ${x}, ${z}`)
  return h
}

function shaftPose({at:[x,z],door:[u,v]}:Shaft):LinePose{
  const d=Math.hypot(u-x,v-z)
  return {x,y:0,z,tx:(u-x)/d,tz:(v-z)/d}
}

/** Add the stairs, lift shafts and roofs that the map lacks to the platforms.
 * Only for a city with coast trains. Without them the platforms are scenery and stay as they are. */
export function coastIslands<T extends Deck>(islands:readonly T[]):T[]{
  const more=new Map<Deck,{wells:Well[],roofs:Canopy[],shafts:Hole[]}>()
  const parts=(deck:Deck)=>{
    let row=more.get(deck)
    if(!row)more.set(deck,row={wells:[],roofs:[],shafts:[]})
    return row
  }
  for(const {station,decks} of present(islands)){
    const beside=(x:number,z:number)=>edge(decks,x,z)?.deck??decks[0]
    for(const {id,top,foot:[x,z,y],width,steps,house} of station.ways??[]){
      const deck=beside(top[0],top[1]),high=level(decks,top)
      if(deck.wells?.some(w=>w.id===id))continue
      const length=Math.hypot(x-top[0],z-top[1])
      parts(deck).wells.push({id,house:house??id,points:[[top[0],high,top[1]],[x,y,z]],width,steps,
        open:Math.min(length,length*HEADROOM/(high-y))})
    }
    for(const shaft of station.shafts??[])if(shaft.upper===undefined)
      parts(beside(...shaft.at)).shafts.push({pose:shaftPose(shaft),r:0,s:0,w:2.2,l:2.6})
    for(const {id,width,from,to} of station.roofs??[])
      parts(beside(from[0],from[1])).roofs.push({id,name:station.name,width,
        axis:[[from[0],level(decks,from),from[1]],[to[0],level(decks,to),to[1]]]})
  }
  const served=new Set<Deck>(present(islands).flatMap(s=>s.decks))
  return islands.map(island=>{
    const row=more.get(island)
    if(!row)return served.has(island)?{...island,coast:true}:island
    return {...island,coast:true,shafts:row.shafts,...row.wells.length&&{wells:[...island.wells??[],...row.wells]},
      ...row.roofs.length&&{roofs:[...island.roofs??[],...row.roofs]}}
  })
}

/** Houses that give way to the parts of these stations. */
export function coastHouses(islands:readonly Deck[]){
  return present(islands.filter(i=>i.coast)).flatMap(({station})=>(station.houses??[]).map(id=>'b'+id))
}

/** A walk with its heights. Points between two known heights share the climb by length. */
function climb(decks:readonly Deck[],line:readonly Spot[]){
  const run=[0]
  for(let i=1;i<line.length;i++)run.push(run[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]))
  const last=line.length-1,from:Point=[0,level(decks,line[0]),0],to:Point=[0,level(decks,line[last]),0]
  return line.map(([x,z,y],i):Point=>[x,y??lerp3(from,to,run[i]/run[last])[1],z])
}

/** The walks and lifts of the coast line stations among these platforms. */
export function coast(islands:readonly Deck[],m:Batch,root:Group){
  const links:Access[]=[],lifts:StationLift[]=[],cuts:Cut[]=[]
  for(const {station,decks} of present(islands.filter(i=>i.coast))){
    for(const {id,line,width,steps=0,dug} of station.walks??[]){
      const points=climb(decks,line)
      if(steps){
        const rise=points[points.length-1][1]-points[0][1]
        let done=0
        for(let i=1;i<points.length;i++){
          const upTo=Math.round(steps*(points[i][1]-points[0][1])/rise)
          links.push({id,points:[points[i-1],points[i]],width,steps:upTo-done,covered:false})
          done=upTo
        }
      }else links.push({id,points,width,steps:0,covered:false})
      if(dug)for(let i=1;i<points.length;i++){
        const {pose,length}=wellPose({points:[points[i-1],points[i]]})
        cuts.push(cutAround(pose,0,length/2,width,length))
      }
    }
    for(const shaft of station.shafts??[]){
      const {id,at,upper,lower,sameSide,to}=shaft,pose=shaftPose(shaft),beside=level(decks,[at[0],at[1],upper??lower])
      const platform=upper===undefined||lower===undefined?level(decks,at):beside
      lifts.push({id,center:[at[0],at[1]],direction:[pose.tx,pose.tz],levels:[upper??platform,lower??platform],
        destinations:[to[0],to[1]],...sameSide&&{sameSide}})
      m.axis(pose,0,(upper??platform)+2.7,0,2.6,.2,3,0x455158)
      if(lower!==undefined)cuts.push(cutAround(pose,0,0,2.2,2.6))
    }
    for(const {top,foot:[x,z,y],to:[name,sv]} of station.ways??[]){
      const {pose}=wellPose({points:[[top[0],level(decks,top),top[1]],[x,y,z]]})
      platformBoard(root,m,pose,0,level(decks,top)+2.75,-.2,'↓',name,sv)
    }
  }
  return {links,lifts,cuts}
}
