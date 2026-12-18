import {Group,type Mesh,type MeshBasicMaterial} from 'three'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

// HSL O, at the west end of the Kaivokatu tram island. Its named OSM
// node is the intermediate landing, not where a surface player should
// be handed off. The approach is OSM 655097868, 1509739334/5, 28684053,
// 193448523/522 and the shared eastward portion of 23653322. As-built
// character is from Ark-byroo 2025 pp. 72–73, 76 and 79.
export const centralOId='n1003278927'
export const centralOIdentity=[-327.733,1.30,-51.475] as const
const oFoot=[-333.068,-.8,-51.257] as const
const oStreet=[-321.604,4.45,-51.704] as const // y from packed pavement probe
const dx=oStreet[0]-oFoot[0],dz=oStreet[2]-oFoot[2]
const run=Math.hypot(dx,dz),tx=dx/run,tz=dz/run
const half=1.14,balconyY=oFoot[1],landingY=centralOIdentity[1]-balconyY,topY=oStreet[1]-balconyY
export const centralOThreshold={point:[...oStreet] as Point,outward:[tx,tz] as const,halfWidth:1}
export const centralOApron=[oStreet[0]+tx*.86,oStreet[1]-.008,oStreet[2]+tz*.86] as const
export const centralOWorld=([s,y,d]:Point):Point=>
  [oFoot[0]+s*tx-d*tz,balconyY+y,oFoot[2]+s*tz+d*tx]
export function centralOLocal([x,y,z]:Point):Point{
  const a=x-oFoot[0],b=z-oFoot[2]
  return [a*tx+b*tz,y-balconyY,-a*tz+b*tx]
}
const [upperFoot]=centralOLocal([-326.916,balconyY,-51.508])
const [lowerHead]=centralOLocal([-328.871,balconyY,-51.454])
type Rect=readonly [number,number,number,number]
// One west balcony spine is shared by O, the Sokos/Forum direction,
// and the short wings toward A and B. No separate ticket hall for O.
export const westBalcony={
  northJoin:[-315.72,balconyY,-73.03] as Point,
  southJoin:[-313.72,balconyY,-49.59] as Point,
  forumJoin:[-336.22,balconyY,-58.1] as Point,
}
const rooms:readonly Rect[]=[
  [-336.28,-332.92,-52.38,-50.09], // lower dry landing
  [-336.28,-333.42,-59.93,-52.38], // turn toward shared west corridor
  [-336.28,-314.11,-60.16,-56.33], // true shared west -> east walkway
  [-317.14,-314.11,-73.12,-48.45], // north-south balcony spine
  [-315.82,-313.35,-50.91,-48.79], // B gallery join
]
const inside=(x:number,z:number,slop=0)=>
  rooms.some(([a,b,c,d])=>x>=a-slop&&x<=b+slop&&z>=c-slop&&z<=d+slop)
