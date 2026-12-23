import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,abs,atan,attribute,clamp,cross,dot,exp,exp2,float,inverseSqrt,length,log2,max,min,mix,normalize,positionGeometry,pow,round,
  screenCoordinate,select,smoothstep,sqrt,step,uint,uvec2,uvec4,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {number,triple} from '../gpu/nodes.js'
import {look,numberPicture,Pass,passPicture,pick,pictureNode,place} from '../gpu/passes.js'
import type {CinemaFrame,CinemaUniforms} from './cinema.js'
import type {Space} from './space.js'
import {closedLight,closedShops,type Weather} from '../weather.js'
import {GONE,type LampMap} from '../gpu/far-lamps.js'
import {headGlare,underLamps,WARM,WINDOW} from '../gpu/lamplight.js'
import {createLampDots} from './lamp-dots.js'
import {farStreets,type FarGround} from './far-streets.js'

export interface LightTime {
  /** How far the eye is into a station deep underground, from 0 to 1. */
  below?:number
  night:number,hour:number,weather:Weather,dynamicLamps?:readonly Lamp[],cabin?:{front:boolean}|null}
export type Lamp=readonly [x:number,y:number,z:number,reach:number,power:number,r:number,g:number,b:number,
  /** Direction of a beam, as an angle around the vertical. A lamp without one shines down. */
  ahead?:number]
/** The beam of a vehicle from its nose at x, y, z, towards tx, tz. */
export const headlight=(x:number,y:number,z:number,tx:number,tz:number,share:number):Lamp=>[x,y,z,45,share*400,1,.96,.84,Math.atan2(tx,tz)]
/** The light out of a window at x, y, z that faces tx, tz. Some shops have cooler light than others. */
export const window=(x:number,y:number,z:number,tx:number,tz:number,wide:number,cool:number):Lamp=>
  cool>.9?[x,y,z,6.5,wide*5,.9,.95,1,Math.atan2(tx,tz)+WINDOW]:[x,y,z,6.5,wide*5,1,.76+cool*.12,.52+cool*.2,Math.atan2(tx,tz)+WINDOW]
/** The window of a shop, and the share of shops that are shut when this one shuts. */
export type ShopLight=readonly [lamp:Lamp,shuts:number]
type Visible=Pick<T.Object3D,'visible'>
interface LightTile {
  tile:{x:number,z:number}
  level?:number
  /** Its street lamps, also while it is too far away to have any posts. */
  lights?:readonly Lamp[]
  house?:{userData:{shops?:readonly ShopLight[];skyline?:Float32Array}}|null
  props?:(Visible & {userData:{lamps?:readonly Lamp[];shops?:readonly ShopLight[]}})|null
}
export interface LightCity {
  layers:{landmarks:Visible,buildings:Visible,objects:Visible}
  square:readonly {group:Visible,lamps?:readonly Lamp[]}[]
  active:ReadonlyMap<string,LightTile>
  rata?:{lamps:readonly Lamp[]}|null
  /** Counts the tiles that came, went or changed. */
  changed?:number
  /** The ground out to the horizon. */
  roads?:FarGround
}
/** What the lamps read of the picture and its time. */
interface Inputs {
  space:Space
  spill:{value:number}
  high:N;film:N;skyFill:V3;haze:N
  car:Pick<CinemaUniforms,'carSide'|'carAhead'|'pane'>
}

type N=ReturnType<typeof number>
type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
const one=float(1)

