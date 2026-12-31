import {complete,type Work} from '../core/works.js'
import {chill} from './cold.js'
import {initialLevel} from './levels.js'
import {BackSide, Box3, Color, DoubleSide, FrontSide, Sphere, BufferAttribute, DataUtils, Float16BufferAttribute, Mesh, MeshBasicMaterial, MeshLambertMaterial, type InstancedMesh, type Object3D, type BufferGeometry,InterleavedBuffer, InterleavedBufferAttribute, StaticDrawUsage} from 'three'

// Static scenery only, before first render. Pack signed unit normals and
// linear colour together in one 16-byte stride. WebGPU has no format of three
// 16-bit values, so each has a spare fourth. Never quantise positions,
// UVs, procedural IDs, HDR tints or data that can be animated in place.
/** Shapes under `least` corners stay as they are. Where many shapes share a shader, pack them all: another format needs
 * another shader. */
export function packSurface(geometry:BufferGeometry,least=1024){
  const {normal,color}=geometry.attributes
  if(!normal||!color||normal.count<least||normal.count!==color.count)return
  for(const a of [normal,color]){
    if(a instanceof InterleavedBufferAttribute||a.itemSize!==3||a.usage!==StaticDrawUsage||a.normalized||
      !(a.array instanceof Float32Array))return
  }
  const n=normal.array,c=color.array
  const values=new Int16Array(normal.count*8)
  for(let i=0,j=0;i<n.length;i+=3,j+=8){
    for(let k=0;k<3;k++){
      const v=n[i+k],t=c[i+k]
      // A unit normal can be a rounding error longer than one.
      if(!(Math.abs(v)<=1.00001&&t>=0&&t<=1))return
      values[j+k]=Math.round(Math.max(-1,Math.min(1,v))*32767)
      values[j+4+k]=Math.round(t*32767)
    }
  }
  const buffer=new InterleavedBuffer(values,8)
  geometry.setAttribute('normal',new InterleavedBufferAttribute(buffer,3,0,true))
  geometry.setAttribute('color',new InterleavedBufferAttribute(buffer,3,4,true))
  const {plot}=geometry.attributes
  if(!plot)return
  for(let i=0;i<plot.count;i++)values[i*8+3]=plot.getX(i)
  geometry.setAttribute('plot',new InterleavedBufferAttribute(buffer,2,2,true))
}

/** Give what a phone draws of a building or a bridge the same few shaders, since each costs a first ride 0.2 s. Another
 * format of a corner needs another shader, so lit pieces are packed whatever their size. Unlit ones have no use for
 * normals and stay as they are, but one of a single colour gets white corners, like those with colours of their own. */
export function packPiece({geometry,material}:Mesh){
  const unlit=[material].flat().filter(m=>m instanceof MeshBasicMaterial)
  if(!unlit.length)return packSurface(geometry,0)
  const {position,color}=geometry.attributes
  if(color||material instanceof Array||!unlit.every(m=>!m.map&&!m.vertexColors&&!m.transparent))return
  geometry.setAttribute('color',new BufferAttribute(new Float32Array(position.count*3).fill(1),3))
  for(const m of unlit)m.vertexColors=true
}

/** Packs a piece as it is made, if this is a phone. */
export function plainPiece<M extends Mesh|null|undefined>(mesh:M){
  if(mesh&&initialLevel.compact)packPiece(mesh)
  return mesh
}

const white=new Color(1,1,1)
/** The same for what is drawn many times at once: white corners, both sides and a colour for each copy, like the city bikes.
 * What was drawn from one side only still casts its shadow with the other. */
export function packCopies(mesh:InstancedMesh){
  const {geometry,material}=mesh
  if(!(material instanceof MeshLambertMaterial)||material.map||material.transparent)return
  if(!geometry.attributes.color)geometry.setAttribute('color',new BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(1),3))
  if(!mesh.instanceColor)for(let i=0;i<mesh.count;i++)mesh.setColorAt(i,white)
  if(material.side===FrontSide)material.shadowSide??=BackSide
  material.vertexColors=true
  material.side=DoubleSide
}