export function centralOContains(p:Point){
  const [x,y,z]=p,[s,h,d]=centralOLocal(p)
  return y>=balconyY-.24&&y<=oStreet[1]+.18&&(
    y<=balconyY+.22&&inside(x,z,.1)||
    s>=-1.42&&s<=run+1.15&&Math.abs(d)<=half+.04&&h>=-.23&&h<=topY+.18)
}
export function centralOTerrainCut(x?:number,z?:number,size=0){
  // Cut only the open stair well between its granite shoulders, not the
  // nearby track, boarding edge or the covered lower flight. This is
  // intentionally independent of the later shared balcony footprint.
  const a=upperFoot-.14,b=run-.08
  if(x!==undefined&&z!==undefined&&(x>oStreet[0]+2||x+size< -328.33||z> -49.9||z+size< -53.1))return ''
  const x0=oFoot[0],z0=oFoot[2]
  return `{vec2 cO=worldPos.xz-vec2(${x0},${z0});float o=dot(cO,vec2(${tx},${tz}));float w=dot(cO,vec2(${-tz},${tx}));if(o>${a}&&o<${b}&&abs(w)<${half})discard;}`
}
export function centralOSeaCut(){
  const rects=rooms.map(([a,b,c,d])=>`(vSurface.x >= ${a.toFixed(6)} && vSurface.x <= ${b.toFixed(6)}
    && vSurface.z >= ${c.toFixed(6)} && vSurface.z <= ${d.toFixed(6)})`).join(' || ')
  return `{vec2 p=vSurface.xz-vec2(${oFoot[0].toFixed(6)},${oFoot[2].toFixed(6)});
    float s=dot(p,vec2(${tx.toFixed(7)},${tz.toFixed(7)})),d=dot(p,vec2(${(-tz).toFixed(7)},${tx.toFixed(7)}));
    if((s >= -1.42 && s <= ${run.toFixed(7)} && abs(d) <= ${half}) || ${rects})discard;
  }`
}
export function centralOStreetHole(x:number,z:number,y:number){
  const [s,,d]=centralOLocal([x,y,z])
  return Math.abs(y-oStreet[1])<.9&&s>upperFoot-.20&&s<run-.06&&Math.abs(d)<half+.15
}
export function createCentralTramIslandAccess(openSokos=false){
  const group=new Group(),g=new Batch(centralOWorld),t=new Batch(p=>p)
  group.name='Rautatientori · real O tram-island stairs and shared west balcony'
  const granite=0x9a7466,shadow=0x73584e,nose=0x524c46,bronze=0x706041,stone=0xb3a99d,light=0xffefcf
  const slab=(a:number,b:number,y:number,color=granite)=>
    g.quad([a,y,-half],[b,y,-half],[b,y,half],[a,y,half],color)
  slab(-1.39,.009,0,stone)
  slab(lowerHead-.009,upperFoot+.008,landingY)
  slab(run-.008,run+1.22,topY,stone)
  const flight=(a:number,b:number,u:number,v:number)=>{
    const count=Math.ceil((v-u)/.173),step=(b-a)/count,dh=(v-u)/count
    for(let i=0;i<count;i++){
      const s=a+i*step,end=s+step,h=u+(i+1)*dh
      slab(s,end,h)
      slab(s,s+.027,h+.0007,nose)
      g.quad([s,h-dh,half],[s,h-dh,-half],[s,h,-half],[s,h,half],shadow)
    }
  }
  flight(0,lowerHead,0,landingY)
  flight(upperFoot,run,landingY,topY)
  // Open air over the upper flight. Coping is flat to the street, as in
  // the real tram-stop photo. Only the stair interior and two narrow
  // parapets take platform space.
  const n=Math.ceil((run-upperFoot)/.66)
  for(const d of [-half,half])for(let i=0;i<n;i++){
    const a=upperFoot+(run-upperFoot)*i/n,b=upperFoot+(run-upperFoot)*(i+1)/n
    const u=landingY+(topY-landingY)*i/n,v=landingY+(topY-landingY)*(i+1)/n
    const crown=topY+1.02,dir=Math.sign(d)
    g.quad([a,u-.19,d],[b,v-.19,d],[b,crown-.07,d],[a,crown-.07,d],granite,[.55,.59,.9,.98])
    g.quad([a,u-.19,d+dir*.14],[b,v-.19,d+dir*.14],[b,crown-.07,d+dir*.14],[a,crown-.07,d+dir*.14],
      shadow,[.63,.67,.95,.94])
    g.box((a+b)/2,crown-.08,d+dir*.065,b-a,.08,.19,bronze)
    const inset=d-dir*.075
    g.quad([a,u+1.02,inset],[b,v+1.02,inset],[b,v+1.074,inset],[a,u+1.074,inset],0x777a76)
  }
  // The roof plate over the lower flight meets the open well without
  // capping the street view. Tile seams stop at the two comb edges.
  for(const d of [-half,half])
    g.quad([-.02,-.16,d],[upperFoot,landingY-.13,d],[upperFoot,landingY+2.55,d],
      [-.02,2.55,d],granite,[.6,.6,1,1])
  g.quad([-.02,2.61,-half],[upperFoot,landingY+2.61,-half],
    [upperFoot,landingY+2.61,half],[-.02,2.61,half],0xc3b7a4)
  g.box(upperFoot-.39,landingY+2.56,0,.47,.048,.29,light)
  g.box(.39,2.58,0,.41,.043,.31,light)

  // Build a single floor union with solid perimeter but open documented
  // apertures. The west port is closed explicitly in this fixture until
  // the later Sokos/Forum continuation is connected by the city runtime.
  const xs=[...new Set(rooms.flatMap(r=>[r[0],r[1]]))].sort((a,b)=>a-b)
  const zs=[...new Set(rooms.flatMap(r=>[r[2],r[3]]))].sort((a,b)=>a-b)
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const a=xs[i],b=xs[i+1],c=zs[j],d=zs[j+1],x=(a+b)/2,z=(c+d)/2
    if(!inside(x,z))continue
    for(const [h,color] of [[balconyY,stone],[balconyY+2.74,0xa29685]])
      t.quad([a,h,c],[b,h,c],[b,h,d],[a,h,d],color)
    const panel=(l:number,m:number,n:number,o:number)=>{
      t.quad([l,balconyY-.08,m],[n,balconyY-.08,o],[n,balconyY+.21,o],[l,balconyY+.21,m],shadow)
      t.quad([l,balconyY+.21,m],[n,balconyY+.21,o],[n,balconyY+2.51,o],[l,balconyY+2.51,m],granite,[.82,.81,.93,.97])
      t.quad([l,balconyY+2.51,m],[n,balconyY+2.51,o],[n,balconyY+2.74,o],[l,balconyY+2.74,m],0xc3b7a4)
    }
    if(!inside(a-.01,z)&&!(openSokos&&a===-336.28&&z>=-60.16&&z<=-56.33))panel(a,c,a,d)
    if(!inside(b+.01,z)&&!(b===-332.92&&z>-52.38&&z<-50.09)&&!(b===-313.35&&z>-50.91&&z<-48.79))
      panel(b,d,b,c)
    if(!inside(x,c-.01)&&!(c===-73.12&&x>=-317.14&&x<=-314.11))panel(b,c,a,c)
    if(!inside(x,d+.01))panel(a,d,b,d)
    if(b-a>.6&&d-c>.6){
      const size=Math.min(.91,b-a-.18),v=Math.min(.47,d-c-.18)
      t.box(x,balconyY+2.66,z,size,.05,v,light)
    }
  }

  // At the lower corridor the archived photo shows bronze-framed three
  // glazed leaves. Model a visibly open middle passage and two closed
  // side leaves, not a transfer plane that lets one cross the glazing.
  const leafZ=-53.086,leafX=-334.85
  t.box(leafX,balconyY+2.38,leafZ,2.86,.34,.15,bronze)
  const glazing=new Batch(p=>p)
  for(const k of [-1,1]){
    const x=leafX+k*.642
    t.box(x,balconyY,leafZ,.078,2.39,.111,bronze)
    t.box(leafX+k*1.35,balconyY,leafZ,.074,2.38,.12,bronze)
    t.box(leafX+k*.99,balconyY,leafZ,.66,.15,.11,bronze)
    glazing.quad([leafX+k*.689,balconyY+.153,leafZ],[leafX+k*1.309,balconyY+.153,leafZ],
      [leafX+k*1.309,balconyY+2.38,leafZ],[leafX+k*.689,balconyY+2.38,leafZ],0x8c9797)
  }
  const disposers=[g.finish(group),t.finish(group),glazing.finish(group)]
  const pane=(group.children.at(-1) as Mesh).material as MeshBasicMaterial
  pane.transparent=true;pane.opacity=.35;pane.depthWrite=false
  const probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      const p:Point=[x,from[1],z]
      if(!centralOContains(p))return
      // Preserve body-radius support on the two intentionally open joins.
      return probe.contact(from,x,z,(a,u,v)=>{
        if(openSokos&&u<=-336.28&&u>=-336.50&&v>=-60.16&&v<=-56.33&&Math.abs(a[1]-balconyY)<.18)
          return balconyY
        const [s,,d]=centralOLocal([u,a[1],v])
        return s>=run+1.2&&s<=run+1.43&&Math.abs(d)<=half&&Math.abs(a[1]-oStreet[1])<.17?
          oStreet[1]-.01:undefined
      })
    },
    obstructed(from,to){return probe.body(from,to,false)},
  }
  return {group,contact,renderedFloor:probe.renderedFloor,
    dispose(){disposers.forEach(f=>f());group.removeFromParent();group.clear()}}
}
