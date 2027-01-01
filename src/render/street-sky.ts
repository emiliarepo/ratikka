import {DataTexture,LinearFilter} from 'three'
import {If,abs,cameraPosition,dot,float,luminance,max,mix,smoothstep,texture,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {pair} from './gpu/nodes.js'
import type {SkyUniforms} from './weather.js'

export interface Block {
  tile:{x:number;z:number;h:Int16Array;plants:readonly (readonly [x:number,y:number,z:number,height:number,...unknown[]])[]}
  lights?:readonly (readonly [number,number,number,...unknown[]])[]
  house?:{userData:{skyline?:Float32Array;walls?:Uint8Array;planes?:Uint8Array}}|null
}
type V3=Node<'vec3'>
/** The height of the sun below which the sky counts for nothing beside the lamps. */
const DUSK=-.06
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
  // Three equal strips share a binding. Wall paint and top, filtered sky
  // visibility, then wall planes. Publish all three at the same origin.
  const strip=SIZE*SIZE*4,data=new Uint8Array(strip*3),map=new DataTexture(data,SIZE,SIZE*3)
  const pixels=data.subarray(strip,strip*2),fronts=new Uint8Array(strip),planes=new Uint8Array(strip)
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
      roof.fill(-99);ground.fill(0);canopy.fill(0);fronts.fill(0);planes.fill(0)
      for(const [key,block] of active){
        const {tile,house}=block,west=(tile.x-x)/4+SIDE/2,north=(tile.z-z)/4+SIDE/2
        if(west<=-48||north<=-48||west>=SIDE||north>=SIDE)continue
        source.set(key,block)
        const {skyline,walls,planes:facets}=house?.userData??{}
        for(let j=Math.max(0,-north);j<48&&j+north<SIDE;j++)for(let i=Math.max(0,-west);i<48&&i+west<SIDE;i++){
          const at=(j+north)*SIDE+i+west
          ground[at]=tile.h[(4*j+2)*193+4*i+2]*.01
          roof[at]=skyline?.[48*j+i]??-99
          const a=i+west-PAD,b=j+north-PAD,k=(48*j+i)*4
          if(walls&&facets&&facets[k+3]&&a>=0&&b>=0&&a<SIZE&&b<SIZE){
            const o=(b*SIZE+a)*4
            for(let c=0;c<3;c++){fronts[o+c]=walls[k+c];planes[o+c]=facets[k+c]}
            fronts[o+3]=facets[k+3]
            planes[o+3]=Math.max(0,Math.min(255,32+2*ground[at]))
          }
        }
        // Open cells may contain one tree or lamp. Keep its actual
        // position inside the square, so the trunk stays put in motion.
        function mark(u:number,y:number,v:number,h:number){
          const a=(u-x)/4+SIZE/2,b=(v-z)/4+SIZE/2
          if(a<0||b<0||a>=SIZE||b>=SIZE)return
          const o=(Math.floor(b)*SIZE+Math.floor(a))*4
          if(fronts[o+3]&&fronts[o+3]!==254)return
          fronts[o]=(a%1)*255;fronts[o+1]=(b%1)*255
          fronts[o+2]=Math.max(0,Math.min(255,32+2*y))
          fronts[o+3]=h?255:254
          planes[o]=Math.min(255,h*6)
        }
        for(const [u,y,v] of block.lights??[])mark(u,y,v,0)
        for(const [u,y,v,h] of tile.plants){
          if(h<4)continue
          mark(u,y,v,h)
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
      data.set(fronts);pixels.set(pending);data.set(planes,strip*2)
      const stride=SIZE*4
      for(let j=1;j<SIZE-1;j++)for(let i=1;i<SIZE-1;i++){
        const at=j*stride+i*4
        for(let c=at;c<at+2;c++)pixels[c]=(pending[c]*4+pending[c-4]+pending[c+4]+pending[c-stride]+pending[c+stride])/8
      }
      centre.value.set(cx,cz)
      map.needsUpdate=true
    }
  }
  /** The share of the ground ahead that lies in the sun, from the roofs around the eye. */
  function sunlit(eye:{x:number;z:number},way:{x:number;z:number},sun:{x:number;y:number;z:number}){
    const long=Math.hypot(way.x,way.z)||1,u=way.x/long,v=way.z/long,flat=Math.hypot(sun.x,sun.z)||1
    let free=0,lit=0
    for(let i=0;i<20;i++){
      const ahead=5+7*Math.floor(i/4),aside=(i%4-1.5)*4
      let x=(eye.x+u*ahead-v*aside-cx)/4+SIDE/2,z=(eye.z+v*ahead+u*aside-cz)/4+SIDE/2
      if(!(x>=0&&z>=0&&x<SIDE&&z<SIDE))continue
      let y=ground[Math.floor(z)*SIDE+Math.floor(x)]
      if(roof[Math.floor(z)*SIDE+Math.floor(x)]>y+2)continue
      free++
      let open=1
      for(let k=0;k<16&&open;k++){
        x+=sun.x/flat;z+=sun.z/flat;y+=4*sun.y/flat
        if(!(x>=0&&z>=0&&x<SIDE&&z<SIDE))break
        if(roof[Math.floor(z)*SIDE+Math.floor(x)]>y)open=0
      }
      lit+=open
    }
    return free?lit/free:1
  }
  return {map,centre,update,sunlit}
}

