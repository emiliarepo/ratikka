import type {LitRoom,RoomSource} from '../../render/optics/rooms.js'
import {lamps,type TunnelLamp} from './central-tunnel-light.js'
import {garage,garageFront,inCity,nearestWall,posters,rooms,FLOOR,type Room} from './central-tunnel-plan.js'

/** Metres of a tunnel that make one box. A bend fits into short ones, and what a box has too much is earth. */
const PIECE=9
/** The light of a lamp below it, after `lightAt`, which adds up what the walls send back as well. A round one makes a pool, a tube does not. */
const ROUND=1.1,TUBE=1.05
const way=(du:number,dv:number):readonly [number,number]=>{const [x,,z]=inCity(du,dv,0),[a,,b]=inCity(0,0,0);return [x-a,z-b]}
/** A sheet of light that shines down from the ceiling. */
function lampOf({u,v,h,power,warm,long=[1,0,.22,.22]}:TunnelLamp):RoomSource{
  const [du,dv,length,width]=long,[ax,az]=way(du*length/2,dv*length/2),[bx,bz]=way(-dv*width/2,du*width/2)
  const ink=Math.PI**2*power*(length===width?ROUND:TUBE)/(length*width)
  return {at:inCity(u,v,h-.03),a:[ax,0,az],b:[bx,0,bz],ink:[ink*(1+warm*.09),ink,ink*(1-warm*.24)]}
}
/** The lit posters on the walls. */
const papers=():{u:number;v:number;source:RoomSource}[]=>posters.map(([id,u,v])=>{
  const {at,nu,nv}=nearestWall(rooms.find(r=>r.id===id)!,u,v),[x,z]=way(nv*.55,-nu*.55)
  return {u:at[0]+nu*.12,v:at[1]+nv*.12,source:{at:inCity(at[0]+nu*.12,at[1]+nv*.12,FLOOR+1.42),a:[x,0,z],b:[0,.8,0],ink:[2.2,2.2,2.2]}}
})
/** What of an outline lies between two places along the tunnel, as the least and the most across it. */
function across({outline}:Room,from:number,to:number){
  let low=Infinity,high=-Infinity
  for(const [i,[a,b]] of outline.entries()){
    const [p,q]=outline[(i+1)%outline.length],l=Math.min(a,p),r=Math.max(a,p)
    if(r<from||l>to)continue
    for(const u of [Math.max(l,from),Math.min(r,to)]){
      const v=a===p?undefined:b+(q-b)*(u-a)/(p-a)
      for(const one of v===undefined?[b,q]:[v]){low=Math.min(low,one);high=Math.max(high,one)}
    }
  }
  return low<high?[low,high] as const:undefined
}
/** White tiles below a white ceiling throw most of the light back. */
const TILES=.8
interface Way {from:number;to:number;sides:readonly [number,number];low:number;high:number}
/** All covered ways in short pieces, and the bicycle garage behind its glass. */
function* pieces():Generator<Way>{
  for(const room of rooms){
    // What has no roof is no room.
    if(room.ceiling(room.outline[0][0])>9)continue
    const all=room.outline.map(([u])=>u)
    for(const [from,to] of cut(Math.min(...all),Math.max(...all))){
      const sides=across(room,from,to)
      if(sides)yield {from,to,sides,low:Math.min(room.floor(from),room.floor(to)),high:Math.max(room.ceiling(from),room.ceiling(to))}
    }
  }
  for(const [from,to] of cut(garage.from,garage.to))yield {from,to,sides:[Math.min(garageFront(from),garageFront(to)),garage.back],low:FLOOR,high:3.1}
}
function* cut(first:number,last:number){
  const n=Math.max(1,Math.round((last-first)/PIECE))
  for(let i=0;i<n;i++)yield [first+(last-first)*i/n,first+(last-first)*(i+1)/n] as const
}
/** The ways below the tracks as rooms with their lamps. No sheet stands for the sky in a mouth or at the foot of a stair: the rays find their way out by themselves. */
export function tunnelRooms():LitRoom[]{
  const all=[...lamps.filter(({power})=>power>0).map(l=>({u:l.u,v:l.v,source:lampOf(l)})),...papers()],out:LitRoom[]=[],[cos,minus]=way(1,0),taken=new Set<RoomSource>()
  for(const {from,to,sides:[low,high],low:floor,high:ceiling} of pieces()){
    const [x,,z]=inCity((from+to)/2,(low+high)/2,0),within=(u:number,v:number)=>u>=from&&u<=to&&v>=low&&v<=high
    // Two boxes may overlap where a tunnel bends or two meet. Each lamp belongs to one, and the other knows it as a neighbour's.
    const mine=all.filter(({u,v,source})=>!taken.has(source)&&within(u,v)).map(({source})=>source)
    for(const source of mine)taken.add(source)
    out.push({x,z,cos,sin:-minus,u:(to-from)/2,v:(high-low)/2,low:floor,high:ceiling,sources:mine,keeps:TILES})
  }
  return out
}
