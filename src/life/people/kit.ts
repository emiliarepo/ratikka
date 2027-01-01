import {spreadOut} from '../../render/gpu/spread.js'
import * as THREE from 'three'
import {diffuseColor,output,materialEmissive,positionGeometry,varying} from 'three/tsl'
import {cloth,contactShade,dress} from '../../render/dress.js'
import {onPhone} from './aboard.js'
import {markHere,roaming,unlessTraced} from '../../render/optics/rooms.js'
import {holdsThin,Slim,slimmed} from '../../render/slim.js'
import {initialLevel} from '../../render/levels.js'
import {both,carGlass,carPaint} from '../../render/rainlight/lacquer.js'
import type {Glide} from './glide.js'
import type {Shape} from '../../render/gpu/lit.js'

export const pi = Math.PI
export const sides = [-1, 1]
export const V = THREE.Vector3
const fabric=cloth(varying(positionGeometry))
const white = 0xffffff
const up = new V(0, 1, 0)
const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V(), scale = new V()
const tmp = new THREE.Matrix4()
export function transform(parent:THREE.Matrix4|null, x=0,y=0,z=0, rx=0,ry=0,rz=0, sx=1,sy=1,sz=1, out=new THREE.Matrix4()) {
  if(rx===0&&ry===0&&rz===0){
    const te=out.elements
    if(parent){
      const pe=parent.elements
      const p0=pe[0],p1=pe[1],p2=pe[2],p4=pe[4],p5=pe[5],p6=pe[6],p8=pe[8],p9=pe[9],p10=pe[10]
      te[0]=p0*sx; te[1]=p1*sx; te[2]=p2*sx; te[3]=0
      te[4]=p4*sy; te[5]=p5*sy; te[6]=p6*sy; te[7]=0
      te[8]=p8*sz; te[9]=p9*sz; te[10]=p10*sz; te[11]=0
      te[12]=p0*x+p4*y+p8*z+pe[12]
      te[13]=p1*x+p5*y+p9*z+pe[13]
      te[14]=p2*x+p6*y+p10*z+pe[14]
      te[15]=1
    }else{
      te[0]=sx; te[1]=0; te[2]=0; te[3]=0
      te[4]=0; te[5]=sy; te[6]=0; te[7]=0
      te[8]=0; te[9]=0; te[10]=sz; te[11]=0
      te[12]=x; te[13]=y; te[14]=z; te[15]=1
    }
    return out
  }
  if(sx===1&&sy===1&&sz===1){
    const te=out.elements
    let r0:number,r1:number,r2:number,r4:number,r5:number,r6:number,r8:number,r9:number,r10:number
    if(ry===0&&rz===0){
      const c=Math.cos(rx),s=Math.sin(rx)
      r0=1;r1=0;r2=0; r4=0;r5=c;r6=s; r8=0;r9=-s;r10=c
    }else if(rx===0&&rz===0){
      const c=Math.cos(ry),s=Math.sin(ry)
      r0=c;r1=0;r2=-s; r4=0;r5=1;r6=0; r8=s;r9=0;r10=c
    }else if(rx===0&&ry===0){
      const c=Math.cos(rz),s=Math.sin(rz)
      r0=c;r1=s;r2=0; r4=-s;r5=c;r6=0; r8=0;r9=0;r10=1
    }else{
      // Default Three Euler XYZ rotation matrix
      const a=Math.cos(rx),b=Math.sin(rx),c=Math.cos(ry),d=Math.sin(ry),f=Math.cos(rz),g=Math.sin(rz)
      const ae=a*f,af=a*g,be=b*f,bf=b*g
      r0=c*f; r1=af+be*d; r2=bf-ae*d
      r4=-c*g; r5=ae-bf*d; r6=be+af*d
      r8=d; r9=-b*c; r10=a*c
    }
    if(parent){
      const pe=parent.elements
      const p0=pe[0],p1=pe[1],p2=pe[2],p4=pe[4],p5=pe[5],p6=pe[6],p8=pe[8],p9=pe[9],p10=pe[10]
      te[0]=p0*r0+p4*r1+p8*r2; te[1]=p1*r0+p5*r1+p9*r2; te[2]=p2*r0+p6*r1+p10*r2; te[3]=0
      te[4]=p0*r4+p4*r5+p8*r6; te[5]=p1*r4+p5*r5+p9*r6; te[6]=p2*r4+p6*r5+p10*r6; te[7]=0
      te[8]=p0*r8+p4*r9+p8*r10; te[9]=p1*r8+p5*r9+p9*r10; te[10]=p2*r8+p6*r9+p10*r10; te[11]=0
      te[12]=p0*x+p4*y+p8*z+pe[12]
      te[13]=p1*x+p5*y+p9*z+pe[13]
      te[14]=p2*x+p6*y+p10*z+pe[14]
      te[15]=1
    }else{
      te[0]=r0; te[1]=r1; te[2]=r2; te[3]=0
      te[4]=r4; te[5]=r5; te[6]=r6; te[7]=0
      te[8]=r8; te[9]=r9; te[10]=r10; te[11]=0
      te[12]=x; te[13]=y; te[14]=z; te[15]=1
    }
    return out
  }
  out.compose(p.set(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),scale.set(sx,sy,sz))
  return parent ? out.premultiply(parent) : out
}

