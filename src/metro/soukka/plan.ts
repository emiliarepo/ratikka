import type {SoukkaOpenings} from '../stations/ala.js'
import {stationFrame,type Station,type Point} from '../stations/frame.js'
import type {HallFloor} from '../west/contact.js'

export const soukkaOpenings:SoukkaOpenings={west:[-5.1,4.7],east:[-3,5]}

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
  const M=station.platform[0][1],V=M+5.8,A=31.72,B=28.19,C=25.59
  const run=Math.hypot(27.9,70.7)
  const long=axis([-15403.4,V,3084.3],-27.9/run,-70.7/run)
  // OSM footway 1116459378, plaza 577802575 and path 1109614255.
  // B has no path centreline. Follow the normal of building 41446253.
  function door(label:'A'|'B'|'C',entrance:string,streetName:string,hall:typeof east,
    point:Point,[x,z]:Pair,height:number){
    const dx=x-point[0],dz=z-point[2],length=Math.hypot(dx,dz)
    const approach=axis(point,dx/length,dz/length)
    const halfWidth=1.35
    function at(d:number,v=0,h=0){
      return approach.world(d,point[1]+(height-point[1])*Math.max(0,d)/length+h,v)
    }
    function jamb(side:number){
      const [x,,z]=at(0,side*halfWidth)
      return hall.local(x,z)
    }
    return {label,entrance,streetName,approach,point,length,halfWidth,at,left:jamb(-1),right:jamb(1)}
  }
  const a=door('A','n10151373799','Soukantori',east,[-15301.837,A,3119.51],[-15311.45,3116.442],31.74)
  const b=door('B','n10151373800','Soukantie',east,[-15283.337,B,3130.019],[-15278.557,3131.486],28.15)
  const c=door('C','n10151373770','Yläkartanontie',long,[-15419.609,C,3002.635],[-15414.27,3000.456],25.53)
  const doors=[a,b,c]
  function pavement(x:number,z:number,y:number){
    for(const door of doors){
      const [d,v]=door.approach.local(x,z)
      if(d<-.001||d>door.length+.001||Math.abs(v)>door.halfWidth-.24)continue
      const h=door.at(d)[1]
      if(Math.abs(y-h)<.15)return h
    }
  }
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
  deck(long,C,[[run,-2.7],[run+12,-2.7],[run+12,15],c.left,c.right,[run+3,15],[run+3,7.1],[run,7.1]],[3,7],[1,2,4])
  // Ways 1119207184 through 1119207187 approach the south face on M. Way 1109614272 uses the north face at A.
  deck(east,M,[[0,5],[17,5],[17,1.1],[8.2,1.1],[8.2,-3],[0,-3]],[2,5])
  deck(east,A,[[-1,-9.6],[2,-9.6],[6.4,-9.6],[10,-9.6],[10,-8.6],[10,-6.2],
    [17,-6.2],[17,-1.1],[8.2,-1.1],[-1,-1.1],a.left,a.right],[1,4,7,10],[9,11])
  deck(east,B,[[1,-9.6],[2,-9.6],[6.4,-9.6],[9,-9.6],[9,-5],[17,-3.8],[19.4,-3.8],
    b.left,b.right,[20,-1.1],[1,-1.1]],[1,5,7],[6,8])
  const stairs=[
    {axis:axis(east.world(18.2,B,-3.8),east.dz,-east.dx),low:B,rise:.9,run:2.4,count:5},
    {axis:axis(east.world(17,B+.9,-7.4),-east.dx,-east.dz),low:B+.9,rise:A-B-.9,run:7,count:15},
  ]
  deck(east,B+.9,[[17,-8.6],[19.4,-8.6],[19.4,-6.2],[17,-6.2]],[2,3])
  return {west,east,long,M,V,A,B,C,run,flights,stairs,floors,doors,pavement}
}
export type SoukkaPlan=ReturnType<typeof soukkaPlan>
