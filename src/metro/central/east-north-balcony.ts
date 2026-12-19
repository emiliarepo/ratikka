import {Group} from 'three'
import {centralBankLocal,centralBankRun,centralBankWorld} from './mapped-bank.js'
import {arcadeWindow,balconyTiles} from './paving.js'
import {footprint} from '../access/footprint.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

export const northBalconyA={x:-309.1,north:-75.12,south:-71.7,y:-.8}
type East=true|false
export interface NorthBalconySocket{north:Point;south:Point}
const a=northBalconyA
const west:{north:Point;south:Point}={north:[a.x,a.y,a.north],south:[a.x,a.y,a.south]}
// OSM way 18378910, n11766355977 -> n189440489; public permissive along
// the north balcony from actual A to the original east Asematunneli level.
// The lower Compass stair is separate and is not created by this link.
export function northBalconySeam(x:number,z:number,s:NorthBalconySocket,direction:East){
  const [a,h,b]=s.north,[c,,d]=s.south,u=c-a,v=d-b,len=Math.hypot(u,v)
  const x0=x-a,z0=z-b,across=(x0*u+z0*v)/len,side=(x0*v-z0*u)/len
  if(across>=0&&across<=len&&(direction?side>=-.015&&side<=.241:side>=-.241&&side<=.015))return h
}
export function northBalconyToEast(socket:NorthBalconySocket){
  const mid=(s:NorthBalconySocket,x:number):Point=>[s.north[0]*(1-x)+s.south[0]*x,s.north[1],s.north[2]*(1-x)+s.south[2]*x]
  const mids=[mid(west,.5),[-304.17,a.y,-75.79],[-285.34,a.y,-76.62],mid(socket,.5)] as const
  const spans=[west,{north:[-304.17,a.y,-77.57],south:[-304.17,a.y,-74.01]},
    {north:[-285.34,a.y,-78.47],south:[-285.34,a.y,-74.77]},socket] satisfies NorthBalconySocket[]
  return {spans,midpoints:mids}
}

