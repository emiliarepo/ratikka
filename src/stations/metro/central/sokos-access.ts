import {contains as inPlan,projectedY} from '../../../core/triangles.js'
import {CanvasTexture,Group,RepeatWrapping,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {arcadeWindow} from './paving.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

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
const segments=ribs.slice(1).map((b,i)=>[ribs[i].left,b.left,b.right,ribs[i].right])
const west=ribs.at(-1)!.right,east=ribs.at(-2)!.right
const joinSpan=Math.hypot(east[0]-west[0],east[2]-west[2])
const j=2.75/joinSpan,near=west
const far=point(west[0]+(east[0]-west[0])*j,west[1]+(east[1]-west[1])*j,west[2]+(east[2]-west[2])*j)
// HSL marks S accessible via Sokos. The store car serves the basement
// at S-market, not Kompassitaso. Its position inside the shop is a fit.
const storeY=6.32,marketY=2.56,carU=6.6,carD=7.2,carDepth=1.07,side=.98
const car=stair(carU,storeY,carD)
const between=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const atFork=(u:number)=>between(fork[0],fork[1],(u-run)/(local(fork[1])[0]-run))
const upperDoor=carU+carDepth,lowerDoor=carU-carDepth
const shopEdge=10.4
const storeLobby=[atFork(upperDoor),atFork(shopEdge),stair(shopEdge,storeY,carD+side),stair(upperDoor,storeY,carD+side)]
const topJamb=stair(upperDoor,storeY,carD-side)
const basement=[stair(lowerDoor,marketY,carD-side),stair(lowerDoor,marketY,carD+side),
  stair(-6.14,marketY,carD+side),stair(-4.04,marketY,carD-side)]
const bend=[basement[3],basement[2],between(west,east,.56),between(west,east,.37)]
const shaft=[topJamb,storeLobby[3],basement[1],basement[0]]
const liftFloors=[storeLobby,basement,bend]
export const sokosForumSeam={near,far,mid:point((near[0]+far[0])*.5,(near[1]+far[1])*.5,(near[2]+far[2])*.5)}
export function sokosForumFoot(x:number,z:number){
  const u=(far[0]-near[0])/2.75,v=(far[2]-near[2])/2.75,a=x-near[0],b=z-near[2]
  const station=a*u+b*v
  if(station>=0&&station<=2.75&&Math.abs(-a*v+b*u)<.241)return near[1]+(far[1]-near[1])*station/2.75
}
export function sokosContains([x,y,z]:Point){
  if(inPlan(x,z,fork,2)&&Math.abs(y-upperFloor(x,z))<.32)return true
  if(liftFloors.some(poly=>Math.abs(y-poly[0][1])<.28&&inPlan(x,z,poly,2)))return true
  const [u,d]=local([x,y,z])
  if(y>=marketY-.06&&y<=storeY+.06&&Math.abs(u-carU)<carDepth&&Math.abs(d-carD)<.9)return true
  if(u>=-.01&&u<=run+.012&&Math.abs(d)<half+.02&&Math.abs(y-(lowerY+(riseTo-lowerY)*u/run))<.32)return true
  return segments.some((p,i)=>inPlan(x,z,p,2)&&Math.abs(y-projectedY(route[i],route[i+1],x,z))<.39)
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
export const sokosSlab=(poly:readonly Point[])=>({vertices:xz(poly),y:slab})
const stairClear=(slab[0]-lowerY)/(riseTo-lowerY)*run
export const sokosApertures=[
  sokosAperture,
  ...[shaft,basement,bend,segments.at(-1)!].map(sokosSlab),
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
  if(x!==undefined&&z!==undefined&&(x>-391||x+size< -411||z>-26.7||z+size< -42))return ''
  const stairWell=[stair(-.14,0,-half-.11),stair(run+.07,0,-half-.11),
    stair(run+.07,0,half+.11),stair(-.14,0,half+.11)]

  const outside=(side:Portal)=>{
    const [u,v]=side.outward,[x,,z]=side.point
    return `dot(worldPos.xz-vec2(${x.toFixed(7)},${z.toFixed(7)}),vec2(${u.toFixed(7)},${v.toFixed(7)}))>.04`
  }
  return `{${insideShader(fork,'inside','worldPos')}${insideShader(stairWell,'well','worldPos')}
    ${insideShader(storeLobby,'store','worldPos')}${insideShader(shaft,'car','worldPos')}
    if(store||car||well||(inside&&!(${outside(e)}||${outside(s)})))discard;
  }`
}
export function sokosSeaCut(){
  // Only the dry sloping branch itself, not water visible outside the city.
  return `{${insideShader(segments[0],'inside','vSurface')}if(inside)discard;}`
}
export const sokosStreetSight=([x,y,z]:Point)=>y>5.3&&inPlan(x,z,fork,2)
// Both streets meet at one mitred corner. Measure each return along its own
// shop window so the soffit, fascia and glazing meet even on the sloping pavement.
function storefront(group:Group,label:keyof typeof sokosEntrances,signs:ReturnType<typeof concourseSigns>,
                    glass:Batch,g:Batch,windows:ReturnType<typeof arcadeWindow>){
  const door=sokosEntrances[label],other=door===e?s:e
  const [u,v]=door.outward,[a,b]=other.outward
  const corner=(out:number)=>{
    const [x,,z]=doorPoint(door,out,0)
    return (out-(x-other.point[0])*a-(z-other.point[2])*b)/(u*b-v*a)
  }
  const end=door===e?16:-12
  const sill=door.point[1],soffit=9.62
  const world=([d,y,n]:Point):Point=>{
    const [x,,z]=doorPoint(door,n,d)
    return [x,y,z]
  }
  const frame=new Batch(world)
  const bronze=0x433f39,silver=0x97978e,black=0x282825
  const panel=(n:number,left:number,right:number,low:number,high:number,colour:number)=>
    frame.quad([left,low,n],[right,low,n],[right,high,n],[left,high,n],colour)
  function pane(l:number,r:number,low:number,high:number,n:number){
    const p=(d:number,y:number)=>world([d,y,n])
    glass.quad(p(l,low),p(r,low),p(r,high),p(l,high),0x83a4ae,[.35,.61,1.34,.94])
  }
  const lintel=sill+2.35
  for(const k of [-1,1]){
    // Fixed leaves flank a clear opening as wide as the street threshold.
    const edge=k*door.halfWidth
    pane(edge,k*2.15,sill+.08,lintel,-.035)
    // Shaded reveal behind the fixed leaf, where the city wall returns.
    panel(-.062,k*1.32,k*2.15,sill-.12,lintel,0x6a6860)
    for(const d of [edge,k*2.15])frame.box(d,sill-.06,0,.074,2.44,.095,bronze)
    frame.box(k*1.6,sill-.09,0,1.12,.20,.09,silver)
    frame.box(k*1.6,sill+.9,.022,1.08,.04,.055,silver)
    frame.box(k*1.2,sill+.79,.089,.036,.51,.045,0xd3c2a1)
    frame.box(k*1.6,sill+1.23,.017,1.06,.029,.018,0xf3eddd,true)
    frame.box(k*2.19,sill-.24,.11,.13,2.63,.32,bronze)
  }
  frame.box(0,lintel,.01,4.44,soffit-lintel,.17,black)
  const [x,,z]=doorPoint(door,.105,0)
  signs.face([x,z],[-u,-v],lintel+.035,4.28,.53,{letter:label,fascia:true,lift:door===s})
  const [ix,,iz]=doorPoint(door,-.087,0)
  signs.face([ix,iz],[u,v],lintel+.045,2.16,.33,[label,door===e?'Mannerheimintie':'Kaivokatu',
    door===e?'Mannerheimvägen':'Brunnsgatan','↑'])
  for(const limit of [corner(.26),end]){
    const start=Math.sign(limit)*2.21,count=Math.ceil(Math.abs(limit-start)/1.62)
    const bay=(d:number)=>world([d,soffit-3.3,.13])
    windows.wall(bay(Math.max(start,limit)),bay(Math.min(start,limit)),3.3,g)
    for(let i=0;i<count;i++){
      const l=start+(limit-start)*i/count,r=start+(limit-start)*(i+1)/count
      const floor=doorPoint(door,.26,(l+r)/2)[1]
      panel(.09,l,r,floor-.76,soffit,0x293337)
      pane(l,r,floor+.12,soffit-.12,.26)
      frame.box(l,floor-.76,.26,.061,soffit-floor+.76,.103,bronze)
      frame.box((l+r)/2,floor-.76,.24,Math.abs(r-l),.88,.085,0x514b45)
      panel(.14,l,r,soffit-.41,soffit-.29,0xb7aa8b)
    }
  }
  // The packed elevation runs behind the shopfront. Close the display
  // window at its far end rather than exposing the back of the glazing.
  frame.quad([end,sill-.8,.26],[end,sill-.8,-4],[end,soffit,-4],[end,soffit,.26],bronze)
  // The canopy turns the corner at a single absolute height.
  const strip=(n:number,y:number):[Point,Point]=>[[corner(n),y,n],[end,y,n]]
  const course=(n:number,y:number,m:number,h:number,colour:number)=>{
    const [p,q]=strip(n,y),[r,t]=strip(m,h)
    frame.quad(p,q,t,r,colour)
  }
  course(-4,soffit,1.67,soffit,bronze)
  course(1.67,soffit,1.67,soffit+.42,0x635e56)
  course(1.67,soffit+.42,-4,soffit+.42,0x4e5050)
  course(1.68,soffit+.39,1.68,soffit+.45,silver)
  course(.82,soffit-.012,.89,soffit-.012,0xffedc4)
  frame.box(end,soffit,-1.165,.045,.42,5.67,bronze)
  for(const n of [-.54,-1.83,-3.18])frame.box(0,sill+2.56,n,1.86,.035,.16,0xfff0cc,true)
  return frame.finish(group)
}

function sokosArtwork(group:Group,triangles:readonly number[][]){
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
  const flooring=new Batch(([x,y,z])=>[x,y+.002,z],tile,undefined,
    ([x,,z])=>[(x*tx+z*tz)/.30,(z*tx-x*tz)/.30])
  for(const [a,b,c,d] of [...segments,...liftFloors])flooring.quad(a,b,c,d,0xf3ede2,[.87,.82,.77,.87])
  for(const [a,b,c] of triangles)flooring.quad(fork[a],fork[b],fork[c],fork[c],0xfffaeb)
  const disposals=[flooring.finish(group),()=>tile.dispose()]
  const fascia=document.createElement('canvas')
  fascia.width=768;fascia.height=96
  const ink=fascia.getContext('2d')
  if(ink){
    ink.fillStyle='#242526';ink.fillRect(0,0,768,96)
    ink.fillStyle='#fff9ea';ink.font='500 65px serif';ink.fillText('SOKOS',24,68)
    ink.font='700 54px Manrope,Arial';ink.fillText('S-market',322,66)
    ink.fillStyle='#94cd80';ink.fillText('24 h',610,66)
    const texture=new CanvasTexture(fascia);texture.colorSpace=SRGBColorSpace
    const sign=new Batch(p=>p,texture)
    for(const door of [e,s]){
      const p=(d:number,y:number):Point=>{
        const [x,,z]=doorPoint(door,1.695,d)
        return [x,y,z]
      }
      sign.quad(p(1.59,9.635),p(-1.59,9.635),p(-1.59,10.025),p(1.59,10.025),0xffffff)
    }
    disposals.push(sign.finish(group),()=>texture.dispose())
  }
  return ()=>disposals.forEach(d=>d())
}

export function createSokosWestAccess(openForum=false){
  const group=new Group(),g=new Batch(p=>p),glass=new Batch(p=>p)
  group.name='Rautatientori · shared Sokos E/S and west corridor'
  const pale=0xcfc5b3,granite=0x9b7366,lining=0x8c8275,metal=0x5c5147,soffit=0x655f59,light=0xf6e8c9
  const h=(p:Point,dy:number):Point=>[p[0],p[1]+dy,p[2]]
  const wall=(a:Point,b:Point,tall:number,material:number)=>{
    const point=(p:Point,f:number)=>h(p,f)
    g.quad(point(a,-.08),point(b,-.08),point(b,.17),point(a,.17),0x6a5850)
    const count=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/1.24)
    for(let i=0;i<count;i++){
      const left=between(a,b,i/count),right=between(a,b,(i+1)/count)
      const panel=(l:number,r:number,tone:number)=>g.quad(h(left,l),h(right,l),h(right,r),h(left,r),tone,[.54,.59,1.10,1.05])
      panel(.17,.68,material)
      panel(.68,.707,0x423930)
      panel(.707,tall-.34,material===lining?0x655b52:material)
      panel(tall-.34,tall-.27,metal)
      const [x,y,z]=left
      g.box(x,y+.13,z,.039,tall-.36,.039,0x48433f)
    }
    g.quad(point(a,tall-.27),point(b,tall-.27),point(b,tall),point(a,tall),0xb2a58f)
  }
  for(const [i,[a,b,c,d]] of segments.entries()){
    g.quad(a,b,c,d,pale);g.quad(h(a,2.77),h(b,2.77),h(c,2.77),h(d,2.77),soffit)
    wall(a,b,2.77,lining)
    if(i===segments.length-1){
      wall(openForum?sokosForumSeam.far:c,bend[3],2.77,granite)
      wall(bend[2],d,2.77,granite)
    }else wall(c,d,2.77,granite)
    // Original aluminum rib panels and luminous lenses from Ark-byroo p.80.
    // Sample the floor quad rather than the path bounding box at bends.
    const n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/1.44)
    const p=(u:number,v:number,y:number):Point=>[a[0]*(1-u)*(1-v)+b[0]*u*(1-v)+c[0]*u*v+d[0]*(1-u)*v,
      route[i][1]*(1-u)+route[i+1][1]*u+y,
      a[2]*(1-u)*(1-v)+b[2]*u*(1-v)+c[2]*u*v+d[2]*(1-u)*v]
    for(let j=0;j<n;j++){
      const u=(j+.5)/n
      const panel=(l:number,r:number,v:number,w:number,y:number,tone:number)=>
        g.quad(p(u+l/n,v,y),p(u+r/n,v,y),p(u+r/n,w,y),p(u+l/n,w,y),tone)
      panel(-.50,.50,.02,.98,2.75,0x969187)
      for(let l=-4;l<=4;l++)panel(l/9-.008,l/9+.008,.02,.98,2.73,0x403e39)
      for(const v of [.17,.84]){
        panel(-.47,.47,v-.038,v+.038,2.718,0x484744)
        panel(-.42,.42,v-.028,v+.028,2.707,light)
      }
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
  for(let i=0;i<5;i++){
    const u=.4+i*1.52
    const lightAt=(s:number,v:number)=>stair(s,lowerY+(riseTo-lowerY)*s/run+2.665,v)
    g.quad(lightAt(u,-1.34),lightAt(u+.11,-1.34),lightAt(u+.11,1.34),lightAt(u,1.34),0xfff8dd)
  }
  // Bridge the slight differences at the modeled ceiling joins; without
  // these fascias a ray can see the daylight building through a 4 cm slit.
  const ca=stair(run,riseTo+2.72,-half),cb=stair(run,riseTo+2.72,half)
  g.quad(ca,cb,h(fork[0],2.76),h(fork.at(-1)!,2.76),soffit)
  g.quad(stair(0,lowerY+2.72,-half),stair(0,lowerY+2.72,half),
    stair(0,lowerY+2.77,half),stair(0,lowerY+2.77,-half),soffit)
  // Only the paving continues out to the pavement. Stop the solid room
  // walls behind the glazed doors, including the shared corner return.
  const jambs=[fork[0],doorPoint(e,-.08,1.30),doorPoint(e,-.08,-1.30),fork[3],
    doorPoint(s,-.08,1.30),doorPoint(s,-.08,-1.30),fork[6]]
  const faces=ShapeUtils.triangulateShape(fork.map(([x,,z])=>new Vector2(x,z)),[])
  for(const [a,b,c] of faces)g.quad(fork[a],fork[b],fork[c],fork[c],pale)
  const ceiling=jambs.map(p=>h(p,2.76))
  for(const [a,b,c] of ShapeUtils.triangulateShape(ceiling.map(([x,,z])=>new Vector2(x,z)),[]))
    g.quad(ceiling[a],ceiling[b],ceiling[c],ceiling[c],0x676056)
  for(let i=0;i<fork.length;i++){
    if(i===0||i===1||i===4||i===6)continue
    wall(jambs[i],jambs[i+1],2.76,lining)
  }
  wall(fork[0],storeLobby[0],2.76,lining)
  wall(storeLobby[1],jambs[1],2.76,lining)
  wall(storeLobby[0],topJamb,2.76,metal)
  wall(storeLobby[1],storeLobby[2],2.76,lining)
  wall(storeLobby[2],storeLobby[3],2.76,metal)
  wall(basement[1],basement[2],2.76,metal)
  wall(basement[3],basement[0],2.76,lining)
  wall(bend[1],bend[2],2.76,metal)
  wall(bend[3],bend[0],2.76,lining)
  for(const [a,b,c,d] of liftFloors){
    g.quad(a,b,c,d,pale)
    g.quad(h(a,2.76),h(b,2.76),h(c,2.76),h(d,2.76),0x726f6a)
  }
  const trim=new Batch(([u,y,d])=>stair(u,y,d))
  for(const [a,b,c,d,y] of [[upperDoor,shopEdge,1.59,8.18,storeY],[-6.12,lowerDoor,6.22,8.18,marketY],[7.54,12.25,-2,1.54,storeY]]){
    const len=b-a
    for(let j=c+.18;j<d-.07;j+=.19)trim.box((a+b)*.5,y+2.67,j,len,.03,.155,0xaea697)
    for(let j=c+.55;j<d-.1;j+=1.17)for(let u=a+.96;u<b-.25;u+=2.02)
      trim.box(u,y+2.65,j,1.35,.028,.102,0xfffae7)
  }
  const shop=arcadeWindow('S-market')
  shop.wall(stair(lowerDoor,marketY,8.154),stair(-6.14,marketY,8.154),2.65,g)
  const store=arcadeWindow('SOKOS')
  store.wall(stair(shopEdge-.03,storeY,1.66),stair(shopEdge-.03,storeY,7.99),2.65,g)
  const storeLift=orientedLift({cx:0,cz:0,depth:carDepth,width:.89,door:.58,upperSide:1,levels:[storeY,marketY],
    travel:4.2,name:'Sokos · S-market',cab:'Sokos',destinations:['S · Kaivokatu','K · Asematunneli']},
    [car[0],car[2]],[tx,tz])
  const signs=concourseSigns(g,'Rautatientori','Järnvägstorget')
  for(const [u,y,k] of [[upperDoor,storeY,1],[lowerDoor,marketY,-1]]){
    const [x,,z]=stair(u+k*.14,0,carD)
    signs.face([x,z],[-tx*k,-tz*k],y+2.32,1.4,.36,'lift')
    const a=stair(u,y+2.25,carD-side),b=stair(u,y+2.25,carD+side)
    g.quad(a,b,h(b,.51),h(a,.51),metal)
  }
  const hang=(u:number,d:number,y:number,axis:XZ,w:number,front:Parameters<typeof signs.hanging>[4],back:Parameters<typeof signs.hanging>[5])=>{
    const [x,,z]=stair(u,y,d)
    signs.hanging([x,z],axis,y-.08,w,front,back,2.84)
  }
  hang(9.05,2,storeY,[-tz,tx],2.44,'lift',['E S','Sokos','Sokos','↑'])
  hang(-4.94,4.87,marketY,[-tz,tx],1.76,'lift','platform')
  hang(-1.3,carD,marketY,[tx,tz],1.81,['S','Sokos','Sokos','↑'],'platform')
  const windows=arcadeWindow()
  const fronts=(['E','S'] as const).map(label=>storefront(group,label,signs,glass,g,windows))
  for(const [n,[x,,z]] of route.slice(0,-1).entries()){
    const [dx,dz]=norm(route[n+1][0]-x,route[n+1][2]-z)
    const [u,h,v]=between(route[n],route[n+1],.35)
    signs.hanging([u,v],[dx,dz],h-.03,2.58,['E S','Sokos','Sokos','↑'],'platform',2.76)
  }
  const dispose=[...fronts,windows.finish(group),store.finish(group),shop.finish(group),trim.finish(group),signs.finish(group),g.finish(group),glass.finish(group,.33)]
  const probe=eastMeshProbe(group)
  group.add(storeLift.group)
  dispose.push(storeLift.dispose,sokosArtwork(group,faces))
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
  return {group,contact:joinStationContact(storeLift.contact,contact),renderedFloor:probe.renderedFloor,
    dispose(){dispose.forEach(d=>d());group.removeFromParent();group.clear()}}
}
