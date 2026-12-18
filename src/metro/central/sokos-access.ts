import {CanvasTexture,Group,Mesh,MeshBasicMaterial,RepeatWrapping,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

// E and S are TWO doors into ONE Sokos lobby. HSL labels them separately.
// OSM 95847017 and 52135393 meet in n189443317; stair 18379391 reaches
// the western underpass 23653322. Street heights are from the city pack.
// The slope west of O and stair height are a fit, not a level survey.
type XZ=readonly [number,number]
interface Portal {id:string;point:Point;outward:XZ;halfWidth:number}
const norm=(dx:number,dz:number):XZ=>{const d=Math.hypot(dx,dz);return [dx/d,dz/d]}
const point=(x:number,y:number,z:number):Point=>[x,y,z]
export const sokosEntrances:Readonly<Record<'E'|'S',Portal>>={
  E:{id:'n1110731829',point:[-406.63,6.444,-28.45],outward:norm(-3.24,2.39),halfWidth:1.04},
  S:{id:'n664317439',point:[-399.96,6.208,-29.90],outward:norm(1.58,2.02),halfWidth:1.04},
}
const upper:[number,number]=[-401.53,-31.93],lower:[number,number]=[-395.49,-36.30]
const riseTo=6.242,lowerY=2.78,run=Math.hypot(upper[0]-lower[0],upper[1]-lower[1])
const [tx,tz]=norm(upper[0]-lower[0],upper[1]-lower[1])
const half=1.58
const stair=(s:number,y:number,d:number):Point=>[lower[0]+s*tx-d*tz,y,lower[1]+s*tz+d*tx]
const local=([x,,z]:Point)=>[(x-lower[0])*tx+(z-lower[1])*tz,-(x-lower[0])*tz+(z-lower[1])*tx]
// Keep the western connector next to, never across, the rising E/S stair.
export function sokosKeepStairWall(p:Point):Point{
  const [u,d]=local(p)
  return d<half+.032&&u>=-.035?stair(u,p[1],half+.032):p
}
const upperFloor=(x:number,z:number)=>riseTo-.03340667*(x-upper[0])+.00908792*(z-upper[1])
const doorPoint=(e:Portal,out:number,d:number):Point=>{
  const [x,,z]=e.point,[u,v]=e.outward
  const p=x+u*out-v*d,q=z+v*out+u*d
  return [p,upperFloor(p,q),q]
}
const e=sokosEntrances.E,s=sokosEntrances.S
const fork:readonly Point[]=[
  stair(run,riseTo,half),
  doorPoint(e,.74,1.30),
  doorPoint(e,.74,-1.30),
  [-403.85,upperFloor(-403.85,-27.07),-27.07],
  doorPoint(s,.74,1.30),
  doorPoint(s,.74,-1.30),
  stair(run,riseTo,-half),
]

// Shared run, nearest face of the room at the O west balcony through the
// two documented bends. Slope is continuous at the flight's lower comb.
export const sokosWestSpine:readonly Point[]=[
  [-336.28,-.8,-58.10],[-377.77,1.48,-56.28],[-388.74,2.20,-46.48],
  [-395.49,lowerY,-36.30],stair(-1e-2,lowerY,0),
]
const route=sokosWestSpine.slice(0,-1)
interface Rib {left:Point;right:Point}
const ribs:Rib[]=route.map(([x,y,z],i)=>{
  if(i===0)return {left:[x,y,-56.33],right:[x,y,-60.16]}
  if(i===route.length-1)return {left:stair(0,lowerY,-half),right:stair(0,lowerY,half)}
  const p=route[i-1],q=route[i+1],[ux,uz]=norm(x-p[0],z-p[2]),[vx,vz]=norm(q[0]-x,q[2]-z)
  const [nx,nz]=norm(-(uz+vz),ux+vx)
  // Miter the two bent corridors while preserving a full 4.1 m clear width.
  const w=2.05/(-nx*uz+nz*ux)
  return {left:[x-nx*w,y,z-nz*w],right:[x+nx*w,y,z+nz*w]}
})
const polyXZ=(p:readonly Point[],x:number,z:number)=>{
  let inside=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,,b]=p[i],[c,,d]=p[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
}
const segments=ribs.slice(1).map((b,i)=>[ribs[i].left,b.left,b.right,ribs[i].right])
const west=ribs.at(-1)!.right,east=ribs.at(-2)!.right
const joinSpan=Math.hypot(east[0]-west[0],east[2]-west[2])
const j=2.75/joinSpan,near=west
const far=point(west[0]+(east[0]-west[0])*j,west[1]+(east[1]-west[1])*j,west[2]+(east[2]-west[2])*j)
export const sokosForumSeam={near,far,mid:point((near[0]+far[0])*.5,(near[1]+far[1])*.5,(near[2]+far[2])*.5)}
export function sokosForumFoot(x:number,z:number){
  const u=(far[0]-near[0])/2.75,v=(far[2]-near[2])/2.75,a=x-near[0],b=z-near[2]
  const station=a*u+b*v
  if(station>=0&&station<=2.75&&Math.abs(-a*v+b*u)<.241)return near[1]+(far[1]-near[1])*station/2.75
}
function projectedY(p:Point,q:Point,x:number,z:number){
  const u=q[0]-p[0],v=q[2]-p[2],f=Math.max(0,Math.min(1,((x-p[0])*u+(z-p[2])*v)/(u*u+v*v)))
  return p[1]+f*(q[1]-p[1])
}
export function sokosContains([x,y,z]:Point){
  if(polyXZ(fork,x,z)&&Math.abs(y-upperFloor(x,z))<.32)return true
  const [u,d]=local([x,y,z])
  if(u>=-.01&&u<=run+.012&&Math.abs(d)<half+.02&&Math.abs(y-(lowerY+(riseTo-lowerY)*u/run))<.32)return true
  return segments.some((p,i)=>polyXZ(p,x,z)&&Math.abs(y-projectedY(route[i],route[i+1],x,z))<.39)
}
// Each material clip is the small union around the vestibule beneath the
// recessed facade. It never suppresses Sokos's floors, roof or neighbours.
export const sokosBuilding='b739911'
const xz=(rows:readonly Point[])=>rows.map(([x,,z])=>[x,z] as const)
const sokosAperture={vertices:xz(fork),y:[5.93,9.10] as const}
// Source face 109 is an underside/base at 4.25 m that crosses the
// documented lower landing despite there being no corresponding wall.
// Cut only the section above the walkable floor, not that whole slab.
const slab:[number,number]=[4.235,4.265]
const stairClear=(slab[0]-lowerY)/(riseTo-lowerY)*run
export const sokosApertures=[
  sokosAperture,
  {vertices:xz(segments.at(-1)!),y:slab},
  {vertices:xz([stair(-.015,0,-half),stair(stairClear,0,-half),
    stair(stairClear,0,half),stair(-.015,0,half)]),y:slab},
]

function insideShader(poly:readonly Point[],name:string,plane:string){
  const n=(v:number)=>v.toFixed(7)
  return `bool ${name}=false;`+poly.map(([a,,b],i)=>{
    const [c,,d]=poly[(i+1)%poly.length]
    if(Math.abs(d-b)<1e-8)return ''
    return `if((${n(b)}>${plane}.z)!=(${n(d)}>${plane}.z)&&${plane}.x<${n(a)}+(${n(c-a)})*(${plane}.z-(${n(b)}))/(${n(d-b)})) ${name}=!${name};`
  }).join('')
}
export function sokosTerrainCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x>-393.4||x+size< -410||z>-26.7||z+size< -37.7))return ''
  const stairWell=[stair(-.14,0,-half-.11),stair(run+.07,0,-half-.11),
    stair(run+.07,0,half+.11),stair(-.14,0,half+.11)]

  const outside=(side:Portal)=>{
    const [u,v]=side.outward,[x,,z]=side.point
    return `dot(worldPos.xz-vec2(${x.toFixed(7)},${z.toFixed(7)}),vec2(${u.toFixed(7)},${v.toFixed(7)}))>.04`
  }
  return `{${insideShader(fork,'inside','worldPos')}${insideShader(stairWell,'well','worldPos')}
    if(well||(inside&&!(${outside(e)}||${outside(s)})))discard;
  }`
}
export function sokosSeaCut(){
  // Only the dry sloping branch itself, not water visible outside the city.
  return `{${insideShader(segments[0],'inside','vSurface')}if(inside)discard;}`
}
export const sokosStreetSight=([x,y,z]:Point)=>y>5.3&&polyXZ(fork,x,z)
function sokosArtwork(group:Group){
  // The operator survey describes 30 cm pale terrazzo specifically on
  // the lower continuation. This is not evidence for either upper fork.
  const cloth=typeof document==='undefined'?undefined:document.createElement('canvas')
  if(!cloth)return ()=>{}
  cloth.width=cloth.height=64
  const pen=cloth.getContext('2d')
  if(!pen)return ()=>{}
  pen.fillStyle='#aaa79d';pen.fillRect(0,0,64,64)
  for(let i=0;i<530;i++){
    pen.fillStyle=['#b9b5a9','#a2a094','#c1bdb3','#96948a'][i%4]
    const x=(i*251+13*(i%17))%64,y=(i*113+19*(i%7))%64
    pen.fillRect(x,y,i%21===0?1.55:.8,i%21===0?1.55:.8)
  }
  pen.fillStyle='#7e7c73';pen.fillRect(0,0,1,64);pen.fillRect(0,0,64,1)
  const tile=new CanvasTexture(cloth)
  tile.colorSpace=SRGBColorSpace;tile.wrapS=tile.wrapT=RepeatWrapping;tile.anisotropy=4
  const flooring=new Batch(([x,y,z])=>[x,y+.002,z],tile)
  for(const [a,b,c,d] of segments){
    const length=(Math.hypot(a[0]-b[0],a[2]-b[2])+Math.hypot(c[0]-d[0],c[2]-d[2]))/2
    const width=(Math.hypot(a[0]-d[0],a[2]-d[2])+Math.hypot(b[0]-c[0],b[2]-c[2]))/2
    flooring.quad(a,b,c,d,0xf3ede2,[.87,.82,.77,.87],length/.30,width/.30)
  }
  const fascia=document.createElement('canvas')
  fascia.width=512;fascia.height=72
  const ink=fascia.getContext('2d')
  const disposals=[flooring.finish(group),()=>tile.dispose()]
  if(ink){
    // The city museum's S photo shows a red station-information fascia in
    // charcoal framing. The sign here identifies the real M entrance; it
    // does not invent adjacent store openings or reproduce an old advert.
    ink.fillStyle='#41403f';ink.fillRect(0,0,512,72)
    ink.fillStyle='#963747';ink.fillRect(8,7,496,58)
    ink.fillStyle='#fff2eb';ink.fillRect(17,14,43,43)
    ink.font='bold 31px sans-serif';ink.fillStyle='#963747';ink.fillText('M',25,46)
    ink.fillStyle='#fff2eb';ink.font='bold 17px sans-serif';ink.fillText('Asematunneli · Rautatientori',72,31)
    ink.font='14px sans-serif';ink.fillText('Stationstunneln · Järnvägstorget',72,51)
    const texture=new CanvasTexture(fascia);texture.colorSpace=SRGBColorSpace
    const sign=new Batch(p=>p,texture)
    const p=(out:number,d:number,y:number):Point=>{
      const [x,h,z]=doorPoint(s,out,d)
      return [x,h+y,z]
    }
    sign.quad(p(.013,1.26,2.445),p(.013,-1.26,2.445),p(.013,-1.26,2.75),p(.013,1.26,2.75),0xffffff)
    disposals.push(sign.finish(group),()=>texture.dispose())
  }
  return ()=>disposals.forEach(d=>d())
}

