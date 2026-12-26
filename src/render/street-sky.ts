import {DataTexture,LinearFilter} from 'three'
import {abs,dot,float,max,mix,smoothstep,texture,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {pair} from './gpu/nodes.js'
import type {SkyUniforms} from './weather.js'

export interface Block {
  tile:{x:number;z:number;h:Int16Array;plants:readonly (readonly [x:number,y:number,z:number,height:number,...unknown[]])[]}
  house?:{userData:{skyline?:Float32Array}}|null
}
type V3=Node<'vec3'>
// Four metres to a sample, matching the roof raster. Twelve extra cells
// on each side let the last street see houses beyond the light map.
const SIZE=96,PAD=12,SIDE=SIZE+2*PAD
const rays=Array.from({length:8},(_,i)=>{
  const x=Math.round(Math.cos(i*Math.PI/4)),z=Math.round(Math.sin(i*Math.PI/4))
  return [1,2,3,5,8,12].map(d=>({offset:d*(x+z*SIDE),square:16*d*d*(x*x+z*z)}))
})

/** Fraction of the sky cut off by the highest roof angle along each ray.
 * The projected area of a band up to elevation a is sin²(a). */
function obstruction(roofs:Float32Array,at:number,y:number){
  let sum=0
  for(const ray of rays){
    let peak=0
    for(const {offset,square} of ray){
      const h=roofs[at+offset]-y
      if(h>0)peak=Math.max(peak,h*h/(h*h+square))
    }
    sum+=peak
  }
  return sum/rays.length
}

export function streetSky(){
  const pixels=new Uint8Array(SIZE*SIZE*4),map=new DataTexture(pixels,SIZE,SIZE)
  map.magFilter=map.minFilter=LinearFilter
  map.needsUpdate=true
  const centre=pair(1e6,1e6),ground=new Float32Array(SIDE*SIDE),roof=new Float32Array(SIDE*SIDE)
  const canopy=new Float32Array(SIDE*SIDE),source=new Map<string,Block>()
  const pending=new Uint8Array(pixels.length)
  let cx=Infinity,cz=Infinity,row=SIZE,seen=-1
  function update(active:ReadonlyMap<string,Block>,eye:{x:number;z:number},version:number){
    const x=Math.round(eye.x/64)*64,z=Math.round(eye.z/64)*64
    const moved=x!==cx||z!==cz
    if(moved||row===SIZE){
      if(!moved&&seen===version)return
      seen=version
      let changed=moved,count=0
      for(const [key,block] of active){
        if(Math.abs(block.tile.x+96-x)>=SIDE*2+96||Math.abs(block.tile.z+96-z)>=SIDE*2+96)continue
        count++
        if(source.get(key)!==block)changed=true
      }
      if(!changed&&count===source.size)return
      cx=x;cz=z;row=0
      source.clear()
      roof.fill(-99);ground.fill(0);canopy.fill(0)
      for(const [key,block] of active){
        const {tile,house}=block,west=(tile.x-x)/4+SIDE/2,north=(tile.z-z)/4+SIDE/2
        if(west<=-48||north<=-48||west>=SIDE||north>=SIDE)continue
        source.set(key,block)
        const skyline=house?.userData.skyline
        for(let j=Math.max(0,-north);j<48&&j+north<SIDE;j++)for(let i=Math.max(0,-west);i<48&&i+west<SIDE;i++){
          const at=(j+north)*SIDE+i+west
          ground[at]=tile.h[(4*j+2)*193+4*i+2]*.01
          roof[at]=skyline?.[48*j+i]??-99
        }
        for(const [u,,v,h] of tile.plants){
          if(h<4)continue
          const a=Math.floor((u-x)/4)+SIDE/2,b=Math.floor((v-z)/4)+SIDE/2
          if(a<0||b<0||a>=SIDE||b>=SIDE)continue
          canopy[b*SIDE+a]=Math.max(canopy[b*SIDE+a],Math.min(1,h/13))
        }
      }
    }
    // Spread a rebuild over frames. Publish only complete maps.
    const end=Math.min(SIZE,row+12)
    for(;row<end;row++)for(let i=0;i<SIZE;i++){
      const at=(row+PAD)*SIDE+i+PAD,y=ground[at],o=(row*SIZE+i)*4
      pending[o]=255*obstruction(roof,at,y)
      pending[o+1]=255*obstruction(roof,at,y+14)
      pending[o+2]=Math.min(255,Math.max(0,2*y+64))
      pending[o+3]=255*canopy[at]
    }
    if(row===SIZE){
      // Soften the steps where a diagonal wall cuts a four-metre cell.
      pixels.set(pending)
      const stride=SIZE*4
      for(let j=1;j<SIZE-1;j++)for(let i=1;i<SIZE-1;i++){
        const at=j*stride+i*4
        for(let c=at;c<at+2;c++)pixels[c]=(pending[c]*4+pending[c-4]+pending[c+4]+pending[c-stride]+pending[c+stride])/8
      }
      centre.value.set(cx,cz)
      map.needsUpdate=true
    }
  }
  return {map,centre,update}
}

/** Change only skylight. Direct sun, lit windows and street lamps keep their colour. */
export function streetFill(u:SkyUniforms,p:V3,normal?:V3){
  if(!u.streetSky.value)return vec3(1)
  const {map,centre}=u.streetSky.value
  const d=(normal?p.xz.add(normal.xz.mul(4.5)):p.xz).sub(centre).toVar()
  const t=texture(map,d.div(SIZE*4).add(.5)).level(float(0)).toVar()
  const height=max(0,p.y.sub(t.b.mul(127.5).sub(32))).toVar()
  const lower=smoothstep(1,14,height).oneMinus().toVar()
  const blocked=mix(t.g.mul(smoothstep(14,29,height).oneMinus()),t.r,lower).add(t.a.mul(.49).mul(lower)).clamp(0,1).toVar()
  const reach=smoothstep(116,188,max(abs(d.x),abs(d.y))).oneMinus().mul(smoothstep(-.06,.14,u.sunDir.y))
  // Upper storeys see the bright part of the sky. Near the pavement
  // a sun-facing wall across the street returns a warmer band of light.
  const open=normal?vec3(1.76,1.82,1.93):vec3(1.34,1.31,1.28)
  const shade=mix(open,vec3(.37,.415,.51),smoothstep(.06,.57,blocked))
  const across=normal?dot(normal,u.sunDir).negate().clamp(0,1):float(.16)
  const bounce=across.mul(u.sunBright).mul(lower).mul(smoothstep(.15,.43,blocked)).mul(smoothstep(.63,.9,blocked).oneMinus())
  return mix(vec3(1),shade.add(vec3(1.08,.54,.16).mul(bounce)),reach)
}
