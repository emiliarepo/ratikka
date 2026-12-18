import {BufferGeometry,CanvasTexture,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {doors,itisWorld,streetY} from './layout.js'
import {derivedStreets,streetFaces,streetVerts} from './street-faces.js'
import {windowBatch} from './halls.js'

type Door='A'|'B'|'C'|'D'
type Face=[number,number,number,number]
type Q=[number,number]

export const itisVestibule={
  outer:{id:'n663817614',p:[112.567,15.186] as Q},
  join:{id:'n664811223',p:[112.55,20.1] as Q},
  hall:{id:doors.D.id,p:doors.D.at},
  // There is a lateral public mall connection here in real life.
  // This is its observed corner only, not a second selectable game exit.
  mall:{id:'w52087497',toward:[112.88,47.41] as Q},
}
export const streetTie={at:derivedStreets.A[0],packedY:10.493}
const colors=[0xa48676,0xa6a597,0x939390,0xb3ada1,0x8c8780]
const step=.075
const pitch=3.0
const bins=new Map<string,Face[]>()
const key=(x:number,z:number)=>Math.floor(x/pitch)+':'+Math.floor(z/pitch)
for(const tri of streetFaces){
  const [a,b,c]=tri.slice(0,3).map(i=>streetVerts[i])
  for(let x=Math.floor(Math.min(a[0],b[0],c[0])/pitch);x<=Math.floor(Math.max(a[0],b[0],c[0])/pitch);x++){
    for(let z=Math.floor(Math.min(a[2],b[2],c[2])/pitch);z<=Math.floor(Math.max(a[2],b[2],c[2])/pitch);z++){
      const tag=x+':'+z
      if(!bins.has(tag))bins.set(tag,[])
      bins.get(tag)!.push(tri)
    }
  }
}

function area(a:Point,b:Point,x:number,z:number){
  return (b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0])
}
function rawHeight(x:number,z:number){
  let y:number|undefined
  for(const [ia,ib,ic] of bins.get(key(x,z))??[]){
    const a=streetVerts[ia],b=streetVerts[ib],c=streetVerts[ic]
    const d=area(a,b,c[0],c[2])
    if(Math.abs(d)<1e-10)continue
    const u=area(b,c,x,z)/d,v=area(c,a,x,z)/d,w=1-u-v
    if(Math.min(u,v,w)<-1e-6)continue
    const h=u*a[1]+v*b[1]+w*c[1]
    if(y!==undefined&&Math.abs(y-h)>.005)return undefined
    y=h
  }
  return y
}

export function itisProofFoot([x,y,z]:Point,radius=.32) {
  if(![x,y,z,radius].every(Number.isFinite)||radius<0||radius>.6)return undefined
  const h=rawHeight(x,z)
  // Choose only an already reached layer. Never turn a rail-level or
  // uninitialized foot into a raised deck spawn.
  if(h===undefined||Math.abs(h-y)>.18)return
  for(let i=0;i<12&&radius>0;i++){
    const a=i*Math.PI/6,near=rawHeight(x+radius*Math.cos(a),z+radius*Math.sin(a))
    if(near===undefined||Math.abs(near-h)>.098)return
  }
  return h
}

export function advanceItisProof(from:Point,x:number,z:number):Point|undefined{
  const d=Math.hypot(x-from[0],z-from[2])
  let y=itisProofFoot(from)
  if(y===undefined||!Number.isFinite(d)||d>1.3)return
  const n=Math.max(1,Math.ceil(d/step))
  for(let i=1;i<=n;i++){
    const t=i/n,h=itisProofFoot([from[0]+(x-from[0])*t,y,from[2]+(z-from[2])*t])
    if(h===undefined||Math.abs(h-y)>Math.max(.00002,.19*d/n))return
    y=h
  }
  return [x,y,z]
}

export function itisStreetRoute(door:Door) {
  const way=derivedStreets[door].slice(0,-1).map(([x,z])=>[x,rawHeight(x,z)??Number.NaN,z] as Point)
  return way
}

function vestibuleSigns(group:Group,x:number,out:number,back:number){
  if(typeof document==='undefined')return ()=>{}
  const c=document.createElement('canvas')
  c.width=640;c.height=192
  const p=c.getContext('2d')!
  const labels=[
    ['M   Itäkeskus  ·  Östra centrum','D'],
    ['M   Metro / Tunnelbana','→'],
  ]
  for(const [i,[title,token]] of labels.entries()){
    p.fillStyle='#bd241b';p.fillRect(0,i*96,640,72)
    p.fillStyle='#fff3e1';p.fillRect(0,i*96+72,640,24)
    p.font='bold 34px system-ui';p.fillText(title,12,i*96+50,520)
    p.font='bold 45px system-ui';p.textAlign='right';p.fillText(token,619,i*96+53)
    p.textAlign='left'
  }
  const map=new CanvasTexture(c)
  map.colorSpace=SRGBColorSpace;map.anisotropy=4
  const b=new Batch(itisWorld,map)
  function front(z:number,min:number,max:number,y:number,i:number){
    // A player facing local +z sees decreasing x as screen-right.
    const bottom=1-(i+1)*.5
    b.quad([max,y,z],[min,y,z],[min,y+.31,z],[max,y+.31,z],
      0xffffff,undefined,1,.5,bottom)
  }
  front(out-.086,x-1.42,x+1.42,13.50,0)
  front(back-.085,x-1.45,x+1.45,13.49,1)
  const dispose=b.finish(group)
  return ()=>{dispose();map.dispose()}
}

