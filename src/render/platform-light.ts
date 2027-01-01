import {DataTexture,LinearFilter,Mesh,MeshLambertMaterial,MeshPhongMaterial,Vector3,type Group,type MeshLambertMaterialParameters} from 'three'
import type {Node,NodeBuilder} from 'three/webgpu'
import {Fn,faceDirection,materialColor,abs,cameraPosition,diffuseColor,dot,float,length,max,mix,normalWorldGeometry,positionWorld,smoothstep,uniform,vec3,vec4} from 'three/tsl'
import {dress,ink,painted} from './dress.js'
import {ownTexture,ownTriple} from './gpu/nodes.js'
import {lying,surfaceWater} from './materials.js'
import {addLamplight,addStreaks} from './lamplight.js'
import {roomLight} from './room-light.js'
import {laidIn,paving,standingWater,wornPaint} from './gpu/paving.js'
import {initialLevel} from './levels.js'
import {mainsAt} from './mains.js'
import {rainFalls} from './optics/cover.js'
import {SOAKS,deepened,rainedOn,streetWet} from './soak.js'
import {paint} from './mesh.js'
import type {Lamp} from './optics/lamps.js'
import type {SkyUniforms} from './weather.js'

/** One channel per storey, from the underpass to the canopy. A metre per
 * texel suffices for diffuse light. Bound the allocation at large termini. */
const STOREY=4
export function lampField(lamps:readonly Lamp[],deck:number){
  const xs=lamps.map(l=>l[0]),zs=lamps.map(l=>l[2])
  const x=Math.floor(Math.min(...xs))-16,z=Math.floor(Math.min(...zs))-16
  const w=Math.max(...xs)+16-x,h=Math.max(...zs)+16-z
  const scale=Math.min(1,512/Math.max(w,h)),width=Math.ceil(w*scale),height=Math.ceil(h*scale)
  const pixels=new Uint8Array(width*height*4)
  for(const [u,y,v,reach,power] of lamps){
    const r=Math.min(12,reach),cx=(u-x)*scale,cz=(v-z)*scale
    for(let k=0;k<4;k++){
      const high=y-deck-(k-2)*STOREY
      if(high<-.5||high>=r)continue
      const strength=power/(16+high*high)*Math.min(1,(high+.5)/2)
      for(let j=Math.max(0,Math.floor(cz-r*scale));j<Math.min(height,cz+r*scale);j++)
        for(let i=Math.max(0,Math.floor(cx-r*scale));i<Math.min(width,cx+r*scale);i++){
          const d=((i+.5-cx)**2+(j+.5-cz)**2)/(scale*scale)
          const fade=1-(d+high*high)/(r*r)
          if(fade<=0)continue
          const at=4*(j*width+i)+k
          pixels[at]+=Math.round((255-pixels[at])*Math.min(1,strength*.52*fade**2/(1+d/12)))
        }
    }
  }
  const map=new DataTexture(pixels,width,height)
  map.minFilter=map.magFilter=LinearFilter
  map.needsUpdate=true
  return {map,origin:new Vector3(x,deck,z),scale:new Vector3(scale/width,1/STOREY,scale/height)}
}

/** Opt in only the station's own stone, stairs and fittings. Printed markings share this finish. Backlit signs,
 * glass and the lights themselves retain their separate finishes. */
export function platformPaint(props:MeshLambertMaterialParameters={}){
  const m=paint(props)
  m.userData.platformLight=true
  return m
}
/** How wet rain has made a place on a platform. Below the canopy it stays dry. */
const rainOn=(outside:Node<'float'>)=>()=>streetWet.mul(outside).mul(rainedOn(normalWorldGeometry.mul(faceDirection)))
  .mul(rainFalls(positionWorld))
const wetted=(dry:Node<'vec3'>,wet:()=>Node<'float'>)=>Fn(()=>deepened(dry,wet().mul(SOAKS.concrete)))()
interface Surface {field:ReturnType<typeof lampField>}
const stand=new DataTexture()
stand.minFilter=stand.magFilter=LinearFilter
const image=ownTexture<Surface>(stand,m=>m.field.map)
const origin=ownTriple<Surface>(m=>m.field.origin),scale=ownTriple<Surface>(m=>m.field.scale)