// Light one settled surface per pixel, not the raw depth. A crown between two
// detail levels alternates their depths in a screen-door pattern, and a wire
// thinner than a pixel is hit and missed along its length. Normals and
// distances taken from either turn lamplight into dots.
// Pack it into 32 bits: 14 of logarithmic distance, then an octahedral normal
// in 9 and 9. Foliage has no normal and takes the spare code 511.
function surfaceNode({image,pixel,rangeAt,eyeAt,normalAt}:Space){
  const code=(q:Node<'uvec2'>,z:F)=>{
    const v=uint(round(clamp(log2(z.add(1)).div(12),0,1).mul(16383))).shiftLeft(uint(18)).bitOr(q.x.shiftLeft(uint(9))).bitOr(q.y).toVar()
    const byte=(by:number)=>float(v.shiftRight(uint(by)).bitAnd(uint(255)))
    return vec4(byte(24),byte(16),byte(8),byte(0)).div(255)
  }
  const pack=Fn(([n,z]:[V3,F])=>{
    const q=uvec2(511,0).toVar()
    If(dot(n,n).greaterThan(.25),()=>{
      const m=n.div(abs(n.x).add(abs(n.y)).add(abs(n.z))).toVar(),side=(v:F)=>select(v.greaterThanEqual(0),1,-1)
      const o=select(m.z.greaterThanEqual(0),m.xy,vec2(1).sub(abs(m.yx)).mul(vec2(side(m.x),side(m.y))))
      q.assign(uvec2(round(o.mul(.5).add(.5).mul(510))))
    })
    return code(q,z)
  })
  const alpha=(uv:V2)=>look(image,uv).a
  return Fn(()=>{
    const uv=place.toVar(),z=rangeAt(uv).toVar(),out=vec4(0).toVar()
    // Foliage writes a low alpha. Average its depth over the pattern and leave
    // out the normal, so a crown is lit as a volume.
    If(alpha(uv).lessThan(.98),()=>{
      const sum=float(0).toVar(),share=float(0).toVar()
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
        const q=uv.add(vec2(x,y).mul(pixel)).toVar(),d=rangeAt(q).toVar()
        const w=one.sub(min(alpha(q),1)).mul(step(abs(d.sub(z)),9)).add(.0001).toVar()
        sum.addAssign(d.mul(w))
        share.addAssign(w)
      }
      out.assign(code(uvec2(511,0),sum.div(share)))
    }).Else(()=>{
      // Something under about four pixels wide takes the light of what is behind.
      const gap=z.mul(1.02).add(.3).toVar(),behind=z.toVar(),shift=vec2(0).toVar()
      for(const [x,y] of [[2,0],[0,2],[2,2],[2,-2]]){
        const d=vec2(x,y).mul(pixel).toVar(),a=rangeAt(uv.add(d)).toVar(),b=rangeAt(uv.sub(d)).toVar()
        If(min(a,b).greaterThan(gap).and(max(a,b).greaterThan(behind)),()=>{
          behind.assign(max(a,b))
          shift.assign(select(a.greaterThan(b),d,d.negate()))
        })
      }
      uv.addAssign(shift)
      If(dot(shift,shift).greaterThan(0).and(alpha(uv).lessThan(.98)),()=>{out.assign(code(uvec2(511,0),behind))}).Else(()=>{
        const p=eyeAt(uv).toVar()
        out.assign(pack(normalAt(p,uv),p.z.negate()))
      })
    })
    return out
  })()
}

/** How many times further away the glow of a lamp in damp air is drawn. Right beside the eye it would fill the picture,
 * so seen from less than 10 m, it looks as it does from there. */
export const glowPush=(lamp:V3)=>max(1,float(10).div(max(length(lamp),.1)))