function vestibuleShell(group:Group) {
  const b=new Batch(itisWorld),g=windowBatch()
  const z=itisVestibule.outer.p[1],x=itisVestibule.outer.p[0]
  const top=streetY+3.01,bottom=11.04,back=21.52
  const r=x+1.79,l=x-1.68
  const seenFromFront=x
  // Explicit street-side door, then a short turn at the mall junction.
  // Only the two confirmed apertures are walkable. Retain a visually
  // credible recessed mall reveal without exposing the unsupported interior.
  for(const k of [-1,1]){
    const a=seenFromFront+k*1.04,e=k<0?l:r
    g.add([a,bottom,z],[e,bottom,z],[e,top-.24,z],[a,top-.24,z],0x819eb0)
    b.box(a,bottom,z,.069,2.77,.08,0x454947)
    const w=seenFromFront+k*1.21
    b.box(w,bottom+.112,z+.032,.068,2.38,.053,0x767f77)
    b.box(seenFromFront+k*1.36,bottom+1.009,z+.038,.244,.041,.065,0x939e96)
  }
  b.box(x,bottom+2.42,z,r-l,.261,.122,0xb32c21)
  b.box(x,bottom+2.55,z-.056,2.93,.094,.035,0xffeee2)
  b.box((l+r)*.5,top-.16,(z+back)*.5,r-l,.151,back-z,0xafaaa0)
  b.box(r,bottom,(z+back)*.5,.115,top-bottom,back-z,0xb8b8b2)
  b.box(l,bottom,(z+18.45)*.5,.103,top-bottom,18.45-z,0xaaa79c)
  // Close the raised vestibule's below-sill sight gaps against the same
  // existing interior wall faces. Light striking the native ground six
  // metres below otherwise reads as turf inside both edges. These vertical
  // skirts add no walkable floor, touch neither glazing nor door leaves,
  // and stop with their own wall segments (before the real lobby turn).
  const skirt=(a:number,end:number)=>{
    b.quad([a,10.71,z],[a,10.71,end],[a,bottom,end],[a,bottom,z],0x77766b)
  }
  skirt(r-.115*.5,back)
  skirt(l+.103*.5,18.45)
  b.box((r+106.49)*.5,top-.16,20.04,r-106.49,.14,3.02,0xaeaaa0)
  for(const zz of [18.52,21.56]){
    const t=zz
    b.box((106.49+l)*.5,bottom,t,l-106.49,.075,.132,0x8f8b80)
    g.add([106.49,bottom+.075,t],[l,bottom+.075,t],[l,top-.24,t],[106.49,top-.24,t],0x8dabae)
    for(let w=106.74;w<l;w+=1.17)b.box(w,bottom+.061,t,.044,top-bottom-.23,.077,0x494b47)
  }
  // w52087497 continues ahead into Itis. Retain the glazed reveal instead
  // of inventing an interior or turning it into a second Metro doorway.
  // The actual Metro branch leaves to the viewer's right here (decreasing x).
  b.box((l+r)*.5,bottom+.07,back,r-l,.153,.143,0x7d7e76)
  g.add([l,bottom+.208,back],[r,bottom+.208,back],[r,top-.19,back],[l,top-.19,back],0x769199)
  for(const k of [-1,0,1])b.box(x+k*1.09,bottom+.17,back,.058,top-bottom-.27,.101,0x505751)
  b.box(x,bottom+2.45,back,r-l,.183,.123,0xdedacc)
  const a=b.finish(group),d=g.finish(group),signs=vestibuleSigns(group,x,z,back)
  return ()=>{a();d();signs()}
}

export function buildItisStreetProof(group:Group){
  const xyz:number[]=[],rgb:number[]=[]
  const color=new Color()
  for(const [a,b,c,tint] of streetFaces){
    color.setHex(colors[tint])
    for(const i of [a,b,c]){
      xyz.push(...itisWorld(streetVerts[i]))
      const [x,,z]=streetVerts[i],variation=.94+.082*Math.cos(x*13+z*2.7)**2
      rgb.push(color.r*variation,color.g*variation,color.b*variation)
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new Float32BufferAttribute(rgb,3))
  const mat=new MeshBasicMaterial({side:DoubleSide,vertexColors:true})
  const mesh=new Mesh(geo,mat)
  group.add(mesh)
  const vestibule=vestibuleShell(group)
  return ()=>{mesh.removeFromParent();geo.dispose();mat.dispose();vestibule()}
}

/** Reserved for an isolated layered Ground assay. This is intentionally not
 * registered by any app bootstrap or visible map/Continue entry point. */
export function itisProofSurface(){
  const yaw=-28.5*Math.PI/180,u=Math.cos(yaw),v=Math.sin(yaw)
  const object={surface(x:number,z:number,y:number){
    const dx=x-7300,dz=z+4488
    const h=itisProofFoot([u*dx+v*dz,y,-v*dx+u*dz])
    if(h===undefined)return null
    return {x,y:h,z,id:6,kind:'bridge',blocked:false,object,source:'itis-raised-proof'}
  }}
  return object
}