export function lightPlatforms(root:Group,lamps:readonly Lamp[],deck:number,darkness:SkyUniforms['night'],glossScale=1){
  if(!lamps.length)return
  const field=lampField(lamps,deck)
  // A lit passage below the tracks receives light from its ceiling all day.
  const below=lamps.some(([,y])=>y<deck-STOREY/2)
  const night=smoothstep(.02,.58,darkness)
  const p=positionWorld.sub(origin).mul(scale).toVar()
  const weights=max(vec4(1).sub(abs(vec4(p.y).sub(vec4(-2,-1,0,1)))),0).toVar()
  // The few lamps on batteries leave a tenth of the light.
  const left=initialLevel.detail<2?float(1):mix(.1,1,mainsAt(positionWorld.xz))
  const pool=dot(image.sample(p.xz),weights).mul(left).toVar()
  // Cool skylight between the warm pools, without recolouring the daytime slabs.
  const shade=mix(vec3(1),mix(vec3(.56,.64,.78),vec3(.95),pool),night)
  const glow=Fn(()=>{
    // The survey polygons wind both ways. Light the side facing the viewer.
    const normal=normalWorldGeometry.mul(faceDirection),level=normal.y
    // Let darker brick and asphalt catch the same reflected lamps as pale stone.
    const light=diffuseColor.rgb.sqrt().mul(pool.mul(1.2).min(.86)).mul(level.mul(.43).add(.73)).toVar()
    // A rough reflection of the row overhead, sampled where a ray from
    // the eye reaches a canopy 4 m up. Break it at the darker joints.
    const ray=positionWorld.sub(cameraPosition).toVar(),rise=max(.4,ray.y.negate())
    const mirror=p.xz.add(ray.xz.mul(float(4).div(rise)).mul(scale.xz))
    const bright=dot(image.sample(mirror),weights).mul(left).toVar()
    const gloss=smoothstep(.012,.13,diffuseColor.g).mul(smoothstep(.9,.99,level))
    const fade=smoothstep(0,.7,ray.y.negate()).mul(smoothstep(8,38,length(ray)).oneMinus())
    light.addAssign(bright.pow2().mul(gloss).mul(fade).mul(mix(.16,2.1,surfaceWater.mul(smoothstep(-.8,0,p.y))).mul(glossScale)).mul(lying.oneMinus()))
    // High receives the near lamps in the renderer. On compact levels
    // use the same local light and wet streaks as the street outside.
    const near=vec3(0).toVar()
    addLamplight({indirectDiffuse:near},positionWorld,normal,undefined,.35)
    addStreaks({directSpecular:near},positionWorld,level.mul(smoothstep(-.8,0,p.y)))
    const lampsOn=below?mix(night,float(1),smoothstep(.35,.8,p.y.negate())):night
    return light.mul(vec3(1,.82,.59)).mul(lampsOn).add(near)
  })()
  root.traverse(o=>{
    if(!(o instanceof Mesh))return
    const m=o.material
    if((m instanceof MeshLambertMaterial||m instanceof MeshPhongMaterial)&&m.userData.platformLight&&!('field' in m)){
      if(below&&!('roomTop' in m))roomLight(m,deck-STOREY/2,.45,1.2)
      const texel=materialColor as unknown as Node<'vec4'>
      const laid=laidIn(m.map),close=initialLevel.passes===3&&!m.alphaTest&&(laid||!m.map&&m.vertexColors),outside=smoothstep(-.8,0,p.y)
      const tint=uniform(m.color) as unknown as Node<'vec3'>,wet=rainOn(outside)
      const pigment=!close?m.vertexColors?painted:texel.rgb:laid&&m.map?paving(m.map,laid,m.vertexColors?tint.mul(ink):tint,wet):wornPaint(tint,wet)
      const skin=initialLevel.compact||close?pigment:wetted(pigment,wet),colour=skin.mul(shade)
      // Three already takes the print's alpha from its map for shadows. The wet colour
      // would read the roof depth texture while this pass is still drawing it.
      const colorNode=m.alphaTest?Fn(({material}:NodeBuilder)=>
        material&&'isShadowPassMaterial' in material?vec4(1):vec4(colour,texel.a))():colour
      m.userData.powered=true
      dress(Object.assign(m,{field}),{colorNode,emissiveNode:close?glow.add(standingWater()):glow})
    }
  })
  return ()=>field.map.dispose()
}