// One instanced quad per visible pool. Recover local surface position from the
// resolved scene depth. These lights neither add shadow passes nor introduce a
// new shader variant every time the number of nearby lamps changes.
function poolMaterial({space,high,film,skyFill,car}:Inputs,map:T.Texture,own:{up:V3;wet:N;air:N;cabin:N;plain:N}){
  const {frustum,pixel,size,ray,rangeAt,image}=space,{up,wet,air,cabin,plain}=own,surface=pictureNode(map)
  const centre=attribute<'vec4'>('centerView','vec4'),source=varying(centre).setInterpolation('flat','first') as unknown as V4
  const emission=varying(attribute<'vec4'>('colour','vec4')).setInterpolation('flat','first') as unknown as V4
  const material=new NodeMaterial()
  material.name='Lamp pools'
  Object.assign(material,{blending:T.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false,fog:false,lights:false})
  material.vertexNode=Fn(()=>{
    const z=centre.z.negate().toVar(),p=centre.xy.div(max(z,.1)).toVar()
    // Project the sphere conservatively from tangent bounds. The near
    // hemisphere may intersect the eye when standing below a street lamp.
    const h=abs(p).add(1).mul(centre.w).div(max(z.sub(centre.w),.001)).toVar()
    const edge=(q:V2)=>clamp(q.div(frustum.xy).sub(frustum.zw),vec2(-1),vec2(1))
    return vec4(mix(edge(p.sub(h)),edge(p.add(h)),positionGeometry.xy),0,1)
  })()
  // Average a crown's own colour over the pattern. Four linear taps cover it.
  const crown=(uv:V2)=>{
    const sum=vec4(0).toVar()
    for(const [x,y] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]]){
      const c=look(image,uv.add(vec2(x,y).mul(pixel))).toVar()
      sum.addAssign(vec4(c.rgb,1).mul(float(1.001).sub(min(c.a,1))))
    }
    return sum.rgb.div(sum.a)
  }
  material.fragmentNode=Fn(()=>{
    const scale=plain.add(1),uv=vec2(screenCoordinate.x,size.y.div(scale).sub(screenCoordinate.y)).mul(pixel).mul(scale).toVar()
    const b=uvec4(pick(surface,uv,size).mul(255).add(.5)).toVar()
    const packed=b.x.shiftLeft(uint(24)).bitOr(b.y.shiftLeft(uint(16))).bitOr(b.z.shiftLeft(uint(8))).bitOr(b.w).toVar()
    const east=packed.shiftRight(uint(9)).bitAnd(uint(511)).toVar(),leaves=east.equal(uint(511)).toVar()
    const metres=exp2(float(packed.shiftRight(uint(18))).mul(12/16383)).sub(1).toVar()
    If(plain.greaterThan(.5),()=>{
      const z=rangeAt(uv).toVar(),gap=z.mul(1.02).add(.3).toVar()
      metres.assign(z)
      // The air glows evenly past a wire, as `surfaceNode` does it for light.
      for(const [x,y] of [[2,0],[0,2],[0,4]]){
        const d=vec2(x,y).mul(pixel).toVar(),a=rangeAt(uv.add(d)).toVar(),b=rangeAt(uv.sub(d)).toVar()
        If(min(a,b).greaterThan(gap),()=>{metres.assign(max(metres,max(a,b)))})
      }
    })
    const p=ray(uv).mul(metres).toVar()
    const delta=source.xyz.sub(p).toVar(),o=vec2(float(east),float(packed.bitAnd(uint(511)))).div(255).sub(1).toVar()
    const normal=vec3(o,one.sub(abs(o.x)).sub(abs(o.y))).toVar()
    If(normal.z.lessThan(0),()=>{
      const side=(v:F)=>select(v.greaterThanEqual(0),1,-1)
      normal.xy.assign(vec2(1).sub(abs(o.yx)).mul(vec2(side(o.x),side(o.y))))
    })
    normal.assign(normalize(normal))
    const d=dot(delta,delta).toVar(),reach=source.w.mul(source.w).toVar(),out=vec3(0).toVar()
    // Light scattered by damp air between the eye and the surface. Closed
    // form along the view ray, so near lamps have a round, soft glow.
    If(air.greaterThan(0),()=>{
      const range=length(p).toVar(),lamp=source.xyz.mul(glowPush(source.xyz)).toVar()
      const far=range.mul(glowPush(source.xyz)).toVar(),along=dot(lamp,p.div(range)).toVar()
      const h2=max(.03,dot(lamp,lamp).sub(along.mul(along))).toVar(),edge=max(0,one.sub(h2.div(reach))).toVar(),h=sqrt(h2).toVar()
      out.assign(emission.rgb.mul(emission.w.mul(air).mul(edge).mul(edge).mul(atan(far.sub(along).div(h)).add(atan(along.div(h)))).div(h)))
    })
    // The tram's own roof keeps street lamps off its desk, seats and floor.
    const height=dot(p,up).add(car.pane.w).toVar()
    const roofed=cabin.greaterThan(0).and(abs(dot(p,car.carSide.xyz).add(car.carSide.w)).lessThan(1.5)).and(height.greaterThan(.25)).and(height.lessThan(3.9))
      .and(abs(dot(p,car.carAhead.xyz)).lessThan(cabin))
    If(plain.lessThan(.5).and(d.lessThan(reach)).and(roofed.not()),()=>{
      const l=delta.mul(inverseSqrt(max(d,.00001))).toVar(),cone=smoothstep(-.2,.52,dot(l,up)).toVar()
      const cosine=select(leaves,.5,max(dot(l,normal),0)).toVar(),a=one.sub(d.div(reach)).toVar()
      const base=vec3(0).toVar()
      If(leaves,()=>{base.assign(crown(uv))}).Else(()=>{base.assign(look(image,uv).rgb)})
      const k=a.mul(a).mul(cone.mul(.90).add(.1)).mul(emission.w).div(d.add(3.5)).toVar()
      const illum=k.mul(min(base.mul(1.38),vec3(.26)).add(.016)).mul(cosine.mul(.86).add(.14)).toVar()
      If(film.greaterThan(0),()=>{
        // Undo the night sky's fill to recover the surface's own colour, so
        // a lamp lights pale stone and dark asphalt by the right amounts.
        const albedo=min(base.mul(3.1416).div(max(skyFill,vec3(.02))),vec3(.42))
        illum.assign(k.mul(albedo.mul(.42).add(.006)).mul(cosine.mul(.90).add(.10)))
      })
      // A soft shoulder where the existing fixture meets the pavement.
      // Keep the screen-space light bounded by its compiled position/range.
      illum.mulAssign(high.mul(one.sub(a).mul(.18).add(.21)).mul(cone).add(1))
      If(wet.greaterThan(.01).and(leaves.not()),()=>{
        const flatness=smoothstep(.72,.96,dot(normal,up)),view=normalize(p).toVar(),half=normalize(l.sub(view)).toVar(),shine=wet.mul(flatness).mul(k).toVar()
        // A long shallow lobe on damp ground and a smaller, brighter centre.
        const spec=pow(max(0,dot(half,normal)),26).toVar()
        illum.addAssign(shine.mul(spec).mul(spec.mul(spec).mul(.57).add(.19)))
        // Grazing light spreads along the reflection, across fewer stones
        // sideways. Reject silhouette edges using the surface normal.
        const lateral=dot(cross(normal,view),half).toVar(),lobe=exp(lateral.mul(lateral).mul(-116)).mul(sqrt(spec))
        illum.addAssign(high.mul(shine).mul(lobe).mul(spec.mul(.26).add(.14)))
      })
      out.addAssign(illum.mul(emission.rgb))
    })
    return vec4(out,1)
  })()
  return material
}

