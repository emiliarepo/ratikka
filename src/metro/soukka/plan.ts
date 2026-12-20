import {stationFrame,type Station,type Point} from '../stations/frame.js'
import type {HallFloor} from '../west/contact.js'

type Pair=[number,number]
function axis([x,,z]:Point,dx:number,dz:number){
  const world=(u:number,y:number,v:number):Point=>[x+dx*u-dz*v,y,z+dz*u+dx*v]
  const local=(X:number,Z:number):Pair=>[(X-x)*dx+(Z-z)*dz,(Z-z)*dx-(X-x)*dz]
  return {world,local,dx,dz}
}

export function soukkaPlan(station:Station){
  if(station.id!=='2000109')throw Error('Expected Soukka')
  const frame=stationFrame(station)
  function end(x:number,sign:number){
    const origin=frame.world([x,0,0]),p=frame.world([x,0,sign])
    return axis(origin,p[2]-origin[2],origin[0]-p[0])
  }
  const west=end(0,-1),east=end(frame.length,1)
  const M=station.platform[0][1],V=M+5.8,A=M+43,B=A-4.8,C=A
  const run=Math.hypot(27.9,70.7)
  const long=axis([-15403.4,V,3084.3],-27.9/run,-70.7/run)
  function toe(v:number){
    const [x,,z]=long.world(0,V,v)
    return west.local(x,z)
  }
  const flights=[
    {axis:west,start:1,run:11.5,low:M,rise:V-M,centre:-2},
    {axis:long,start:0,run,low:V,rise:C-V,centre:0},
  ]
  const floors:{axis:typeof west;floor:HallFloor;glass?:number[]}[]=[]
  function deck(axis:typeof west,y:number,plan:Pair[],open:number[],glass?:number[]){
    floors.push({axis,floor:{y,plan,open},glass})
  }
  // The short bank and lift lobby share a flush edge with the island.
  deck(west,M,[[0,-4.7],[1,-4.7],[1,.7],[10.3,.7],[10.3,5.1],[0,5.1]],[1,3,5])
  deck(west,V,[[12.5,-4.7],[23,-4.7],[23,4],toe(-2.7),toe(7.1),[12.5,12],[12.5,5.1]],[3,6])
  deck(long,C,[[run,-2.7],[run+12,-2.7],[run+12,15],[run+6,15],[run+6,7.1],[run,7.1]],[5],[1,2])
  // Same-side doors face north at both stops. There is no M car stop at B.
  deck(east,M,[[0,-5],[17,-5],[17,-1.1],[8.2,-1.1],[8.2,3],[0,3]],[2,5])
  deck(east,A,[[-1,-9.6],[2,-9.6],[6.4,-9.6],[10,-9.6],[10,-8.6],[10,-6.2],
    [17,-6.2],[17,-1.1],[8.2,-1.1],[-1,-1.1]],[1,4,7],[9])
  deck(east,B,[[1,-9.6],[2,-9.6],[6.4,-9.6],[9,-9.6],[9,-5],[17,-3.8],[19.4,-3.8],
    [21,-5],[21,-1.1],[1,-1.1]],[1,5],[7])
  const stairs=[
    {axis:axis(east.world(18.2,B,-3.8),east.dz,-east.dx),low:B,rise:1.2,run:2.4,count:7},
    {axis:axis(east.world(17,B+1.2,-7.4),-east.dx,-east.dz),low:B+1.2,rise:3.6,run:7,count:21},
  ]
  deck(east,B+1.2,[[17,-8.6],[19.4,-8.6],[19.4,-6.2],[17,-6.2]],[2,3])
  return {west,east,long,M,V,A,B,C,run,flights,stairs,floors}
}
export type SoukkaPlan=ReturnType<typeof soukkaPlan>
