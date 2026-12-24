import {Group} from 'three'
import {centralBankLocal,centralBankRun,centralBankWorld} from './bank-frame.js'
import {eastDoorway,inHallSouthCorner,southDoorway,southShops} from './west-hall.js'
import {eastCompassHalf,eastCompassStart,eastCompassHead,eastCompassLanding} from './compass-side-bank.js'
import {asematunneliColumn} from './kompass-atrium.js'
import {arcadeWindow,balconyRail,balconyTiles} from './paving.js'
import {add,dist,mix,normal,unit,type Plan} from '../../parts/access/passage.js'
import {footprint} from '../../parts/access/footprint.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

export const northBalconyA={...eastDoorway,y:-.8}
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

export const southBalconyB:NorthBalconySocket={north:[southDoorway.x,-.8,southDoorway.north],south:[southDoorway.x,-.8,southDoorway.south]}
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
  const rail=(left:Point,right:Point)=>balconyRail(g,glass,left,right)
  const start=1.66,corner=eastCompassStart+.10,lip=eastCompassStart+eastCompassHead,end=eastCompassStart+eastCompassLanding
  const wellHalf=13.1
  const rim=(s:number,d:number)=>centralBankWorld([centralBankRun+s,21.2,south?d:-d])
  rail(rim(corner,10.16),rim(corner,eastCompassHalf))
  for(const s of [22.96,30.2])asematunneliColumn(g,rim(s,7.61),2.72,16,2.72,s>lip)
  for(const [a,b,c,d] of cells){
    finish.floor.quad(a,b,c,d,0xe5e2e0,[south?.71:.52,south?.82:.61,south?.54:.84,south?.58:.76])
    g.quad(h(a,2.88),h(b,2.88),h(c,2.88),h(d,2.88),0x433e38)
    const left=south?c:a,right:Point=!south?b:a===origin.north?[southShops[0],-.8,southShops[1]]:d
    shop.wall(left,right,2.68,g)
    const xy=([x,,z]:Point):Plan=>[x,z]
    const startShop=xy(left),endShop=xy(right),width=dist(startShop,endShop)
    const outward=normal(unit(startShop,endShop))
    g.quad(h(left,2.68),h(right,2.68),h(right,2.88),h(left,2.88),0x935447)
    const count=Math.ceil(width/8)
    for(let i=0;i<count;i++){
      const centre=add(mix(startShop,endShop,(i+.5)/count),outward,.035)
      signs.face(centre,[-outward[0],-outward[1]],-.8+2.55,width/count-.03,.19,'name')
    }
    const [l,r]=south?[a,b]:[d,c]
    const s=centralBankLocal(l)[0]-centralBankRun,t=centralBankLocal(r)[0]-centralBankRun
    const outer=(u:number)=>p(l,r,(u-s)/(t-s),0)
    if(s<start){
      // Reach over the lower hall's wall, then look down into the bank's well.
      const ledge=(u:number)=>{
        const d=Math.abs(centralBankLocal(outer(u))[2])
        return d>wellHalf?rim(u,wellHalf):undefined
      }
      const e=Math.min(t,start),b=e<t?outer(e):r,c=ledge(e)??b,d=ledge(s)??l
      finish.floor.quad(l,b,c,d,0xe5e2e0,[.72,.72,.95,.93])
      rail(d,c)
      g.quad(h(d,-.24),h(c,-.24),c,d,0x806454,[.6,.6,.9,.9])
      g.quad(h(l,2.88),h(b,2.88),h(c,2.88),h(d,2.88),0x433e38)
      g.quad(h(d,2.88),h(c,2.88),h(c,3.26),h(d,3.26),0x908679)
      const reach=[l,b,c,d].filter((p,i,all)=>p!==all[(i+1)%4])
      if(reach.length>2)overlooks.push(reach)
    }
    if(t>end){
      const a=outer(Math.max(s,end))
      g.quad(a,r,h(r,2.88),h(a,2.88),0xb3a38f,[.69,.55,1,.85])
    }
    for(const [lo,hi,width] of [[start,corner,10.16],[corner,lip,eastCompassHalf],[lip,end,eastCompassHalf]]){
      const u=Math.max(s,lo),v=Math.min(t,hi)
      if(u>=v)continue
      const a=outer(u),b=outer(v),c=rim(v,width),d=rim(u,width)
      overlooks.push([a,b,c,d])
      finish.floor.quad(a,b,c,d,0xe5e2e0,[.72,.72,.95,.93])
      if(u===start)rail(rim(u,Math.min(wellHalf,Math.abs(centralBankLocal(a)[2]))),d)
      if(v<=lip)rail(d,c)
      g.quad(h(a,2.88),h(b,2.88),h(c,2.88),h(d,2.88),0x5d5956)
      const n=Math.ceil((v-u)/1.1),m=Math.ceil(Math.hypot(a[0]-d[0],a[2]-d[2])/1.12)
      const panel=(i:number,j:number,y:number)=>p(p(a,b,i/n,y),p(d,c,i/n,y),j/m,0)
      for(let i=0;i<n;i++){
        g.quad(panel(i,0,2.68),panel(i+.14,0,2.68),panel(i+.14,m,2.68),panel(i,m,2.68),0xc7bcab)
        for(let j=0;j<m;j++){
          g.quad(panel(i,j,2.69),panel(i+1,j,2.69),panel(i+1,j+.15,2.69),panel(i,j+.15,2.69),0xcfc4b6)
          if(i%3===0)g.quad(panel(i+.32,j+.19,2.71),panel(i+.66,j+.19,2.71),
            panel(i+.66,j+.95,2.71),panel(i+.32,j+.95,2.71),0xfffdf4)
        }
      }
      g.quad(h(d,2.88),h(c,2.88),h(c,3.33),h(d,3.33),0x908679)
      if(u===corner){
        const [e,f]=[rim(u,10.16),rim(u,width)]
        g.quad(h(e,2.88),h(f,2.88),h(f,3.33),h(e,3.33),0x908679)
      }
    }
    const mid=p(a,c,.5,0)
    signs.hanging([mid[0],mid[2]],[1,0],-.8,2.77,
      south?['P Q R','Citycenter','Kaivokatu','↑']:['J K L','Päärautatieasema','Centralstationen','↑'],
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
        if(south&&inHallSouthCorner(x,z)&&Math.abs(from[1]+.8)<.22)return -.8
        const [u,h,d]=centralBankLocal([x,from[1],z])
        // Beside the well the floor goes on into the room.
        if(Math.abs(u-centralBankRun-end)<.3&&Math.abs(h-21.2)<.18&&d*(south?1:-1)>eastCompassHalf&&d*(south?1:-1)<wellHalf+.6)return -.8
        if(u>centralBankRun+lip&&u<centralBankRun+end&&Math.abs(h-21.2)<.18&&
          Math.abs(d-(south?1:-1)*eastCompassHalf)<.21)return -.8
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