/** Change only skylight. Direct sun, lit windows and street lamps keep their colour. */
export function streetFill(u:SkyUniforms,p:V3,normal?:V3){
  const fill=vec3(1).toVar()
  // The grid of bounced light already knows the houses, and at night there is nothing to share out.
  If(u.bounced.lessThan(1).and(u.sunDir.y.greaterThan(DUSK)),()=>{fill.assign(streetLight(u,p,normal).fill)})
  return fill
}

/** Keep the roof opening before the wall shading curve saturates in deep shade. */
export function streetLight(u:SkyUniforms,p:V3,normal?:V3){
  if(!u.streetSky.value)return {fill:vec3(1),visible:float(1)}
  const {map,centre}=u.streetSky.value
  const d=(normal?p.xz.add(normal.xz.mul(4.5)):p.xz).sub(centre).toVar()
  const t=texture(map,d.div(SIZE*4).clamp(-.494,.494).mul(vec2(1,1/3)).add(.5)).level(float(0)).toVar()
  const height=max(0,p.y.sub(t.b.mul(127.5).sub(32))).toVar()
  const lower=smoothstep(1,14,height).oneMinus().toVar()
  const blocked=mix(t.g.mul(smoothstep(14,29,height).oneMinus()),t.r,lower).add(t.a.mul(.49).mul(lower)).clamp(0,1).toVar()
  // The atlas moves 64 m at a time and takes eight frames to rebuild.
  // Fade with the eye inside the common area of successive maps, so
  // publishing a new origin cannot switch the light on a whole block.
  const away=abs(p.xz.sub(cameraPosition.xz)).toVar()
  const coverage=smoothstep(84,136,max(away.x,away.y)).oneMinus().toVar()
  const reach=coverage.mul(smoothstep(DUSK,.14,u.sunDir.y))
  // Upper storeys see the bright part of the sky, and a wall no more of it than a car or a tree, or it outshines its own
  // window frames. Near the pavement a sun-facing wall across the street returns a warmer band of light.
  const shade=mix(vec3(1.34,1.31,1.28),vec3(.37,.415,.51),smoothstep(.06,.57,blocked))
  const across=normal?dot(normal,u.sunDir).negate().clamp(0,1):float(.16)
  const bounce=across.mul(u.sunBright).mul(lower).mul(smoothstep(.15,.43,blocked)).mul(smoothstep(.63,.9,blocked).oneMinus())
  // The open-air light balance cuts the sky at noon. Down between
  // buildings the missing half of the sky is a lit wall. It returns
  // diffuse daylight even under cloud, though little of that to a wall. Use roofs alone, never trees.
  const storeys=normal?smoothstep(5,21,height).oneMinus():lower
  const street=smoothstep(.24,.52,t.r).mul(smoothstep(.77,.97,t.r).oneMinus()).mul(storeys)
  const noon=street.mul(smoothstep(.31,.65,u.sunDir.y))
  const reflected=vec3(1.33,1.29,1.18).mul(noon).mul(normal?mix(1,.4,smoothstep(.65,.94,u.cloud)):1)
  // On a clear day the sky has its real strength. A wall sees half of it at most, and the sunlit street and the
  // houses opposite in place of the rest. So its shade is warmer than that of open ground, as the grid finds it too.
  const wide=normal?vec3(2.07,1.31,.77):vec3(1.15,.97,.82)
  const plain=mix(wide,normal?vec3(1.35,.855,.555):vec3(1.22,.89,.59),smoothstep(.06,.57,blocked))
  const fill=mix(shade.add(vec3(1.08,.54,.16).mul(bounce)).add(reflected),plain,u.unaided)
  return {fill:mix(mix(vec3(1),wide,u.unaided),fill,reach.mul(u.bounced.oneMinus())),visible:t.r.mul(coverage).oneMinus()}
}

// The vehicle and building shaders share the same world, like the rain mirrors.
/** From `leastOfWalls`, and nothing while the sun is high. */
export const leastGold=pair()
/** What a dull thing mirrors of walls in a low sun, as bright as before and without the gold that they have in the picture. Dry asphalt before a sunny front was red. */
export const ungilt=(seen:V3)=>{
  const sent=vec3(seen.r,max(seen.g,seen.r.mul(leastGold.x)),max(seen.b,seen.r.mul(leastGold.y))).toVar()
  return sent.mul(luminance(seen).div(luminance(sent).max(1e-4)))
}
export const streetImage=streetSky()
