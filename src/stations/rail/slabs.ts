import {BufferAttribute,CanvasTexture,LinearMipmapLinearFilter,RepeatWrapping,SRGBColorSpace,type Mesh} from 'three'

/** A repeating floor of stones, each two by one, with this many in a row. The tone gives each stone a grey level from its place. */
export function slabs(joint:string,tone:(i:number,j:number)=>number,bond=false,row=16){
  const w=512/row,h=w/2
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d')
  if(!c)throw Error('Station floors require a 2D canvas context')
  c.fillStyle=joint
  c.fillRect(0,0,512,512)
  let seed=7
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32
  for(let j=0;j<row*2;j++)for(let i=0;i<row;i++){
    const n=tone(i,j)+random()*12-6,x=i*w+(bond&&j%2?h:0)
    c.fillStyle=`rgb(${Math.round(n)},${Math.round(n*.955)},${Math.round(n*.89)})`
    for(const at of x>512-w?[x,x-512]:[x])c.fillRect(at+1,j*h+1,w-1,h-1)
  }
  const map=new CanvasTexture(canvas)
  map.wrapS=map.wrapT=RepeatWrapping
  map.minFilter=LinearMipmapLinearFilter
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  return map
}

/** Lay a floor texture along a direction, one repeat for every `size` metres. */
export function layFloor({geometry}:Mesh,tx:number,tz:number,size:number){
  const at=geometry.attributes.position,uv=new Float32Array(at.count*2)
  // Start near the floor, because far from the city's origin the texture would tremble.
  const x0=at.getX(0),z0=at.getZ(0)
  for(let i=0;i<at.count;i++){
    const x=at.getX(i)-x0,z=at.getZ(i)-z0
    uv[i*2]=(z*tx-x*tz)/size
    uv[i*2+1]=(x*tx+z*tz)/size
  }
  geometry.setAttribute('uv',new BufferAttribute(uv,2))
}