// Horizontal elliptical sections [height, half width, half depth, depth offset].
export type Row=readonly [number,number,number,number?]
function loft(rows:readonly Row[], n:number) {
  const pos=[], idx=[]
  for (const [y,w,d,z=0] of rows) {
    const start=pos.length/3
    for(let i=0;i<n;i++) {
      const t=i*2*pi/n, a=start+i, b=start+(i+1)%n
      pos.push(w*Math.sin(t),y,z+d*Math.cos(t))
      if(start) idx.push(a-n,b-n,a,b-n,b,a)
    }
  }
  const end=pos.length/3-n
  for(let i=1;i<n-1;i++) idx.push(0,i+1,i,end,end+i,end+i+1)
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// Bake the rigid details once, retaining vertex colours for trim and shading.
export type ShapeKit={box:Solid,ball:Solid,rod:(c:Color,a:THREE.Vector3,b:THREE.Vector3,r:number,r2?:number,n?:number)=>void,tube:(c:Color,x:number,y:number,z:number,r:number,t:number,n?:number,arc?:number,offset?:number)=>THREE.BufferGeometry,add:Add,loft:(c:Color,rows:readonly Row[],n?:number,...args:Pose)=>THREE.BufferGeometry}
type Builder=(kit:ShapeKit)=>void
type Color=THREE.ColorRepresentation|undefined
type Pose=[x?:number,y?:number,z?:number,rx?:number,ry?:number,rz?:number]
type Solid=(c:Color,x:number,y:number,z:number,w:number,h:number,d:number,...rot:[rx?:number,ry?:number,rz?:number])=>THREE.BufferGeometry
type Add=(g:THREE.BufferGeometry,c?:Color,...pose:Pose)=>THREE.BufferGeometry
/** With `slim`, rods hold a line that a picture can show, such as the spokes of a wheel. */
export function shape(build:Builder,slim?:Slim) {
  const parts:THREE.BufferGeometry[]=[],rods:{part:number;a:THREE.Vector3;b:THREE.Vector3}[]=[]
  // Without a colour, a coloured geometry keeps its own.
  function add(g:THREE.BufferGeometry,c?:Color,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    if(!g.index) throw new Error('Expected indexed geometry')
    g.deleteAttribute('uv')
    g.applyMatrix4(transform(null,x,y,z,rx,ry,rz))
    if(c!==undefined||!g.hasAttribute('color')){
      const color=new THREE.Color(c??white), rgb=new Float32Array(g.attributes.position.count*3)
      for(let i=0;i<rgb.length;i+=3) color.toArray(rgb,i)
      g.setAttribute('color',new THREE.BufferAttribute(rgb,3))
    }
    parts.push(g)
    return g
  }
  const box:Solid=(c,x,y,z,w,h,d,...rot)=>add(new THREE.BoxGeometry(w,h,d),c,x,y,z,...rot)
  const ball:Solid=(c,x,y,z,w,h,d,...rot)=>add(new THREE.SphereGeometry(1,8,5).scale(w,h,d),c,x,y,z,...rot)
  const rod=(c:Color,a:THREE.Vector3,b:THREE.Vector3,r:number,r2=r,n=8)=>{
    const dir=new V().subVectors(b,a), m=a.clone().lerp(b,.5)
    if(slim)rods.push({part:parts.length,a:a.clone(),b:b.clone()})
    add(new THREE.CylinderGeometry(r2,r,dir.length(),n).applyQuaternion(q.setFromUnitVectors(up,dir.normalize())),c,m.x,m.y,m.z)
  }
  const tube=(c:Color,x:number,y:number,z:number,r:number,t:number,n=24,arc=2*pi,offset=0)=>add(new THREE.TorusGeometry(r,t,5,n,arc),c,x,y,z,offset,pi/2)
  build({box,ball,rod,tube,add,loft:(c,rows,n=12,...args)=>add(loft(rows,n),c,...args)})
  const merged=new THREE.BufferGeometry(), indices=[]
  for(const name of ['position','normal','color']) {
    const values=new Float32Array(parts.reduce((n,g)=>n+g.attributes[name].array.length,0))
    let offset=0
    for(const g of parts) {
      values.set(g.attributes[name].array,offset)
      if(name==='position') {
        const index=g.getIndex()
        if(!index)throw new Error('Expected indexed geometry')
        for(const i of index.array) indices.push(i+offset/3)
      }
      offset+=g.attributes[name].array.length
    }
    merged.setAttribute(name,new THREE.BufferAttribute(values,3))
  }
  merged.setIndex(indices)
  if(!slim)return merged
  const starts=[0]
  for(const g of parts)starts.push(starts.at(-1)!+g.attributes.position.count)
  for(const {part,a,b} of rods)slim.note(merged.attributes.position.array,starts[part],starts[part+1],a.toArray(),b.toArray())
  return slimmed(merged,slim.corners(starts.at(-1)!))
}

export type Part=ReturnType<typeof batches>['part']
export type Instance=ReturnType<Part>
/** The second half of a step for every instance that has one. */
export function glideInstances(mesh:THREE.InstancedMesh,owners:readonly number[],glide:Glide){
  const {instanceMatrix:a,count}=mesh
  let moved=false
  for(let i=0;i<count;i++)if(owners[i]>=0){
    glide.move(a.array,i*16,owners[i])
    moved=true
  }
  if(!moved)return
  a.clearUpdateRanges()
  a.addUpdateRange(0,count*16)
  a.needsUpdate=true
}

/** With `light`, the materials take the lamplight of the street too. With `open`,
 * under the sky, paint and glass reflect it. */
export function batches(group:THREE.Group,glide?:Glide,light:Shape|undefined=initialLevel.compact?onPhone:undefined,open=false) {
  const all:{reset():void;flush():void;step():void;setShadows(on:boolean):void;dispose():void}[]=[], color=new THREE.Color()
  let shadows=true
  const marked=initialLevel.passes===3?{outputNode:markHere(output,output.a)}:{}
  const materials={
    // Lamps around people light each colour as it is, like the seats and walls of a saloon.
    shade:contactShade(),
    cloth:dress(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9}),{...fabric,...marked,emissiveNode:unlessTraced<'vec3'>(materialEmissive).mul(diffuseColor.rgb)},roaming(light)),
    paint:dress(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.36}),{...marked},roaming(open?both(light,carPaint):light)),
    glass:dress(new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.66,depthWrite:false,roughness:.16}),{},open?carGlass:undefined),
    lamp:new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  }
  function part(count:number,build:Builder,material:keyof typeof materials='cloth') {
    const geo=shape(build,holdsThin()?new Slim():undefined)
    // Keep floor effects separate from the cast and props used for poses and clearance.
    const parent=material==='shade'?new THREE.Group():group
    if(parent!==group){
      parent.name='Foot shadows'
      group.add(parent)
    }
    let mesh:THREE.InstancedMesh
    const owners:number[]=[]
    function allocate(size:number) {
      const next=new THREE.InstancedMesh(geo,materials[material],size)
      next.count=0
      next.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      next.setColorAt(0,color)
      next.instanceColor?.setUsage(THREE.DynamicDrawUsage)
      next.frustumCulled=false
      spreadOut(next,1)
      next.matrixAutoUpdate=false
      next.castShadow=shadows&&(material==='cloth'||material==='paint')
      next.receiveShadow=material!=='lamp'&&material!=='shade'
      if(mesh) {
        next.instanceMatrix.array.set(mesh.instanceMatrix.array)
        if(next.instanceColor&&mesh.instanceColor)next.instanceColor.array.set(mesh.instanceColor.array)
        next.count=mesh.count
        parent.remove(mesh)
        mesh.dispose()
      }
      parent.add(next)
      mesh=next
    }
    allocate(count)
    all.push({
      reset(){mesh.count=0},
      flush(){
        mesh.visible=mesh.count>0
        if(parent!==group)parent.visible=mesh.visible
        if(mesh.visible) for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
          if(!a)continue
          a.clearUpdateRanges()
          a.addUpdateRange(0,mesh.count*a.itemSize)
          a.needsUpdate=true
        }
      },
      step(){if(glide)glideInstances(mesh,owners,glide)},
      setShadows(on:boolean){mesh.castShadow=on&&(material==='cloth'||material==='paint')},
      dispose(){mesh.dispose();geo.dispose()}
    })
    return (base:THREE.Matrix4,tint:Color=white,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{
      if(mesh.count===mesh.instanceMatrix.count) allocate(mesh.count*2)
      owners[mesh.count]=glide?.slot??-1
      mesh.setMatrixAt(mesh.count,transform(base,x,y,z,rx,ry,rz,sx,sy,sz,tmp))
      mesh.setColorAt(mesh.count++,color.set(tint))
    }
  }
  return {part,reset(){for(const b of all)b.reset()},flush(){for(const b of all)b.flush()},
    step(){for(const b of all)b.step()},
    setShadows(on:boolean){shadows=on;for(const b of all)b.setShadows(on)},
    dispose(){for(const b of all)b.dispose();for(const m of Object.values(materials))m.dispose();group.clear()},materials}
}

export function seed(id:number) {
  let x=Math.imul(id ^ (id>>>16),0x45d9f3b)
  x=Math.imul(x ^ (x>>>16),0x45d9f3b)
  return (x ^ (x>>>16))>>>0
}
