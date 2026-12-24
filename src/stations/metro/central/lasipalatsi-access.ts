import {bandRed,metroRed} from '../../parts/platforms/symbols.js'
import {CanvasTexture,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {sokosForumFoot,sokosForumSeam,sokosKeepStairWall} from './sokos-access.js'

// F is the glass public pavilion on Mannerheimintie (Ark-byroo 2025,
// p. 74, image 8), not the separate solid ventilation/emergency shaft.
// OSM 28903127: stairs; 18379003/23648234: west branch; 23653322:
// shared Sokos–Asematunneli spine. Paving height is packed city evidence.
const foot:Point=[-424.20,2.50,-5.66],top:Point=[-431.54,6.905,-15.65]
const dx=top[0]-foot[0],dz=top[2]-foot[2],run=Math.hypot(dx,dz),tx=dx/run,tz=dz/run
const half=1.145,rise=top[1]-foot[1],canopyRear=run-6.84,terrainStart=run-7.88
export const lasipalatsiF={id:'n189438734',point:top,outward:[tx,tz] as const,halfWidth:.96}
// The exact packed obstruction is the coarse pavilion box enclosing F's
// address and stair axis; the separately photographed ventilation shaft
// is not part of this render substitution. Keep the original Ground walls.
const packing={id:'b832738',tile:'-3_-1',faces:10,
  hash:'cdefbcefb995ec1e9997b0ec5a0a4402c9660c3d5b86a957a502a0ff7a65409e'}
export const lasipalatsiPackedPavilion=packing.id
export async function verifyLasipalatsiPavilion(tile:Tile){
  if(tile.key!==packing.tile)return tile
  const b=tile.buildings.find(b=>b.id===packing.id)
  if(!b||b.tri.length!==packing.faces*9)throw Error('Unexpected Lasipalatsi F source pavilion')
  const bytes=new Uint8Array(b.tri.buffer,b.tri.byteOffset,b.tri.byteLength)
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(hash!==packing.hash)throw Error('Lasipalatsi F packed pavilion revision changed')
  return tile
}
export function lasipalatsiFStreetApron(x:number,z:number,near:number){
  const a=x-top[0],b=z-top[2],along=a*tx+b*tz,side=-a*tz+b*tx
  if(along>=-.014&&along<.95&&Math.abs(side)<lasipalatsiF.halfWidth-.21&&
    (!Number.isFinite(near)||Math.abs(near-top[1])<.26))return top[1]
}

const frame=(s:number,h:number,d:number):Point=>[foot[0]+s*tx-d*tz,foot[1]+h,foot[2]+s*tz+d*tx]
const local=([x,y,z]:Point)=>[(x-foot[0])*tx+(z-foot[2])*tz,y-foot[1],-(x-foot[0])*tz+(z-foot[2])*tx]
const norm=(x:number,z:number)=>{const a=Math.hypot(x,z);return [x/a,z/a] as const}
const H=2.74
const near=sokosForumSeam.near,far=sokosForumSeam.far
export const lasipalatsiFSpine:readonly Point[]=[
  foot,[-419.69,2.53,.46],[-413.84,2.55,.53],[-404.66,2.69,-32.19],[-399.10,2.77,-36.55],sokosForumSeam.mid,
]
const ribbons=lasipalatsiFSpine.map(([x,y,z],i)=>{
  if(i===0)return [frame(0,0,half),frame(0,0,-half)] as const
  if(i===lasipalatsiFSpine.length-1)return [far,near] as const
  const p=lasipalatsiFSpine[i-1],q=lasipalatsiFSpine[i+1],[ux,uz]=norm(x-p[0],z-p[2]),[vx,vz]=norm(q[0]-x,q[2]-z)
  const [nx,nz]=norm(-(uz+vz),ux+vx)
  // Use restrained clearance for this narrower public passage; the existing
  // E/S throat supplies the far junction rather than creating a second hub.
  const w=1.62/(-nx*uz+nz*ux)
  const a:Point=[x-nx*w,y,z-nz*w],b:Point=[x+nx*w,y,z+nz*w]
  return i>=3?[sokosKeepStairWall(a),sokosKeepStairWall(b)] as const:[a,b] as const
})
const point=(p:readonly number[]):Point=>[p[0],p[1],p[2]]
const segments=ribbons.slice(1).map((b,i)=>[point(ribbons[i][0]),point(b[0]),point(b[1]),point(ribbons[i][1])])
export const lasipalatsiSokosFootprints=segments.slice(2)
const inside=(p:readonly Point[],x:number,z:number)=>{
  let state=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,,b]=p[i],[c,,d]=p[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)state=!state
  }
  return state
}
function floorAt(x:number,z:number,i:number){
  const [a,b]=lasipalatsiFSpine.slice(i,i+2),u=b[0]-a[0],v=b[2]-a[2]
  return a[1]+(b[1]-a[1])*Math.max(0,Math.min(1,((x-a[0])*u+(z-a[2])*v)/(u*u+v*v)))
}
export function lasipalatsiFContains(p:Point){
  const [s,y,d]=local(p),[x,h,z]=p
  if(s>=-.018&&s<=run+1.14&&Math.abs(d)<half+.06&&Math.abs(y-rise*Math.max(0,Math.min(1,s/run)))<.34)return true
  return segments.some((p,i)=>inside(p,x,z)&&Math.abs(h-floorAt(x,z,i))<.32)
}
export const lasipalatsiFStreetSight=(p:Point)=>local(p)[0]>run-1.6
export function lasipalatsiFTerrainCut(x?:number,z?:number,size=0){
  // The cut hugs one narrow public stair, not the paving between F and the
  // separate emergency tower, nor any track or tram stop.
  if(x!==undefined&&z!==undefined&&(x>top[0]+6.8||x+size<top[0]-2||z>top[2]+7.8||z+size<top[2]-2))return ''
  return `{vec2 f=worldPos.xz-vec2(${foot[0]},${foot[2]});float m=dot(f,vec2(${tx},${tz}));float w=dot(f,vec2(${-tz},${tx}));if(m>${terrainStart}&&m<${run-.016}&&abs(w)<${half})discard;}`
}
const interpolate=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
// D is the mapped west arm of this junction, not a second F–S corridor.
// An actual attached branch may open exactly these two wall ends.
export const lasipalatsiDSeam=[
  interpolate(segments[0][3],segments[0][2],.58),segments[0][2],
  interpolate(segments[1][3],segments[1][2],.29),
] as const

