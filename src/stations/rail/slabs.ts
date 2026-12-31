import {drawnPicture} from '../../render/drawn.js'
import {platformPaint} from '../../render/platform-light.js'
import {BufferAttribute,CanvasTexture,RepeatWrapping,SRGBColorSpace,Texture,type Group,type Mesh} from 'three'
import {laidIn,type Laid} from '../../render/gpu/paving.js'
import {type Batch,type Point} from '../../render/mesh.js'

/** Platform paving, wall tiles and painted boards stay legible along the platform. */
export function stationPrint(picture:HTMLCanvasElement|CanvasTexture,repeat=false){
  const map=picture instanceof CanvasTexture?picture:new CanvasTexture(picture)
  if(repeat)map.wrapS=map.wrapT=RepeatWrapping
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  return map
}

/** A repeating floor of stones, each two by one or `square`, with this many in a row. The tone gives each stone a grey level from its place. */
export function slabs(joint:string,tone:(i:number,j:number)=>number,bond=false,row=16,square=false){
  const w=512/row,h=square?w:w/2,down=square?row:row*2
  const map=stationPrint(drawnPicture(512,512,c=>{
    c.fillStyle=joint
    c.fillRect(0,0,512,512)
    let seed=7
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32
    for(let j=0;j<down;j++)for(let i=0;i<row;i++){
      const n=tone(i,j)+random()*23-14,x=i*w+(bond&&j%2?h:0)
      const colour=`rgb(${Math.round(n)},${Math.round(n*.955)},${Math.round(n*.89)})`
      const chip=random()*(w-5),nick=1+random()*3
      for(const at of x>512-w?[x,x-512]:[x]){
        const y=j*h
        c.fillStyle=colour
        c.fillRect(at+1,y+1,w-1,h-1)
        c.fillStyle='rgba(36,33,29,.36)'
        c.fillRect(at,y,w,1.3)
        c.fillRect(at,y,1.1,h)
        c.fillStyle='rgba(47,39,32,.16)'
        c.fillRect(at+1,y+1,w-1,1.6)
        c.fillRect(at+chip,y+1,nick,1.8)
        c.fillStyle='rgba(255,253,237,.43)'
        c.fillRect(at+1,y+h-1,w-1,1)
      }
    }
  }),true)
  map.userData.laid={across:row,down,bond} satisfies Laid
  return map
}

/** Lay a floor texture along a direction, one repeat for every `size` metres. */
export function layFloor({geometry,material}:Mesh,tx:number,tz:number,size:number){
  const laid=!(material instanceof Array)&&'map' in material&&material.map instanceof Texture?laidIn(material.map):undefined
  if(laid)laid.metres=size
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

/** Concrete slabs of 30 by 30 cm on platforms without paving of their own, in line with the longest side. Worn concrete gives back less than half of
 * the light. Nearly white, a platform at noon was one glaring sheet. */
export function plainFloor(floors:Batch,root:Group,islands:readonly {points:readonly Point[]}[]){
  if(!floors.i.length)return
  const map=slabs('#8d8982',(i,j)=>172+(i*5+j*3)%7*4,false,16,true),mat=platformPaint({map}),laid=floors.add(root,mat,'Laiturilaatat')
  let along:readonly [number,number]=[1,0],longest=0
  for(const {points} of islands)for(let i=1;i<points.length;i++){
    const x=points[i][0]-points[i-1][0],z=points[i][2]-points[i-1][2],l=Math.hypot(x,z)
    if(l>longest){longest=l;along=[x/l,z/l]}
  }
  if(laid)layFloor(laid,along[0],along[1],4.8)
  return ()=>{map.dispose();mat.dispose()}
}