/** A phone keeps lamplight in 4 bytes a pixel, not 8, which pays for the
 * surface. Nothing reads its alpha. */
const lampPicture=(display:Pick<Display,'api'|'hasFeature'>)=>passPicture(
  matchMedia('(pointer:coarse)').matches&&(display.api!=='WebGPU'||display.hasFeature('rg11b10ufloat-renderable'))?{format:T.RGBFormat,type:T.UnsignedInt101111Type}:{})

type Pool=(x:number,y:number,z:number,reach:number,watt:number,r:number,g:number,b:number)=>void
/** For lamps drawn as round pools: puts that of a beam where it meets the road. */
export const pooled=(give:Pool)=>(...[x,y,z,reach,watt,r,g,b,ahead]:Lamp)=>
  ahead===undefined?give(x,y,z,reach,watt,r,g,b):give(x+Math.sin(ahead)*reach*.2,y,z+Math.cos(ahead)*reach*.2,reach*.38,watt*.0163,r,g,b)
/** Every lamp that is lit around the eye, with its power now. */
export function eachLamp(city:LightCity,ctx:LightTime,eye:T.Vector3,shownOnly:boolean,visit:(...lamp:Lamp)=>void){
  const glow=Math.max(ctx.night,ctx.weather==='rain'?.94:0)
  // A station deep underground has its own light.
  if(glow<=.002||(ctx.below??0)>.99)return
  // What moves comes first, as a square of the ground has room for only so many.
  for(const lamp of ctx.dynamicLamps??[])visit(...lamp)
  for(const [x,y,z,range,power,r,g,b] of city.rata?.lamps??[])visit(x,y,z,range,ctx.night*power,r,g,b)
  if(city.layers.landmarks.visible)for(const item of city.square)
    if(item.group.visible&&item.lamps)for(const [x,y,z,range,power,r,g,b] of item.lamps)visit(x,y,z,range,glow*power,r,g,b)
  if(city.layers.objects.visible&&ctx.night>.005)for(const row of city.active.values()){
    const lamps=row.props?.userData.lamps
    if(!lamps||shownOnly&&row.props?.visible===false)continue
    if(Math.abs(eye.x-row.tile.x-96)>180||Math.abs(eye.z-row.tile.z-96)>180)continue
    for(const [x,y,z,range,watt,r,g,b] of lamps)visit(x,y,z,range,watt*ctx.night,r,g,b)
  }
}

