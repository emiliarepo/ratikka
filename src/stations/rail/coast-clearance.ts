import {contains} from '../../core/triangles.js'
import {numbers} from '../../core/rc.js'
import type {Point} from '../../render/mesh.js'
import type {CoastStation,Spot} from './coast-plan.js'
import {storey} from '../../town/buildings/walls.js'

type Flat=readonly [x:number,z:number]
/** A house as a city tile has it: rings on the ground, and its heights. */
export interface House {id?:unknown,rings?:unknown,base?:unknown,top?:unknown}
/** Where people walk, with the height of the floor. */
interface Area {outline:readonly Flat[],low:number,high:number,floor(x:number,z:number):number}

const TILE=192
/** Walls are cut in pieces of this length. */
const PIECE=.25
/** People need this much room, and a kerb or a doorstep is lower than this. */
const HEAD=2.2,KERB=.4
/** A house that only touches an edge stays, and so does a large one beside or over a way in. */
const TOUCH=3,SHARE=1/3
/** Bushes this near a floor would grow through it. */
const ROOTS=2.5

const heights=(points:readonly Point[])=>({low:Math.min(...points.map(p=>p[1])),high:Math.max(...points.map(p=>p[1]))})
const flat=(points:readonly Point[]):Flat[]=>points.map(([x,,z])=>[x,z])
/** The height at the nearest of these points. */
const nearest=(points:readonly Point[])=>(x:number,z:number)=>
  points.reduce((best,p)=>Math.hypot(p[0]-x,p[2]-z)<Math.hypot(best[0]-x,best[2]-z)?p:best)[1]

/** A straight floor between two points. */
export function strip(a:Point,b:Point,width:number):Area{
  const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)||1,u=dx/l*width/2,v=dz/l*width/2
  return {outline:[[a[0]-v,a[2]+u],[b[0]-v,b[2]+u],[b[0]+v,b[2]-u],[a[0]+v,a[2]-u]],...heights([a,b]),
    floor:(x,z)=>a[1]+(b[1]-a[1])*Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(l*l)))}
}

/** The floor of a platform. */
export const deckFloor=(points:readonly Point[]):Area=>({outline:flat(points),...heights(points),floor:nearest(points)})

/** Every floor of a station: platforms, stairs and ramps, walks and rooms. */
export function walked(station:CoastStation,decks:readonly {points:readonly Point[]}[],level:(p:Spot)=>number):Area[]{
  const spot=(p:Spot):Point=>[p[0],level(p),p[1]]
  return [...decks.map(({points})=>deckFloor(points)),
    ...(station.ways??[]).map(w=>strip(spot(w.top),[w.foot[0],w.foot[2],w.foot[1]],w.width)),
    ...(station.walks??[]).flatMap(w=>{
      const a=spot(w.line[0]),b=spot(w.line[w.line.length-1]),run=[0]
      for(let i=1;i<w.line.length;i++)run.push(run[i-1]+Math.hypot(w.line[i][0]-w.line[i-1][0],w.line[i][1]-w.line[i-1][1]))
      const at=w.line.map(([x,z,y],i):Point=>[x,y??a[1]+(b[1]-a[1])*run[i]/run[run.length-1],z])
      return at.slice(1).map((p,i)=>strip(at[i],p,w.width))
    }),
    ...(station.rooms??[]).map(({rim})=>({outline:flat(rim),...heights(rim),floor:nearest(rim)}))]
}

type Box=readonly [x0:number,x1:number,z0:number,z1:number]
function box(outline:readonly (readonly number[])[]):Box{
  const b:[number,number,number,number]=[Infinity,-Infinity,Infinity,-Infinity]
  for(const [x,z] of outline){b[0]=Math.min(b[0],x);b[1]=Math.max(b[1],x);b[2]=Math.min(b[2],z);b[3]=Math.max(b[3],z)}
  return b
}

/** The map draws roofs and shelters of platforms as solid houses, and plants grow where the map has no paving.
 * Whatever stands where people walk gives way, so that no station needs a list of them. */