export const southBalconyB:NorthBalconySocket={north:[-310,-.8,-46.25],south:[-310,-.8,-42.45]}
export function createEastNorthBalcony(socket:NorthBalconySocket,south=false){
  const origin=south?southBalconyB:west
  const group=new Group(),g=new Batch(p=>p)
  const north=northBalconyToEast(socket)
  const spans:NorthBalconySocket[]=south?[origin,{north:[-290,-.8,-47.18],south:[-290,-.8,-43.38]},socket]:north.spans
  const midpoints=south?spans.map(({north,south}):Point=>[(north[0]+south[0])/2,a.y,(north[2]+south[2])/2]):north.midpoints
  group.name=south?'Rautatientori · K1/B south balcony':'Rautatientori · K1/A same-level north balcony'
  const finish=balconyTiles()
  const shop=arcadeWindow(south?'Round Bakery & Cafe':'K-Market'),glass=new Batch(p=>p)
  const signs=concourseSigns(g,'Rautatientori','Järnvägstorget')
  const cells=spans.slice(1).map((b,i)=>[spans[i].north,b.north,b.south,spans[i].south])
  const overlooks:Point[][]=[]
  const h=(p:Point,y:number):Point=>[p[0],p[1]+y,p[2]]
  const p=(a:Point,b:Point,t:number,y:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+y,a[2]+(b[2]-a[2])*t]
  for(const [a,b,c,d] of cells){
    finish.floor.quad(a,b,c,d,0xe5e2e0,[south?.71:.52,south?.82:.61,south?.54:.84,south?.58:.76])
    g.quad(h(a,2.88),h(b,2.88),h(c,2.88),h(d,2.88),0x433e38)
    for(const [j,l,r] of [[0,a,b],[1,d,c]] as const){
      if(j===(south?1:0)){
        shop.wall(south?r:l,south?l:r,2.77,g)
        continue
      }
      const s=centralBankLocal(l)[0]-centralBankRun,t=centralBankLocal(r)[0]-centralBankRun
      const u=Math.max(0,Math.min(1,(3.36-s)/(t-s))),v=Math.max(0,Math.min(1,(12.88-s)/(t-s)))
      const band=(i:number,j:number,a:number,b:number,tint:number,batch=g)=>
        batch.quad(p(l,r,i,a),p(l,r,j,a),p(l,r,j,b),p(l,r,i,b),tint,[.66,.61,.92,.99])
      if(u>0)band(0,u,0,2.88,0xb3a38f)
      if(v<1)band(v,1,0,2.88,0xb3a38f)
      if(v<=u)continue
      const inner=(q:number)=>centralBankWorld([centralBankRun+s+(t-s)*q,21.2,south?10.16:-10.16])
      const a=p(l,r,u,0),b=p(l,r,v,0),c=inner(v),d=inner(u)
      overlooks.push([a,b,c,d])
      finish.floor.quad(a,b,c,d,0xe5e2e0,[.72,.72,.95,.93])
      for(const [left,right] of [[a,d],[d,c],[c,b]]){
        const edge=(u:number,v:number,tint:number,batch=g)=>
          batch.quad(h(left,u),h(right,u),h(right,v),h(left,v),tint,[.66,.61,.92,.99])
        edge(.07,1.04,0xa6c0c6,glass)
        edge(0,.07,0x646264)
        edge(1.01,1.067,0xdedbcf)
        edge(1.067,1.08,0x747470)
        const n=Math.ceil(Math.hypot(left[0]-right[0],left[2]-right[2])/1.18)
        for(let i=0;i<n;i++){
          const [x,y,z]=p(left,right,i/n,0)
          g.box(x,y,z,.052,1.02,.08,0xa7a6a1)
          g.box(x,y+.059,z,.064,.073,.098,0x5d5c5b)
        }
      }
      band(u,v,2.72,2.89,0xbdb9b3)
      g.quad(h(a,2.89),h(b,2.89),h(c,2.89),h(d,2.89),0x6a6561)
      for(let i=0;i<9;i++){
        const panel=(m:number,n:number,y:number)=>p(p(a,b,m/9,y),p(d,c,m/9,y),n,0)
        g.quad(panel(i,0,2.68),panel(i+.14,0,2.68),panel(i+.14,1,2.68),panel(i,1,2.68),0xc7bcab)
        for(let j=0;j<3;j++)
          g.quad(panel(i,j/3,2.69),panel(i+1,j/3,2.69),panel(i+1,j/3+.046,2.69),panel(i,j/3+.046,2.69),0xcfc4b6)
      }
    }
    const mid=p(a,c,.5,0)
    signs.hanging([mid[0],mid[2]],[1,0],-.8,2.77,['J K L','Päärautatieasema','Centralstationen','↑'],
      south?['B','Kaivokatu','Brunnsgatan','↑']:['A','Asema-aukio','Stationsplatsen','↑'],2.88)
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/1.14)
    for(let i=0;i<n;i++){
      const tile=(u:number,v:number,h:number)=>p(p(a,b,(i+u)/n,h),p(d,c,(i+u)/n,h),v,0)
      function panel(u:number,v:number,w:number,r:number,y:number,col:number){
        g.quad(tile(u,w,y),tile(v,w,y),tile(v,r,y),tile(u,r,y),col)
      }
      panel(0,.15,0,1,2.70,0xbab1a4)
      g.quad(tile(.15,0,2.7),tile(.15,1,2.7),tile(.15,1,2.88),tile(.15,0,2.88),0x877b72)
      for(let j=0;j<4;j++)panel(.15,1,j*.25,j*.25+.045,2.7,0xbab1a4)
      if(i%3===0)panel(.35,.8,.05,.99,2.72,0xfffdf3)
    }
  }
  cells.push(...overlooks)
  const dry=footprint(cells.map(cell=>cell.map(([x,,z])=>[x,z])),-.8,2.08)
  const disposeSigns=signs.finish(group),disposeFinish=finish.finish(group)
  const dispose=g.finish(group),releaseWindow=shop.finish(group),releaseGlass=glass.finish(group,.21),probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      return probe.contact(from,x,z,(from,x,z)=>{
        const y=northBalconySeam(x,z,origin,false)??northBalconySeam(x,z,socket,true)
        if(y!==undefined&&Math.abs(from[1]-y)<.22)return y
      })
    },
    obstructed(from,to){return probe.body(from,to,false)},
  }
  function contains([x,y,z]:Point){
    if(Math.abs(y-a.y)>.26)return false
    return cells.some(poly=>{
      let inside=false
      for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const [l,,b]=poly[i],[r,,d]=poly[j]
        if((b>z)!==(d>z)&&x<(r-l)*(z-b)/(d-b)+l)inside=!inside
      }
      return inside
    })
  }
  return {group,contact,contains,water:dry.water,renderedFloor:probe.renderedFloor,midpoints,
    dispose(){releaseWindow();releaseGlass();disposeSigns();disposeFinish();dispose();group.removeFromParent();group.clear()}}
}