export const lasipalatsiGHSeam=[
  interpolate(segments[1][3],segments[1][2],.68),segments[1][2],
  interpolate(segments[2][3],segments[2][2],.093),
] as const

function jointFoot(seam:readonly Point[],x:number,z:number){
  for(let i=0;i<seam.length-1;i++){
    const a=seam[i],b=seam[i+1],u=b[0]-a[0],v=b[2]-a[2],l=Math.hypot(u,v)
    const s=((x-a[0])*u+(z-a[2])*v)/l
    if(s>=-.09&&s<=l+.09&&Math.abs((x-a[0])*v-(z-a[2])*u)/l<.28)
      return a[1]+(b[1]-a[1])*Math.max(0,Math.min(1,s/l))
  }
}
export const lasipalatsiDJoinFoot=(x:number,z:number)=>jointFoot(lasipalatsiDSeam,x,z)
export const lasipalatsiGHJoinFoot=(x:number,z:number)=>jointFoot(lasipalatsiGHSeam,x,z)
export function createLasipalatsiFAccess(openD=false,openGH=false){
  const group=new Group(),g=new Batch(p=>p),glass=new Batch(p=>p)
  group.name='Rautatientori · true F glass pavilion and western shared passage'
  const stone=0x9d8b7e,rail=0x8c9491,dark=0x2e3332,paving=0xbcb4a8,ceiling=0xa79d89,light=0xffefd3
  const plus=([x,y,z]:Point,h:number):Point=>[x,y+h,z]
  const wall=(a:Point,b:Point,h:number,base:number)=>{
    g.quad(plus(a,-.08),plus(b,-.08),plus(b,.22),plus(a,.22),0x6a5a51)
    g.quad(plus(a,.22),plus(b,.22),plus(b,h),plus(a,h),base,[.61,.68,.99,.94])
  }
  for(const [i,[a,b,c,d]] of segments.entries()){
    g.quad(a,b,c,d,paving)
    g.quad(plus(a,H),plus(b,H),plus(c,H),plus(d,H),ceiling)
    wall(a,b,H,stone)
    if(openD&&i===0)wall(lasipalatsiDSeam[0],d,H,0x776b60)
    else if(i===1&&(openD||openGH))wall(openGH?lasipalatsiGHSeam[0]:c,openD?lasipalatsiDSeam[2]:d,H,0x776b60)
    else if(openGH&&i===2)wall(c,lasipalatsiGHSeam[2],H,0x776b60)
    else wall(c,d,H,0x776b60)
    const n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/2.3)
    const at=(u:number,v:number,h:number):Point=>[a[0]*(1-u)*(1-v)+b[0]*u*(1-v)+c[0]*u*v+d[0]*(1-u)*v,
      a[1]*(1-u)*(1-v)+b[1]*u*(1-v)+c[1]*u*v+d[1]*(1-u)*v+h,
      a[2]*(1-u)*(1-v)+b[2]*u*(1-v)+c[2]*u*v+d[2]*(1-u)*v]
    for(let i=0;i<n;i++){
      const u=(i+.5)/n
      g.quad(at(u-.02,.13,H-.049),at(u+.02,.13,H-.049),at(u+.02,.87,H-.049),at(u-.02,.87,H-.049),light)
    }
  }
  const n=Math.ceil(rise/.173),step=run/n,tread=(s:number,y:number,width=half)=>[frame(s,y,-width),frame(s,y,width)] as const
  for(let j=0;j<n;j++){
    const s=j*step,t=(j+1)*step,y=rise*(j+1)/n,prev=rise*j/n
    const [a,b]=tread(s,y),[c,d]=tread(t,y),[x,z]=tread(s,prev)
    g.quad(a,c,d,b,0xa69687);g.quad(x,z,b,a,0x6f655e)
    const [e,f]=tread(s+.026,y+.0008)
    g.quad(plus(a,.0008),e,f,plus(b,.0008),dark)
  }
  const [a,b]=tread(run-.007,rise),[c,d]=tread(run+1.13,rise)
  g.quad(a,c,d,b,paving)
  for(const k of [-1,1]){
    const bay=canopyRear,d=k*half
    wall(frame(0,0,d),frame(bay,rise*bay/run,d),H,stone)
    // An angled parapet carries a slim steel handrail below the glass sides.
    g.quad(frame(bay,rise*bay/run-.12,d),frame(run,rise-.12,d),frame(run,rise+.31,d),
      frame(bay,rise+.31,d),stone)
    g.quad(frame(.04,.94,k*(half-.065)),frame(run,rise+.94,k*(half-.065)),frame(run,rise+1.002,k*(half-.065)),
      frame(.04,1.002,k*(half-.065)),rail)
    for(let i=0;i<4;i++){
      const a=bay+(run+.08-bay)*i/4,b=bay+(run+.08-bay)*(i+1)/4
      glass.quad(frame(a,rise+.34,d),frame(b,rise+.34,d),frame(b,rise+2.55,d),frame(a,rise+2.55,d),0x8da5a9)
      g.quad(frame(a,rise+.31,d),frame(a+.055,rise+.31,d),frame(a+.055,rise+2.61,d),frame(a,rise+2.61,d),dark)
    }
    // Closed outer leaf and steel stile flank one real aligned opening.
    glass.quad(frame(run-.032,rise+.16,k*.94),frame(run-.032,rise+.16,k*half),
      frame(run-.032,rise+2.43,k*half),frame(run-.032,rise+2.43,k*.94),0x869ea0)
    g.quad(frame(run-.039,rise+.01,k*.91),frame(run-.039,rise+.01,k*.965),frame(run-.039,rise+2.55,k*.965),
      frame(run-.039,rise+2.55,k*.91),rail)
  }
  const cap=canopyRear
  g.quad(frame(0,H,-half),frame(cap,rise*cap/run+H,-half),frame(cap,rise*cap/run+H,half),frame(0,H,half),ceiling)
  // The exact pavement intersects the descending enclosed ceiling just
  // beyond the rear pane. Cap that small pocket at the surveyed paver
  // height so the slot is not visible from the square or through the glass.
  const stoneY=6.897-foot[1]
  g.quad(frame(terrainStart-.013,stoneY,-half),frame(cap+.011,stoneY,-half),
    frame(cap+.011,stoneY,half),frame(terrainStart-.013,stoneY,half),0xa09c8f)
  glass.quad(frame(cap,rise+.34,-half),frame(cap,rise+.34,half),
    frame(cap,rise+2.55,half),frame(cap,rise+2.55,-half),0x8da5a9)
  for(const d of [-half,-half/3,half/3,half]){
    g.quad(frame(cap-.012,rise+.31,d-.022),frame(cap-.012,rise+.31,d+.022),
      frame(cap-.012,rise+2.60,d+.022),frame(cap-.012,rise+2.60,d-.022),dark)
  }
  g.quad(frame(cap-.013,rise+1.03,-half),frame(cap-.013,rise+1.03,half),
    frame(cap-.013,rise+1.074,half),frame(cap-.013,rise+1.074,-half),rail)

  g.quad(frame(cap,rise+2.62,-half-.12),frame(run+.18,rise+2.62,-half-.12),
    frame(run+.18,rise+2.62,half+.12),frame(cap,rise+2.62,half+.12),dark)
  g.quad(frame(run+.125,rise+2.28,-half-.11),frame(run+.125,rise+2.28,half+.11),
    frame(run+.125,rise+2.62,half+.11),frame(run+.125,rise+2.62,-half-.11),bandRed)
  let map:CanvasTexture|undefined,disposeSign:(()=>void)|undefined
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=640;c.height=76
    const p=c.getContext('2d')
    if(p){
      p.fillStyle=metroRed;p.fillRect(0,0,640,76);p.fillStyle='#315d8c';p.fillRect(557,0,83,76)
      p.fillStyle='#f8eed9';p.font='700 36px sans-serif';p.fillText('M',21,49);p.fillText('F',586,50)
      p.font='600 25px sans-serif';p.fillText('Rautatientori',89,34);p.font='500 18px sans-serif';p.fillText('Järnvägstorget',90,59)
      map=new CanvasTexture(c);map.colorSpace=SRGBColorSpace
      const sign=new Batch(p=>p,map)
      sign.quad(frame(run+.127,rise+2.305,half+.079),frame(run+.127,rise+2.305,-half-.079),
        frame(run+.127,rise+2.596,-half-.079),frame(run+.127,rise+2.596,half+.079),0xffffff)
      disposeSign=sign.finish(group)
    }
  }
  const dispose=[g.finish(group),glass.finish(group)]
  const mat=(group.children.at(-1) as Mesh).material as MeshBasicMaterial
  mat.transparent=true;mat.opacity=.27;mat.depthWrite=false
  const probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      const backup=(p:Point,x:number,z:number)=>{
        const d=openD?lasipalatsiDJoinFoot(x,z):undefined
        if(d!==undefined&&Math.abs(p[1]-d)<.15)return d
        const gh=openGH?lasipalatsiGHJoinFoot(x,z):undefined
        if(gh!==undefined&&Math.abs(p[1]-gh)<.15)return gh
        const h=sokosForumFoot(x,z)
        if(h!==undefined&&Math.abs(p[1]-h)<.18)return h
        const [u,,v]=local([x,p[1],z])
        if(u>=run+1.1&&u<=run+1.34&&Math.abs(v)<half&&Math.abs(p[1]-top[1])<.17)return top[1]-.004
      }
      return probe.contact(from,x,z,backup)
    },
    obstructed(from,to){return probe.body(from,to,false)},
  }
  return {group,contact,renderedFloor:probe.renderedFloor,
    dispose(){dispose.forEach(d=>d());disposeSign?.();map?.dispose();group.removeFromParent();group.clear()}}
}