// Share repeated vertices of flat-shaded scenery. Every float of every
// attribute must match, so creases, facade bays and procedural IDs survive. This
// overwrites the source arrays. Call it on fresh geometry only.
export function shareVertices(geometry:BufferGeometry){
  const attributes=Object.entries(geometry.attributes),count=attributes[0]?.[1].count??0
  if(geometry.index||count<3)return
  const words:{name:string;size:number;normalized:boolean;data:Uint32Array}[]=[]
  for(const [name,a] of attributes){
    if(a instanceof InterleavedBufferAttribute||a.usage!==StaticDrawUsage||a.count!==count||!(a.array instanceof Float32Array))return
    words.push({name,size:a.itemSize,normalized:a.normalized,data:new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length)})
  }
  const index=count>65535?new Uint32Array(count):new Uint16Array(count)
  const mask=2**Math.ceil(Math.log2(count*2))-1,table=new Uint32Array(mask+1)
  let used=0
  for(let i=0;i<count;i++){
    let hash=0
    for(const {size,data} of words)for(let j=i*size,end=j+size;j<end;j++)hash=Math.imul(hash^data[j],0x9e3779b1)^hash>>>15
    let slot=(hash^hash>>>16)&mask
    for(;table[slot];slot=slot+1&mask){
      const other=table[slot]-1
      let same=true
      for(const {size,data} of words){
        for(let j=0;j<size;j++)if(data[i*size+j]!==data[other*size+j]){same=false;break}
        if(!same)break
      }
      if(same)break
    }
    if(!table[slot]){
      // Kept vertices move down in place, never past the one being read.
      for(const {size,data} of words)for(let j=0;j<size;j++)data[used*size+j]=data[i*size+j]
      table[slot]=++used
    }
    index[i]=table[slot]-1
  }
  for(const {name,size,normalized,data} of words)
    geometry.setAttribute(name,new BufferAttribute(new Float32Array(data.slice(0,used*size).buffer),size,normalized))
  geometry.setIndex(new BufferAttribute(index,1))
}

// Baked station lighting can exceed white. Keep the range and leave
// positions, collision indices, UVs and animated attributes alone.
export function packStationLighting(root:Object3D){
  root.traverse(o=>{
    if(!(o instanceof Mesh)||!(o.material instanceof MeshBasicMaterial))return
    const geometry:BufferGeometry=o.geometry
    const color=geometry.attributes.color
    if(!color||color instanceof InterleavedBufferAttribute||color.itemSize!==3||
      color.normalized||color.usage!==StaticDrawUsage||
      !(color.array instanceof Float32Array))return
    const values=color.array
    // A browser without halves keeps the numbers it has.
    if(typeof Float16Array==='undefined')return
    // WebGPU has no format for three halves, so an alpha of one comes along.
    const halves=new Uint16Array(color.count*4),half=DataUtils.toHalfFloat
    for(let i=0,j=0;i<values.length;i+=3,j+=4){
      const r=values[i],g=values[i+1],b=values[i+2]
      if(!(Math.max(Math.abs(r),Math.abs(g),Math.abs(b))<=65504))return
      halves[j]=half(r);halves[j+1]=half(g);halves[j+2]=half(b);halves[j+3]=half(1)
    }
    const packed=new Float16BufferAttribute(halves.buffer,4)
    geometry.setAttribute('color',packed)
    chill(packed)
  })
}

// Called only on fresh panel geometry, before its arrays escape the builder.
export function storeStationPanels(geometry:BufferGeometry){
  complete(storingPanels(geometry))
}

/** One attribute at a time. */
export function* storingPanels(geometry:BufferGeometry):Work{
  const position=geometry.attributes.position
  if(!position||position.count*12<8192)return
  // Frustum tests must not wake a distant room.
  // Three finds the same box again inside computeBoundingSphere. Reuse its
  // centre and measure to the farthest vertex, keeping the tight sphere.
  if(position instanceof BufferAttribute&&position.itemSize===3&&!position.normalized&&
     position.array instanceof Float32Array&&!geometry.morphAttributes.position){
    const xyz=position.array
    const box=geometry.boundingBox??=new Box3(),sphere=geometry.boundingSphere??=new Sphere()
    box.setFromArray(xyz)
    box.getCenter(sphere.center)
    yield
    const {x,y,z}=sphere.center
    let far=0
    for(let i=0;i<xyz.length;i+=3){
      const dx=xyz[i]-x,dy=xyz[i+1]-y,dz=xyz[i+2]-z
      far=Math.max(far,dx*dx+dy*dy+dz*dz)
    }
    sphere.radius=Math.sqrt(far)
  }else{
    geometry.computeBoundingSphere()
    yield
    geometry.computeBoundingBox()
  }
  for(const attr of [position,geometry.index,geometry.attributes.uv]){
    yield
    if(attr&&!(attr instanceof InterleavedBufferAttribute)&&attr.usage===StaticDrawUsage)chill(attr,attr===geometry.index)
  }
}