export function createSokosWestAccess(openForum=false){
  const group=new Group(),g=new Batch(p=>p),glass=new Batch(p=>p)
  group.name='Rautatientori · shared Sokos E/S and west corridor'
  const pale=0xcfc5b3,granite=0x9b7366,lining=0x8c8275,metal=0x5c5147,soffit=0xaaa18e,light=0xf6e8c9
  const h=(p:Point,dy:number):Point=>[p[0],p[1]+dy,p[2]]
  const wall=(a:Point,b:Point,tall:number,material:number)=>{
    const point=(p:Point,f:number)=>h(p,f)
    g.quad(point(a,-.08),point(b,-.08),point(b,.17),point(a,.17),0x6a5850)
    g.quad(point(a,.17),point(b,.17),point(b,tall-.27),point(a,tall-.27),material,[.72,.75,1,1])
    g.quad(point(a,tall-.27),point(b,tall-.27),point(b,tall),point(a,tall),0xb2a58f)
  }
  for(const [i,[a,b,c,d]] of segments.entries()){
    g.quad(a,b,c,d,pale);g.quad(h(a,2.77),h(b,2.77),h(c,2.77),h(d,2.77),soffit)
    wall(a,b,2.77,lining)
    wall(openForum&&i===segments.length-1?sokosForumSeam.far:c,d,2.77,granite)
    // Original aluminum rib panels and luminous lenses from Ark-byroo p.80.
    // Sample the floor quad rather than the path bounding box at bends.
    const n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/1.44)
    const p=(u:number,v:number,y:number):Point=>[a[0]*(1-u)*(1-v)+b[0]*u*(1-v)+c[0]*u*v+d[0]*(1-u)*v,
      route[i][1]*(1-u)+route[i+1][1]*u+y,
      a[2]*(1-u)*(1-v)+b[2]*u*(1-v)+c[2]*u*v+d[2]*(1-u)*v]
    for(let j=0;j<n;j++){
      const u=(j+.5)/n
      g.quad(p(u-.012,.07,2.735),p(u+.012,.07,2.735),p(u+.012,.93,2.735),p(u-.012,.93,2.735),0x635e53)
      for(const v of [.17,.84])
        g.quad(p(u-.014,v-.028,2.72),p(u+.014,v-.028,2.72),p(u+.014,v+.028,2.72),p(u-.014,v+.028,2.72),light)
    }
  }
  const n=Math.ceil((riseTo-lowerY)/.176),dh=(riseTo-lowerY)/n
  for(let i=0;i<n;i++){
    const a=run*i/n,b=run*(i+1)/n,y=lowerY+dh*(i+1),prev=y-dh
    g.quad(stair(a,y,-half),stair(b,y,-half),stair(b,y,half),stair(a,y,half),0xb1a398)
    g.quad(stair(a,prev,-half),stair(a,prev,half),stair(a,y,half),stair(a,y,-half),0x736359)
    g.quad(stair(a,y+.0008,-half),stair(a+.031,y+.0008,-half),
      stair(a+.031,y+.0008,half),stair(a,y+.0008,half),0x5e5550)
  }
  for(const k of [-1,1]){
    wall(stair(0,lowerY,k*half),stair(run,riseTo,k*half),2.72,granite)
    g.quad(stair(0,lowerY+.91,k*(half-.065)),stair(run,riseTo+.91,k*(half-.065)),
      stair(run,riseTo+.967,k*(half-.065)),stair(0,lowerY+.967,k*(half-.065)),0x919a9a)
  }
  g.quad(stair(0,lowerY+2.72,-half),stair(run,riseTo+2.72,-half),
    stair(run,riseTo+2.72,half),stair(0,lowerY+2.72,half),soffit)
  // Bridge the slight differences at the modeled ceiling joins; without
  // these fascias a ray can see the daylight building through a 4 cm slit.
  const ca=stair(run,riseTo+2.72,-half),cb=stair(run,riseTo+2.72,half)
  g.quad(ca,cb,h(fork[0],2.76),h(fork.at(-1)!,2.76),soffit)
  g.quad(stair(0,lowerY+2.72,-half),stair(0,lowerY+2.72,half),
    stair(0,lowerY+2.77,half),stair(0,lowerY+2.77,-half),soffit)
  const faces=ShapeUtils.triangulateShape(fork.map(([x,,z])=>new Vector2(x,z)),[])
  for(const [a,b,c] of faces){
    const p=fork[a],q=fork[b],r=fork[c]
    g.quad(p,q,r,r,pale)
    g.quad(h(p,2.76),h(q,2.76),h(r,2.76),h(r,2.76),0x676056)
  }
  for(let i=0;i<fork.length;i++){
    if(i===1||i===4||i===6)continue // two surface apertures, single stair fork
    wall(fork[i],fork[(i+1)%fork.length],2.76,lining)
  }
  // 2025 north elevation: bronze/dark metal and shaded fixed panes. The
  // signs do not mark the adjacent false glass as an open public door.
  for(const e of [sokosEntrances.E,sokosEntrances.S]){
    const p=(out:number,d:number,y:number)=>h(doorPoint(e,out,d),y)
    for(const k of [-1,1]){
      g.quad(p(-.03,k*1.03,.035),p(-.03,k*1.13,.035),p(-.03,k*1.13,2.40),p(-.03,k*1.03,2.40),metal)
      glass.quad(p(.016,k*1.135,.19),p(.016,k*1.31,.19),p(.016,k*1.31,2.44),p(.016,k*1.135,2.44),0x79969a)
    }
    g.quad(p(0,-1.31,2.43),p(0,1.31,2.43),p(0,1.31,2.76),p(0,-1.31,2.76),0x3e3a34)
  }
  const dispose=[g.finish(group),glass.finish(group)]
  const mat=(group.children.at(-1) as Mesh).material as MeshBasicMaterial
  mat.transparent=true;mat.opacity=.33;mat.depthWrite=false
  const probe=eastMeshProbe(group)
  dispose.push(sokosArtwork(group))
  const contact:StationContact={
    floor(from,x,z){
      const backing=(foot:Point,x:number,z:number)=>{
        const branch=openForum?sokosForumFoot(x,z):undefined
        if(branch!==undefined&&Math.abs(foot[1]-branch)<.2)return branch
        if(Math.abs(foot[1]+.8)<.2&&x>=-336.28&&x<=-336.05&&z>=-60.16&&z<=-56.33)return -.8
        for(const e of [sokosEntrances.E,sokosEntrances.S]){
          const [u,v]=e.outward,a=x-e.point[0],b=z-e.point[2],l=a*u+b*v
          if(l>=.73&&l<=.98&&Math.abs(-a*v+b*u)<1.07&&Math.abs(foot[1]-upperFloor(x,z))<.2)
            return upperFloor(x,z)
        }
      }
      return probe.contact(from,x,z,backing)
    },
    obstructed(from,to){return probe.body(from,to,false)},
  }
  return {group,contact,renderedFloor:probe.renderedFloor,
    dispose(){dispose.forEach(d=>d());group.removeFromParent();group.clear()}}
}
