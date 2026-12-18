import {Group} from 'three'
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

export function createEastNorthBalcony(socket:NorthBalconySocket){
  const group=new Group(),g=new Batch(p=>p),{spans,midpoints}=northBalconyToEast(socket)
  group.name='Rautatientori · K1/A same-level north balcony'
  const cells=spans.slice(1).map((b,i)=>[spans[i].north,b.north,b.south,spans[i].south])
  const h=(p:Point,y:number):Point=>[p[0],p[1]+y,p[2]]
  const p=(a:Point,b:Point,t:number,y:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+y,a[2]+(b[2]-a[2])*t]
  for(const [a,b,c,d] of cells){
    g.quad(a,b,c,d,0xbab1a4);g.quad(h(a,2.88),h(b,2.88),h(c,2.88),h(d,2.88),0xb1a58f)
    for(const [j,l,r] of [[0,a,b],[1,d,c]] as const){
      g.quad(h(l,-.085),h(r,-.085),h(r,.17),h(l,.17),0x785e51)
      g.quad(h(l,.17),h(r,.17),h(r,2.57),h(l,2.57),j===0?0x938277:0x8b8a7d,[.62,.71,1,1])
      g.quad(h(l,2.57),h(r,2.57),h(r,2.88),h(l,2.88),0xb7a699)
      const u=Math.ceil(Math.hypot(r[0]-l[0],r[2]-l[2])/1.7)
      // Repeated frame rhythm without declaring exact shop tenants.
      for(let k=0;k<u;k++){
        const t=(k+.35)/u,s=p(l,r,t,.14),x=s[0],z=s[2]+(j===0?.020:-.020)
        g.box(x,s[1],z,.066,2.43,.038,j===0?0x5a5149:0xa49b8b)
      }
    }
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/1.65)
    for(let i=0;i<n;i++){
      const r=(i+.5)/n,l=p(a,b,r,2.80),q=p(d,c,r,2.80)
      const x=(l[0]+q[0])*.5,z=(l[2]+q[2])*.5
      g.box(x,l[1],z,.75,.037,.38,0xffefd1)
    }
  }
  const dispose=g.finish(group),probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      return probe.contact(from,x,z,(from,x,z)=>{
        const y=northBalconySeam(x,z,west,false)??northBalconySeam(x,z,socket,true)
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
  return {group,contact,contains,renderedFloor:probe.renderedFloor,midpoints,
    dispose(){dispose();group.removeFromParent();group.clear()}}
}
