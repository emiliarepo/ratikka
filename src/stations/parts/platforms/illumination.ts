import {Color,type Vector3,DataTexture,LinearFilter,Mesh,MeshBasicMaterial,type Group,type Object3D,type Texture} from 'three'
import {Fn,abs,cameraPosition,dot,exp,float,length,max,mix,modelWorldMatrixInverse,normalWorldGeometry,positionLocal,positionWorld,smoothstep,texture,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {complete} from '../../../core/works.js'
import {dress,ink,painted} from '../../../render/dress.js'
import {four,number,steady,triple} from '../../../render/gpu/nodes.js'
import type {Shape} from '../../../render/gpu/lit.js'
import {tones} from '../../../render/rainlight/shaders.js'
import {initialLevel} from '../../../render/levels.js'
import {lampFace} from './gleam.js'
import {gatherLight,ownLight,sky,type Lit,type Opening} from './own-light.js'
import {flightNear} from '../escalator/banks.js'
import {bandRed,bandWhite} from './symbols.js'
import type {stationFrame} from './frame.js'

type Frame=Pick<ReturnType<typeof stationFrame>,'world'|'length'>
type Room='diffuse'|'central'|'vault'|'island'|'covered'|'open'

/** Half the width of a platform, and the panes that let the day in. They stand `beyond` metres to one side, or on both. */
export interface Own {half:number;openings?:readonly Opening[];beyond?:number}
const width=512,depth=128,across=48
type Field={map:DataTexture;origin:[number,number,number];axes:[number,number,number,number]}
const fields=new WeakMap<Object3D,Field>()

// Full-light fascia and the printed name plates share the same two inks.
// Identify them before interpolation, while the authored colours are exact.
const stripInk=(hex:number)=>{
  const delta=ink.sub(vec3(...new Color(hex).toArray()))
  return dot(delta,delta).lessThan(1e-10)
}
export const ribbon=varying(stripInk(bandRed).or(stripInk(bandWhite)).select(1,0))
export const litFascia=(shell:Node<'vec3'>)=>mix(shell,painted,ribbon)

export function platformLight(group:Group,frame:Frame,stone:Texture|undefined,room:Room,tactile?:Texture){
  return complete(platformLightSteps(group,frame,stone,room,tactile))
}

/** Project the luminous faces of the actual ceiling fittings onto the platform.
 * Red is irradiance, green and blue point back towards the lamps, alpha is
 * contact under seats, cabinets and bins. One texel covers about 30 cm. */
export function* platformLightSteps(group:Group,frame:Frame,stone:Texture|undefined,room:Room,tactile?:Texture,own:Own|false={half:5}){
  // Ultra lights a hall from its own lamps. Rautatientori and Tapiola have ceilings that shine as a whole. `own` is false for halls
  // whose walls or ceilings have lamps of their own that are not built, such as the waves of Koivusaari.
  const real=own&&initialLevel.passes===3&&room!=='central'&&room!=='diffuse'
  const central=room==='central',western=room==='island',outside=room==='open'
  const [x,y,z]=frame.world([0,0,0]),[ux,,uz]=frame.world([frame.length,0,0]),[vx,,vz]=frame.world([0,0,across])
  const det=(ux-x)*(vz-z)-(uz-z)*(vx-x)
  const axes:[number,number,number,number]=[(vz-z)/det,(x-vx)/det,(z-uz)/det,(ux-x)/det]
  const data=new Float32Array(width*depth*4)
  const at=(a:number,b:number)=>[(a-x)*axes[0]+(b-z)*axes[1],(a-x)*axes[2]+(b-z)*axes[3]+.5]
  // A single long fitting can cover thousands of texels. Bound both the scan and the projection.
  let lights=0,texels=0
  const lamps:Lit[]=[]
  for(const mesh of group.children){
    if(!(mesh instanceof Mesh&&mesh.geometry.userData.stationPanels&&!mesh.material.map&&!mesh.material.transparent))continue
    const {position:p,color:c}=mesh.geometry.attributes
    if(!p||!c)continue
    for(let i=0;i+3<p.count;i+=4){
      if(i%4096===0)yield
      const h=p.getY(i)-y
      const light=h>2.2&&h<11&&Math.max(c.getY(i),c.getY(i+2))>1.24
      if(!light&&(h<.12||h>1.07))continue
      if(Math.abs(p.getY(i+2)-p.getY(i))>.085||Math.abs(p.getY(i+1)-p.getY(i))>.085)continue
      const [a,b]=at(p.getX(i),p.getZ(i)),[d,e]=at(p.getX(i+2),p.getZ(i+2))
      const [f,g]=at(p.getX(i+1),p.getZ(i+1)),[j,k]=at(p.getX(i+3),p.getZ(i+3))
      const l=Math.min(a,d,f,j),r=Math.max(a,d,f,j),bottom=Math.min(b,e,g,k),top=Math.max(b,e,g,k)
      const w=(r-l)*frame.length,t=(top-bottom)*across
      if(!light&&(w>3.5||t>3.5||w<.08||t<.08))continue
      const area=Math.abs((a-d)*(g-k)-(b-e)*(f-j))*Math.abs(det)*.5
      if(area<.0001)continue
      if(light){
        lights++
        if(real)lamps.push({along:(l+r)/2*frame.length,height:h,across:((bottom+top)/2-.5)*across,long:w,wide:area/Math.max(.05,w)})
      }
      // Small pendant lamps have tighter beams than continuous fittings.
      const broad=outside||room==='covered'
      const spread=broad?.69:western&&area<.1?.32:.45
      const radius=light?Math.min(broad?4.6:3.2,h*spread):.36,reach=radius*1.9
      const power=Math.min(1,area*14)
      const x0=Math.max(0,Math.floor((l-reach/frame.length)*width)),x1=Math.min(width,(r+reach/frame.length)*width)
      const z0=Math.max(0,Math.floor((bottom-reach/across)*depth)),z1=Math.min(depth,(top+reach/across)*depth)
      if(x0>=x1)continue
      for(let v=z0;v<z1;v++){
        texels+=x1-x0
        if(texels>=8192){yield;texels=0}
        for(let u=x0;u<x1;u++){
          const s=(u+.5)/width,q=(v+.5)/depth
          const dx=(Math.max(l,Math.min(r,s))-s)*frame.length,dz=(Math.max(bottom,Math.min(top,q))-q)*across
          const fade=Math.max(0,1-(dx*dx+dz*dz)/(reach*reach)),n=4*(u+width*v)
          if(light){
            const value=power*fade**3
            data[n]+=value
            data[n+1]+=value*dx/radius
            data[n+2]+=value*dz/radius
          }else data[n+3]=Math.max(data[n+3],fade**3)
        }
      }
    }
  }
  // Some halls diffuse the whole ceiling through translucent panels.
  if(!lights&&!western)return
  yield
  const pixels=new Uint8Array(data.length)
  for(let n=0;n<data.length;n+=4){
    const energy=data[n]
    pixels[n]=255*(western?energy/(energy+1.25):1-Math.exp(-energy*1.65))
    pixels[n+1]=128+110*data[n+1]/(1+data[n])
    pixels[n+2]=128+110*data[n+2]/(1+data[n])
    pixels[n+3]=255*data[n+3]
  }
  const map=new DataTexture(pixels,width,depth)
  map.minFilter=map.magFilter=LinearFilter
  map.needsUpdate=true
  const block=own&&real&&lamps.length>7?yield* gatherLight(lamps,frame.length,own.half,own.openings):undefined
  fields.set(group,{map,origin:[x,y,z],axes})
  // Survey coordinates are local to the station mesh, including at Kalasatama.
  const offset=positionLocal.xz.sub(vec2(x,z))
  const place=vec2(dot(offset,vec2(axes[0],axes[1])),dot(offset,vec2(axes[2],axes[3])).add(.5))
  const sample=texture(map,place)
  for(const mesh of group.children){
    if(!(mesh instanceof Mesh&&mesh.geometry.userData.stationPanels&&mesh.material instanceof MeshBasicMaterial&&!mesh.material.transparent))continue
    const m=mesh.material,floor=!!m.userData.platformFloor
    // Direction boards, maps and adverts have their own lit faces. Tactile
    // bands are part of the platform even when they use a separate texture.
    if(!floor&&m.map!==tactile&&(central||m.map&&m.map!==stone))continue
    const base=m.colorNode as Node<'vec3'>|undefined??painted
    const light=Fn(()=>{
      const end=smoothstep(0,.075,place.x.min(place.x.oneMinus()))
      const h=positionLocal.y.sub(y)
      const paving=smoothstep(.04,.18,abs(h)).oneMinus()
      const contact=paving.mul(sample.a).mul(.68).oneMinus()
      const power=sample.r.toVar()
      const ends=end.mul(.36).add(.64)
      const source=smoothstep(1.24,1.8,ink.g)
      const acrossRoom=abs(place.y.sub(.5)).mul(across)
      // Reflect the ceiling field at the height of the fittings. Near grazing
      // angles a rough floor loses the image before it reaches the horizon.
      const ray=positionWorld.sub(cameraPosition),rise=max(.5,ray.y.negate())
      const local=modelWorldMatrixInverse.mul(vec4(ray,0)).xz
      const shift=vec2(dot(local,vec2(axes[0],axes[1])),dot(local,vec2(axes[2],axes[3])))
      const projected=place.add(shift.mul(float(western?5.8:3.65).div(rise)))
      const edge=projected.min(projected.oneMinus())
      const valid=smoothstep(0,.04,edge.x.min(edge.y))
      const mirrored=()=>vec3(.31,.28,.23).mul(sample.sample(projected).r.pow2().mul(valid).mul(smoothstep(.06,.46,base.g))
        .mul(smoothstep(9,34,length(ray)).oneMinus()).mul(paving).mul(contact))
      const night=outside?smoothstep(-.12,.24,tones.sunDir.y).oneMinus().mul(.8).add(.2):float(1)
      const blend=night.mul(smoothstep(5,8,abs(h)).oneMinus())
      if(own&&block){
        const far=1/Math.hypot(ux-x,uz-z),across3=vec3(place.x.mul(frame.length),h,place.y.sub(.5).mul(across))
        const lit=ownLight(block,across3,[(ux-x)*far,(uz-z)*far],sky,own.beyond).toVar()
        // The boxes are painted a little darker on their sides already.
        const raised=mix(float(1.5),float(1.38),paving)
        const face=base.mul(lit).mul(raised).mul(contact),shown=room==='vault'?face:face.add(mirrored())
        // Under a roof of glass the day comes from everywhere, and the lamps take over at dusk.
        return mix(base,mix(shown,lampFace(base.mul(1.45)),source),outside?blend:float(1))
      }
      if(central||room==='vault'||room==='diffuse'){
        const inside=smoothstep(5,9,abs(h)).oneMinus()
        // Broad white reflectors return light to the gaps between fittings.
        const beam=room==='diffuse'?power.mul(.4).add(.95):power.mul(1.13).add(.46)
        const wash=central?contact:mix(float(1),beam.mul(ends).mul(contact),inside)
        return mix(base.mul(wash),lampFace(base.mul(1.45)),source)
      }
      const aisle=smoothstep(1.4,8,acrossRoom).oneMinus()
      const fill=western?.61:outside?.36:.42
      const bounce=aisle.mul(western?.06:.14).add(fill)
      const light=power.mul(western?.86:.64).add(bounce).mul(ends)
      const tint=western?mix(vec3(.98,.99,1),vec3(1.04,1.01,.96),power):mix(vec3(.87,.91,1),vec3(1.06,1.01,.91),power)
      const face=base.mul(tint).mul(light).mul(contact)
      // The platform throws a little light back over the rails and lower wall.
      const rail=smoothstep(5,8,acrossRoom).mul(smoothstep(0,3.8,abs(h)).oneMinus())
      const lit=western?face:face.add(vec3(.026,.023,.02).mul(rail))
      return mix(base,mix(lit.add(mirrored()),lampFace(base.mul(1.65)),source),blend)
    })()
    steady(dress(m,{colorNode:m.map?light:litFascia(light)}))
  }
  return ()=>{fields.delete(group);map.dispose();block?.map.dispose();block?.day?.dispose()}
}

/** One moving crowd crosses many platforms. Bind the field of the visible room. */
/** How far from the feet the shades of `platformPeople` reach, in metres. */
export const SHADES=1.3
export function platformPeople(){
  const blank=new DataTexture(new Uint8Array([128,128,128,0]),1,1)
  blank.minFilter=blank.magFilter=LinearFilter
  blank.needsUpdate=true
  const lamps=texture(blank),origin=triple(0,-1000,0),axes=four(1,0,0,1)
  lamps.mergeable=false
  // The lamps of a shaft hang close over the heads of those who stand on its steps, whoever looks at them.
  const foot=triple(0,-1000,0),flight=four(1,0,1,0),wide=number(0),ultra=initialLevel.passes===3
  const light:Shape=({indirectDiffuse})=>{
    const p=positionWorld.sub(origin),s=vec2(dot(p.xz,axes.xy),dot(p.xz,axes.zw).add(.5))
    const sample=lamps.sample(s).toVar()
    const inside=abs(s.sub(.5))
    const near=smoothstep(2.1,3,abs(p.y)).oneMinus().mul(smoothstep(.48,.5,inside.x.max(inside.y)).oneMinus())
    const n=normalWorldGeometry
    const facing=dot(n.xz,axes.xy.normalize().mul(sample.g.sub(.5)).add(axes.zw.normalize().mul(sample.b.sub(.5))))
    const sky=sample.r.mul(.76).add(.55).add(facing.mul(1.6)).max(.28)
    const below=smoothstep(-.78,.14,n.y).mul(.56).add(.44)
    const feet=smoothstep(.04,.62,p.y).mul(.47).add(.53)
    const lit=mix(vec3(.72,.81,1),vec3(1.12,1.01,.84),sample.r).mul(sky).mul(below).mul(feet)
    const from=positionWorld.sub(foot),along=dot(from.xz,flight.xy),beside=abs(dot(from.xz,vec2(flight.y.negate(),flight.x)))
    const above=abs(from.y.sub(flight.w.mul(along.div(flight.z).clamp(0,1))))
    const onSteps=smoothstep(-2.5,-.5,along).mul(smoothstep(.5,2.5,along.sub(flight.z)).oneMinus())
      .mul(smoothstep(0,.6,beside.sub(wide)).oneMinus()).mul(smoothstep(2.6,3.4,above).oneMinus())
    const over=ultra?vec3(1).add(vec3(1,.96,.88).mul(smoothstep(-.7,.9,n.y).mul(.75).add(.2)).mul(onSteps)):vec3(1)
    indirectDiffuse.mulAssign(mix(over,lit,near))
  }
  /** What keeps light from the floor `q` metres from the feet of somebody at `centre`: a small dark place under the shoes, and
   * a faint shade away from each group of lamps. Between two rows of lamps they lie on both sides. */
  const shades=(q:Node<'vec2'>,centre:Node<'vec3'>)=>{
    const from=centre.sub(origin),s=vec2(dot(from.xz,axes.xy),dot(from.xz,axes.zw).add(.5))
    const inside=abs(s.sub(.5)),here=smoothstep(2.1,3,abs(from.y)).oneMinus().mul(smoothstep(.48,.5,inside.x.max(inside.y)).oneMinus())
    const sample=lamps.sample(s).toVar(),along=axes.xy.normalize(),across=axes.zw.normalize()
    const away=along.mul(sample.g.sub(.502)).add(across.mul(sample.b.sub(.502))).mul(-4)
    let open:Node<'float'>=exp(dot(q,q).mul(-34)).mul(.5).oneMinus()
    for(const [a,b] of [[.45,.89],[-.62,.78],[.3,-.95],[-.5,-.87]]){
      const way=along.mul(a).add(across.mul(b)),run=dot(q,way),beside=dot(q,vec2(way.y.negate(),way.x)),wide=run.max(0).mul(.2).add(.09)
      const share=dot(way,away).mul(.5).add(.5).clamp(.12,1)
      open=open.mul(exp(beside.mul(beside).div(wide.mul(wide)).negate()).mul(smoothstep(0,.28,run)).mul(run.div(SHADES).oneMinus().clamp(0,1).pow2())
        .mul(share).mul(sample.r.mul(.5).add(.5)).mul(here).mul(.17).oneMinus())
    }
    return open.oneMinus()
  }
  return {light,shades,update(rooms:readonly Object3D[],eye?:Vector3){
    const near=ultra&&eye?flightNear(eye):undefined
    foot.value.y=-1000
    if(near){
      foot.value.copy(near.foot)
      flight.value.set(near.along.x,near.along.z,near.run,near.rise)
      wide.value=near.half
    }
    for(const room of rooms)if(room.visible){
      const field=fields.get(room)??(room.children.length&&fields.get(room.children[0]))
      if(field){
        lamps.value=field.map
        origin.value.set(...field.origin)
        axes.value.set(...field.axes)
        return
      }
    }
    lamps.value=blank
    origin.value.y=-1000
  },dispose(){blank.dispose()}}
}