export function clearance(areas:readonly Area[]){
  const near=new Map<string,{area:Area,box:Box}[]>()
  for(const area of areas){
    const b=box(area.outline)
    // A house belongs to one tile and can reach over its edges.
    for(let i=Math.floor(b[0]/TILE)-1;i<=Math.floor(b[1]/TILE)+1;i++)for(let k=Math.floor(b[2]/TILE)-1;k<=Math.floor(b[3]/TILE)+1;k++){
      const list=near.get(i+'_'+k)
      if(list)list.push({area,box:b});else near.set(i+'_'+k,[{area,box:b}])
    }
  }
  /** The houses that have a good part where the floor passes this test. */
  function pick(tile:string,houses:readonly House[],test:(floor:Pick<Area,'low'|'high'>,base:number,top:number)=>boolean){
    const floors=near.get(tile)
    return floors?houses.flatMap(({id,rings,base,top})=>{
      if(typeof id!=='string'||!Array.isArray(rings)||typeof base!=='number'||typeof top!=='number')return []
      return covered(floors,rings,floor=>test(floor,base,top))?[{id,base,top}]:[]
    }):[]
  }
  function covered(floors:readonly {area:Area,box:Box}[],polygons:readonly (readonly (readonly number[])[])[][],test:(floor:Pick<Area,'low'|'high'>)=>boolean){
    let on=0,all=0
    for(const [outer,...holes] of polygons){
      const [x0,x1,z0,z1]=box(outer)
      const under=floors.filter(({area,box:b})=>b[0]<x1&&b[1]>x0&&b[2]<z1&&b[3]>z0&&test(area))
      if(!under.length)continue
      // A large house needs fewer places to tell its share.
      const step=(x1-x0)*(z1-z0)>900?2:1,size=step*step
      for(let x=x0+step/2;x<x1;x+=step)for(let z=z0+step/2;z<z1;z+=step){
        if(!contains(x,z,outer)||holes.some(r=>contains(x,z,r)))continue
        all+=size
        if(under.some(({area})=>{
          if(!contains(x,z,area.outline))return false
          const y=area.floor(x,z)
          return test({low:y,high:y})
        }))on+=size
      }
    }
    return on>=TOUCH&&on>=SHARE*all
  }
  const clearAt=(x:number,y:number,z:number,reach:number)=>
    !near.get(Math.floor(x/TILE)+'_'+Math.floor(z/TILE))?.some(({area,box:b})=>
      x>b[0]&&x<b[1]&&z>b[2]&&z<b[3]&&contains(x,z,area.outline)&&Math.abs(area.floor(x,z)-y)<reach)
  /** Whether something from this foot to this top stands on a floor. */
  const blocks=(floors:readonly {area:Area,box:Box}[],x:number,z:number,foot:number,top:number)=>floors.some(({area,box:b})=>{
    if(x<b[0]||x>b[1]||z<b[2]||z>b[3]||!contains(x,z,area.outline))return false
    const y=area.floor(x,z)
    return foot<y+HEAD&&top>y+KERB/2
  })
  /** Cut a wall against the floors beneath it. Each point gives x, z, foot and top. */
  function standing(tile:string,points:number[]){
    const floors=near.get(tile)
    if(!floors)return [points]
    const runs:number[][]=[[]]
    let cut=false
    for(let i=0;i+4<points.length;i+=4){
      const a=points.slice(i,i+4),b=points.slice(i+4,i+8),n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/PIECE)
      const at=(t:number)=>a.map((v,k)=>v+(b[k]-v)*t)
      for(let j=0;j<n;j++){
        const run=runs[runs.length-1]
        // One more piece on each side, or its end would show through the wall of a room.
        if([-.5,.5,1.5].some(d=>{const [x,z,foot,top]=at((j+d)/n);return blocks(floors,x,z,foot,top)})){
          cut=true
          if(run.length)runs.push([])
        }else run.push(...run.length?[]:at(j/n),...at((j+1)/n))
      }
    }
    return cut?runs.filter(run=>run.length>=8):[points]
  }
  return {
    /** Exposed sections of the wall under the end of a bridge. */
    abutment([x,h,z]:Point,[u,k,v]:Point,base:number):[Point,Point][]{
      const tile=Math.floor(x/TILE)+'_'+Math.floor(z/TILE)
      return standing(tile,[x,z,base,h,u,v,base,k]).map(run=>{
        const i=run.length-4
        return [[run[0],run[3],run[1]],[run[i],run[i+3],run[i+1]]]
      })
    },
    /** Walls that hold up the ground, without the parts that cross a way in. */
    retaining(tile:string,rows:readonly unknown[]):unknown[]{
      const floors=near.get(tile)
      if(!floors)return [...rows]
      return rows.flatMap(row=>{
        const points:unknown=Array.isArray(row)?row[1]:undefined
        if(!Array.isArray(row)||!numbers(points)||points.length%4)return [row]
        return standing(tile,points).map(run=>run===points?row:[row[0],run,...row.slice(2)])
      })
    },
    /** The ids of the houses of a tile that stand in the way. */
    houses:(tile:string,houses:readonly House[])=>
      pick(tile,houses,({low,high},base,top)=>base<high+HEAD&&top>low+KERB).map(({id})=>id),
    /** The houses of a tile that lie wholly under a floor. Each gets a foot so low that its walls
     * stop people beside it, and nobody on the floor above. */
    below:(tile:string,houses:readonly House[])=>
      pick(tile,houses,({high},_,top)=>top<=high+KERB).map(({id,base,top}):[string,number]=>[id,Math.min(base,top-KERB-storey-.01)]),
    plant:([x,y,z]:readonly [number,number,number,...unknown[]])=>clearAt(x,y,z,ROOTS),
    clearAt}
}
