import {Float16BufferAttribute, Mesh, MeshBasicMaterial, type Object3D, type BufferGeometry,InterleavedBuffer, InterleavedBufferAttribute, StaticDrawUsage} from 'three'

// Static scenery only, before first render. Pack signed unit normals and
// linear colour together in one 12-byte stride. Never quantise positions,
// UVs, procedural IDs, HDR tints or data that can be animated in place.
export function packSurface(geometry:BufferGeometry){
  const {normal,color}=geometry.attributes
  if(!normal||!color||normal.count<1024||normal.count!==color.count)return
  for(const a of [normal,color]){
    if(a instanceof InterleavedBufferAttribute||a.itemSize!==3||a.usage!==StaticDrawUsage||a.normalized||
      !(a.array instanceof Float32Array))return
  }
  const n=normal.array,c=color.array
  const values=new Int16Array(n.length*2)
  for(let i=0,j=0;i<n.length;i+=3,j+=6){
    for(let k=0;k<3;k++){
      const v=n[i+k],t=c[i+k]
      if(!(v>=-1&&v<=1&&t>=0&&t<=1))return
      values[j+k]=Math.round(v*32767)
      values[j+3+k]=Math.round(t*32767)
    }
  }
  const buffer=new InterleavedBuffer(values,6)
  geometry.setAttribute('normal',new InterleavedBufferAttribute(buffer,3,0,true))
  geometry.setAttribute('color',new InterleavedBufferAttribute(buffer,3,3,true))
}

// Baked station lighting can exceed white. Keep the range and leave
// positions, collision indices, UVs and animated attributes alone.
export function packStationLighting(root:Object3D){
  root.traverse(o=>{
    if(!(o instanceof Mesh)||!(o.material instanceof MeshBasicMaterial))return
    const geometry:BufferGeometry=o.geometry
    const color=geometry.attributes.color
    if(!color||color instanceof InterleavedBufferAttribute||color.itemSize!==3||
      color.count<512||color.normalized||color.usage!==StaticDrawUsage||
      !(color.array instanceof Float32Array))return
    const values=color.array
    const packed=new Float16BufferAttribute(values.length,3)
    for(let i=0;i<values.length;i+=3){
      const r=values[i],g=values[i+1],b=values[i+2]
      if(!(Math.max(Math.abs(r),Math.abs(g),Math.abs(b))<=65504))return
      packed.setXYZ(i/3,r,g,b)
    }
    geometry.setAttribute('color',packed)
  })
}