const COUNT=160,POOL=1024,REST=20_000
export function localLights(display:Display,camera:T.PerspectiveCamera,
                            city:LightCity|undefined,shared:Inputs){
  const map=lampPicture(display),surface=numberPicture({type:T.UnsignedByteType})
  // Both take memory from the first lit lamp until lamps have been off for a while.
  // A timer also covers a pause or a setting that skips this pass.
  let used=0,timer:ReturnType<typeof setTimeout>|undefined
  function rest(){
    const left=used+REST-performance.now()
    timer=left>0?setTimeout(rest,left):undefined
    if(timer)return
    map.dispose()
    surface.dispose()
  }
  const settle=new Pass('Lit surface',surfaceNode(shared.space))
  const g=new T.InstancedBufferGeometry()
  const centres=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(T.DynamicDrawUsage)
  const colours=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,1,1,0],3))
  g.setAttribute('centerView',centres)
  g.setAttribute('colour',colours)
  g.setIndex([0,1,2,2,1,3])
  const up=new T.Vector3(),v=new T.Vector3()
  const params={up:triple(),wet:number(),air:number(),cabin:number(),
    /** The materials take care of the light, and only the glow in the air is left. */
    plain:number()}
  const shader=poolMaterial(shared,surface.texture,params)
  const mesh=new T.Mesh(g,shader),screen=new T.OrthographicCamera()
  mesh.frustumCulled=false
  let count=0,limit=80,sight=82
  // View position, reach, colour and power of each lamp in sight, then its distance squared.
  const pool=new Float32Array(POOL*9),order:number[]=[]
  let found=0
  function send(x:number,y:number,z:number,reach:number,watt:number,r:number,g:number,b:number){
    if(found===POOL)return
    v.set(x,y,z).applyMatrix4(camera.matrixWorldInverse)
    const lengthSq=v.lengthSq()
    if(v.z>reach||lengthSq>sight**2)return
    if(Math.abs(v.x)-reach>Math.max(0,reach-v.z)*shared.space.frustum.value.x*1.12)return
    const i=found++*9
    pool[i]=v.x;pool[i+1]=v.y;pool[i+2]=v.z;pool[i+3]=reach
    pool[i+4]=r;pool[i+5]=g;pool[i+6]=b;pool[i+7]=watt;pool[i+8]=lengthSq
  }
  // A busy street has more lamps than the pass draws. Keep the nearest and
  // draw in the fade, so the farthest lamp is dark before it drops out.
  function choose(){
    order.length=found
    for(let i=0;i<found;i++)order[i]=i*9
    let end=sight**2
    if(found>limit){
      order.sort((a,b)=>pool[a+8]-pool[b+8])
      end=pool[order[limit]+8]
    }
    for(let k=0;k<found&&count<limit;k++){
      const i=order[k]
      const weight=pool[i+7]*(1-T.MathUtils.smoothstep(pool[i+8],end*.573**2,end))
      if(weight<=.004)continue
      centres.setXYZW(count,pool[i],pool[i+1],pool[i+2],pool[i+3])
      colours.setXYZW(count,pool[i+4],pool[i+5],pool[i+6],weight)
      count++
    }
  }
  /** How freely the eye sees a lamp past the houses, from 0 to 1. */
  function open(x:number,y:number,z:number){
    const eye=camera.position,far=Math.hypot(x-eye.x,z-eye.z),steps=Math.floor((far-3)/3)
    let hidden=0
    for(let i=1;i<=steps&&hidden<3;i++){
      const t=i*3/far,u=eye.x+(x-eye.x)*t,w=eye.z+(z-eye.z)*t
      const row=tileAt(u,w),roofs=row?.house?.userData.skyline
      if(roofs&&roofs[Math.floor((w-row.tile.z)/4)*48+Math.floor((u-row.tile.x)/4)]>eye.y+(y-eye.y)*t)hidden++
    }
    return 1-hidden/3
  }
  let last:LightTile|undefined
  function tileAt(x:number,z:number){
    const within=({tile}:LightTile)=>x>=tile.x&&z>=tile.z&&x<tile.x+192&&z<tile.z+192
    if(last&&within(last))return last
    for(const row of city?.active.values()??[])if(within(row))return last=row
  }
  /** Hand the lamps to the materials, before the city is drawn. */
  function light(ctx:LightTime&CinemaFrame){
    const {lamps}=display
    if(!lamps||!city)return
    const {x,z}=camera.position,{cabin}=ctx
    lamps.wet.value=ctx.weather==='rain'?1-(ctx.below??0):0
    underLamps.wet.value=lamps.wet.value*ctx.night
    underLamps.snow.value=ctx.night
    headGlare.value=shared.film.value>0?10:1
    lamps.begin(camera.position)
    last=undefined
    const mirrored=(u:number,y:number,w:number)=>lamps.wet.value?open(u,y,w):0
    eachLamp(city,ctx,camera.position,shared.high.value>0,(u,y,w,reach,watt,r,g,b,ahead)=>{
      // The farthest are dark before they drop out.
      const far=1-T.MathUtils.smoothstep(Math.hypot(u-x,w-z),...GONE)
      if(watt*far>.004)lamps.add(u,y,w,reach,watt*far,r,g,b,mirrored(u,y,w),ahead)
    })
    if(city.layers.buildings.visible&&ctx.night>.005&&(ctx.below??0)<=.99){
      const closed=closedShops(ctx.hour)
      for(const {house,props} of city.active.values())for(const shops of [house?.userData.shops,props?.userData.shops])for(const [[u,y,w,reach,watt,r,g,b,ahead],shuts] of shops??[]){
        const far=1-T.MathUtils.smoothstep(Math.hypot(u-x,w-z),60,95)
        if(far>0)lamps.add(u,y,w,reach,watt*far*ctx.night*(shuts+.004>closed?1:closedLight),r,g,b,mirrored(u,y,w),ahead)
      }
    }
    lamps.car.value.set(cabin?.x??0,cabin?.y??0,cabin?.z??0,0)
    lamps.way.value.set(cabin?.tx??0,cabin?.tz??0,cabin?cabin.front?3.5:30:0,0)
    if(lamps.end())display.initTexture(lamps.picture)
    distant(ctx)
  }
  const far=display.lamps?.far,guessed=city?.roads&&farStreets(city.roads)
  // Tiles nearby have the lamps themselves, so only those with no posts need dots.
  const sheets=far&&[
    sheet(far.near,48,4096,()=>[
      ...[...city!.active.values()].flatMap(({lights,level})=>(lights??[]).map(lamp=>[lamp,(level??0)>1] as const)),
      ...[...city!.rata?.lamps??[],...city!.square.flatMap(({lamps})=>lamps??[])].map(lamp=>[lamp,false] as const)]),
    sheet(far.wide,200,24576,(x,z)=>[
      ...[...city!.active.values()].flatMap(({lights})=>(lights??[]).map(lamp=>[lamp,false] as const)),
      ...(guessed?.(x,z,2500,city!.active)??[]).map(lamp=>[lamp,true] as const)])]
  const dots=sheets&&new T.Group()
  if(dots&&sheets)dots.add(...sheets.map(one=>one.dots.mesh))
  /** A map of light and the dots of its lamps, drawn again when the eye has gone `apart` metres or the city has changed. */
  function sheet(map:LampMap,apart:number,most:number,lamps:(x:number,z:number)=>(readonly [lamp:Lamp,dot:boolean])[]){
    const dots=createLampDots(most,shared.haze)
    let drawn=-1,since=0,left:(readonly [lamp:Lamp,dot:boolean])[]|undefined
    return {dots,update(x:number,z:number,changed:number){
      const moved=map.off(x,z),jumped=drawn<0||moved>apart*4
      since++
      if(!left||jumped){
        // Tiles come one after another on a ride, so wait for some.
        if(moved<=apart&&(drawn===changed||since<apart*.6))return
        drawn=changed
        since=0
        map.begin(x,z)
        dots.begin()
        left=lamps(x,z)
      }
      // A few in each frame, so that a ride never waits for them. After a jump all at once.
      for(const [lamp,dot] of left.splice(jumped?0:-200)){
        map.add(lamp,WARM)
        if(dot)dots.add(lamp)
      }
      if(left.length)return
      left=undefined
      map.end()
      dots.end()
      display.initTexture(map.picture)
    }}
  }
  /** The lamps beyond those: their pools in maps, and their heads as dots. */
  function distant(ctx:LightTime){
    const on=!!city&&ctx.night>.005&&(ctx.below??0)<=.99
    if(far)far.level.value=on?ctx.night:0
    if(dots)dots.visible=on
    for(const one of sheets??[]){
      one.dots.night.value=ctx.night
      if(on)one.update(camera.position.x,camera.position.z,city.changed??0)
    }
  }
  /** The air also glows in the grid of mist.ts. Its cells are too coarse for the star around a lamp, which stays here. */
  function draw(ctx:LightTime,w:number,h:number){
    const wet=ctx.weather==='rain'?1:0
    count=found=0
    shared.spill.value=0
    // High keeps the row of lamps down the street lit.
    sight=shared.film.value>0?150:82
    limit=shared.film.value>0?COUNT:80
    const give=pooled(send),[,green,blue]=display.lamps?.lit.value?WARM:[1,1,1]
    if(city)eachLamp(city,ctx,camera.position,shared.high.value>0,(x,y,z,reach,watt,r,g,b,ahead)=>
      ahead===undefined?give(x,y,z,reach,watt,r,g*green,b*blue):give(x,y,z,reach,watt,r,g,b,ahead))
    choose()
    shared.spill.value=count?1:0
    if(!count)return
    used=performance.now()
    timer??=setTimeout(rest,REST)
    // Without light on surfaces, the soft glow in the air is left. Half the size is enough for it.
    const plain=!!display.lamps?.lit.value
    params.plain.value=plain?1:0
    map.setSize(plain?w>>1:w,plain?h>>1:h)
    if(!plain){
      surface.setSize(w,h)
      settle.draw(display,surface)
    }
    centres.needsUpdate=colours.needsUpdate=true
    g.instanceCount=count
    params.up.value.copy(up.set(0,1,0).transformDirection(camera.matrixWorldInverse))
    params.wet.value=wet
    // Metres of car beside the eye. The road starts just past the windscreen.
    params.cabin.value=ctx.cabin?ctx.cabin.front?3.5:30:0
    params.air.value=shared.film.value>0?ctx.night*(ctx.weather==='mist'?.0011:wet||ctx.weather==='snow'?.0007:.0003):0
    display.setRenderTarget(map)
    const alpha=display.getClearAlpha()
    display.getClearColor(vColor)
    display.setClearColor(0,0)
    try{display.render(mesh as unknown as T.Scene,screen)}
    finally{display.setClearColor(vColor,alpha)}
  }
  const vColor=new T.Color()
  function release(){
    // The street is dark without this chain.
    if(display.lamps)display.lamps.lit.value=false
    if(display.lamps)display.lamps.far.level.value=0
    if(dots)dots.visible=false
    underLamps.wet.value=underLamps.snow.value=0
    headGlare.value=1
    clearTimeout(timer)
    timer=undefined
    map.dispose()
    surface.dispose()
  }
  function dispose(){
    clearTimeout(timer)
    for(const resource of [g,shader,map,surface,settle])resource.dispose()
    for(const one of sheets??[])one.dots.dispose()
  }
  return {map,light,draw,dispose,release,dots}
}
