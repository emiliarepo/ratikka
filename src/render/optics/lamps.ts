import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,abs,acos,atan,attribute,clamp,cross,dot,exp,exp2,float,floor,inverseSqrt,ivec2,length,log2,max,min,mix,normalize,positionGeometry,pow,round,
  screenCoordinate,select,smoothstep,sqrt,step,texture,uint,uvec2,uvec4,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {four,number,triple} from '../gpu/nodes.js'
import {look,numberPicture,Pass,passPicture,pick,pictureNode,place} from '../gpu/passes.js'
import type {CinemaFrame,CinemaUniforms} from './cinema.js'
import type {Space} from './space.js'
import type {Season,SkyTime} from '../weather.js'
import {spills} from '../shop-hours.js'
import {LATEST} from '../mains.js'
import {LOOKS} from '../passing.js'
import {rainfall,wetness} from '../wetness.js'
import {GONE} from '../gpu/far-lamps.js'
import {POSTS,ROW,ULTRA,softPool,streetOf,streetPool,wayOf} from '../gpu/street-pool.js'
import {DIPS,FULL} from '../gpu/beam.js'
import {darkCar,overhead,passBy,headGlare,mirrors,underLamps,WARM,WINDOW} from '../gpu/lamplight.js'
import {createShopShade} from './shop-shade.js'
import {freeze,frost} from '../frost.js'
import {grit} from '../grit.js'
import {rainPast} from '../showers.js'
import {createDistantLamps} from './distant-lamps.js'
import {createDust} from './dust.js'
import {initialLevel} from '../levels.js'
import {SHOP_REACH,type Pane} from '../gpu/panes.js'
import type {Water} from './sea-lamps.js'
import type {Post} from './lamp-shade.js'
import type {LampPlaces} from './lamp-places.js'

export interface LightTime extends Pick<SkyTime,'weather'|'wet'|'turning'|'over'|'storm'|'mains'>,Partial<Pick<SkyTime,'time'>> {
  /** How far the eye is into a station deep underground, from 0 to 1. */
  below?:number
  night:number,hour:number,dynamicLamps?:readonly Lamp[],/** What shines without lighting the street, such as signals. Ice in the air mirrors it too. */glows?:readonly Lamp[],cabin?:{front:boolean}|null}
export type Lamp=readonly [x:number,y:number,z:number,reach:number,power:number,r:number,g:number,b:number,
  /** Direction of a beam, as an angle around the vertical. A lamp without one shines down. */
  ahead?:number,
  /** The size of a window. Only Ultra knows it. */
  pane?:Pane,
  /** How far the vehicle of a beam tips up, as the rise of its way for each metre. */
  tip?:number]
/** How far the wind has moved the light of a lamp that hangs, in metres. */
export const swaying=new WeakMap<Lamp,Readonly<{x:number;z:number}>>()
const beamReach=45,fullReach=110
/** The beam of a vehicle from its nose at x, y, z, towards tx, tz. */
export const headlight=(x:number,y:number,z:number,tx:number,tz:number,share:number,power=initialLevel.compact?510:40,tip=0):Lamp=>[x,y,z,beamReach,share*power,1,.96,.84,Math.atan2(tx,tz),undefined,tip]
/** Fraction of the beam reach at which the compact light map tests the height of the pool. */
export const beamCentre=.35
const nose=new T.Vector3(),forward=new T.Vector3()
/** The leading body can already be through a bend while the centre is still on the straight. `full` is the share of the full beam, from 0 to 1. */
export function cabBeams(sections:readonly {group:T.Object3D;length:number}[],share:number,compact:boolean,flip=false,full=0):Lamp[]{
  const {group,length}=sections[flip?sections.length-1:0],sign=flip?1:-1
  group.localToWorld(nose.set(0,1.05,sign*length/2))
  forward.set(0,0,sign).transformDirection(group.matrixWorld)
  const rise=compact?forward.y*beamReach*beamCentre:0
  // The compact map spreads the beam across a long pool. On lit
  // materials the same energy at one point would wash out wet rails.
  if(compact)return [headlight(nose.x,nose.y+rise,nose.z,forward.x,forward.z,share,510)]
  // Close to the nose each headlight has its own pool of light.
  const beams=[-.85,.85].map(side=>headlight(nose.x+forward.z*side,nose.y,nose.z-forward.x*side,forward.x,forward.z,share/2,undefined,forward.y))
  if(full>0)beams.push([nose.x,nose.y,nose.z,fullReach,share*full*300,1,.97,.9,Math.atan2(forward.x,forward.z),undefined,forward.y])
  return beams
}
/** How bright the face of a shop window is, for each watt and metre of its lamp. */
const SHOP=1.8
/** The light out of a window at x, y, z that faces tx, tz. Some shops have cooler light than others. */
export function window(x:number,y:number,z:number,tx:number,tz:number,wide:number,cool:number):Lamp{
  const [watt,r,g,b]=cool>.9?[14,.9,.95,1]:[16,1,.63+cool*.19,.32+cool*.3],turn=Math.atan2(tx,tz)+WINDOW
  // On Ultra its light has the colour of the glass that one sees.
  return initialLevel.passes===3?[x,y,z,SHOP_REACH,wide*watt,r,Math.max(g,cool>.9?0:.7+cool*.12),Math.max(b,cool>.9?0:.41+cool*.21),turn,[wide/2,1.05,SHOP/wide,Math.max(1,Math.round(wide/1.6))]]:[x,y,z,7.5,wide*watt,r,g,b,turn]
}
/** The window of a shop, and its plan in `shop-hours.ts`, or the share of shops that are shut when this one shuts. */
export type ShopLight=readonly [lamp:Lamp,plan:number]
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
  eastTrack?:{lamps:readonly Lamp[]}
  metrosilta?:{lamps?:readonly Lamp[]}
  layers:{landmarks:Visible,buildings:Visible,objects:Visible}
  square:readonly {group:Visible,lamps?:readonly Lamp[]}[]
  active:ReadonlyMap<string,LightTile>
  rata?:{lamps:readonly Lamp[]}|null
  /** Lamps on the poles that carry the wires. The register of street lamps does not have them. */
  poles?:readonly Lamp[]
  /** Every street lamp of the region, once `lamps.rc` is here. */
  places?:LampPlaces
  /** Counts the tiles that came, went or changed. */
  changed?:number
}
/** What the lamps read of the picture and its time. */
interface Inputs {
  space:Space
  spill:{value:number}
  high:N;film:N;skyFill:V3;haze:N;water?:Water
  /** On Ultra, how much shows of what is so many metres along the view, over the finished picture. */
  over?:(ahead:F)=>F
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

/** Places around a point, in points of half the picture. Every row and column has one, so that no wire fits between them. */
export const AROUND:readonly (readonly [x:number,y:number])[]=[[0,0],[2,1],[-2,-1],[-1,2],[1,-2],[2,2],[-2,-2],[2,-2],[-2,2]]
/** The farthest metres around each point, at half resolution. The next step takes the nearest of these around each point. So whatever has no room for
 * all places of `AROUND` disappears as a whole, wires that cross too, and what is larger stays as it is up to its edge. */
function farthestNode({pixel,size,rangeAt}:Space){
  return Fn(()=>{
    const uv=vec2(screenCoordinate.x,size.y.mul(.5).sub(screenCoordinate.y)).mul(pixel).mul(2).toVar()
    return vec4(AROUND.map(([x,y])=>rangeAt(uv.add(vec2(x,y).mul(pixel).mul(2)))).reduce<F>((far,at)=>max(far,at),float(0)),0,0,1)
  })()
}
/** How far the air reaches in each pixel, past thin wires, and how the rain in it shines. Resolved once at half resolution,
 * so that glows which overlap need one load each. */
function airMetresNode({pixel,size,ray}:Space,farthest:T.Texture,{past,gone}:{past:V4;gone:N}){
  const far=pictureNode(farthest)
  // Rain that falls past the eye along one way comes from one point of the picture and goes to another. Streaks lie on
  // the lines between the two, and near ones go by faster.
  const noise=texture(grit)
  const curtain=(uv:V2)=>{
    const way=past.xyz.toVar(),sight=normalize(ray(uv)).toVar(),along=dot(sight,way).toVar()
    const side=normalize(vec3(1,0,0).sub(way.mul(way.x))).toVar(),turn=atan(dot(sight,cross(way,side)),dot(sight,side)).div(2*Math.PI).toVar(),down=acos(clamp(along,-1,1)).toVar()
    const layer=(repeats:number,metres:number,shift:number)=>{
      const at=vec2(turn.mul(repeats),down.mul(.21).sub(gone.mul(.21/metres)).add(shift))
      return smoothstep(.58,.92,(noise.sample(at).level(float(0)) as unknown as V4).r)
    }
    return layer(15,8,.13).add(layer(21,19,.57).mul(.8)).mul(smoothstep(.2,.6,sqrt(max(0,one.sub(along.mul(along))))))
  }
  return Fn(()=>{
    const uv=vec2(screenCoordinate.x,size.y.mul(.5).sub(screenCoordinate.y)).mul(pixel).mul(2).toVar()
    // The air glows evenly past a wire. Without that the few points of one lose the glow behind them, and a broken dark band runs up the sky.
    const last=floor(size.mul(.5)).sub(1).max(0).toVar()
    const metres=AROUND.map(([x,y])=>(far.load(ivec2(screenCoordinate.xy.floor().add(vec2(x,y)).clamp(vec2(0),last))) as unknown as V4).r).reduce<F>((near,at)=>min(near,at),float(1e9)).toVar()
    const streaks=one.toVar()
    If(past.w.greaterThan(0).and(metres.greaterThan(5)),()=>{streaks.addAssign(past.w.mul(curtain(uv).mul(.85).sub(.29)))})
    return vec4(metres,streaks,0,1)
  })()
}

function poolVertex(frustum:V4,centre:V4){
  return Fn(()=>{
    const z=centre.z.negate().toVar(),p=centre.xy.div(max(z,.1)).toVar()
    // Project the sphere conservatively from tangent bounds. The near
    // hemisphere may intersect the eye when standing below a street lamp.
    const h=abs(p).add(1).mul(centre.w).div(max(z.sub(centre.w),.001)).toVar()
    const edge=(q:V2)=>clamp(q.div(frustum.xy).sub(frustum.zw),vec2(-1),vec2(1))
    return vec4(mix(edge(p.sub(h)),edge(p.add(h)),positionGeometry.xy),0,1)
  })()
}

/** Atmospheric lamp glow alone, for WebGPU where lit materials already light every surface. */
function airMaterial({frustum,pixel,size,ray}:Space,metresMap:T.Texture,air:N){
  const depths=pictureNode(metresMap)
  const centre=attribute<'vec4'>('centerView','vec4'),source=varying(centre).setInterpolation('flat','first') as unknown as V4
  const emission=varying(attribute<'vec4'>('colour','vec4')).setInterpolation('flat','first') as unknown as V4
  const material=new NodeMaterial()
  material.name='Lamp glow'
  Object.assign(material,{blending:T.AdditiveBlending,premultipliedAlpha:true,transparent:true,depthWrite:false,depthTest:false,fog:false,lights:false})
  material.vertexNode=poolVertex(frustum,centre)
  material.fragmentNode=Fn(()=>{
    const uv=vec2(screenCoordinate.x,size.y.mul(.5).sub(screenCoordinate.y)).mul(pixel).mul(2)
    const found=(depths.load(ivec2(screenCoordinate.xy)) as unknown as V4).toVar(),metres=found.r
    const p=ray(uv).mul(metres).toVar(),reach=source.w.mul(source.w)
    const range=length(p).toVar(),push=glowPush(source.xyz).toVar(),lamp=source.xyz.mul(push).toVar()
    const far=range.mul(push).toVar(),along=dot(lamp,p.div(range)).toVar()
    const h2=max(.03,dot(lamp,lamp).sub(along.mul(along))).toVar(),edge=max(0,one.sub(h2.div(reach))).toVar(),h=sqrt(h2).toVar()
    return vec4(emission.rgb.mul(emission.w.mul(air).mul(edge).mul(edge).mul(atan(far.sub(along).div(h)).add(atan(along.div(h)))).div(h)).mul(found.g),1)
  })()
  return material
}

// One instanced quad per visible pool. Recover local surface position from the
// resolved scene depth. These lights neither add shadow passes nor introduce a
// new shader variant every time the number of nearby lamps changes.
function poolMaterial({space,high,film,skyFill,car}:Inputs,map:T.Texture,own:{up:V3;wet:N;air:N;cabin:N}){
  const {frustum,pixel,size,ray,image}=space,{up,wet,air,cabin}=own,surface=pictureNode(map)
  const centre=attribute<'vec4'>('centerView','vec4'),source=varying(centre).setInterpolation('flat','first') as unknown as V4
  const emission=varying(attribute<'vec4'>('colour','vec4')).setInterpolation('flat','first') as unknown as V4
  const material=new NodeMaterial()
  material.name='Lamp pools'
  // The small picture of a phone has no alpha, so WebGPU refuses a blend that reads it. It is always 1 here.
  Object.assign(material,{blending:T.AdditiveBlending,premultipliedAlpha:true,transparent:true,depthWrite:false,depthTest:false,fog:false,lights:false})
  material.vertexNode=poolVertex(frustum,centre)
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
    const uv=vec2(screenCoordinate.x,size.y.sub(screenCoordinate.y)).mul(pixel).toVar()
    const b=uvec4(pick(surface,uv,size).mul(255).add(.5)).toVar()
    const packed=b.x.shiftLeft(uint(24)).bitOr(b.y.shiftLeft(uint(16))).bitOr(b.z.shiftLeft(uint(8))).bitOr(b.w).toVar()
    const east=packed.shiftRight(uint(9)).bitAnd(uint(511)).toVar(),leaves=east.equal(uint(511)).toVar()
    const metres=exp2(float(packed.shiftRight(uint(18))).mul(12/16383)).sub(1).toVar()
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
      const range=length(p).toVar(),push=glowPush(source.xyz).toVar(),lamp=source.xyz.mul(push).toVar()
      const far=range.mul(push).toVar(),along=dot(lamp,p.div(range)).toVar()
      const h2=max(.03,dot(lamp,lamp).sub(along.mul(along))).toVar(),edge=max(0,one.sub(h2.div(reach))).toVar(),h=sqrt(h2).toVar()
      out.assign(emission.rgb.mul(emission.w.mul(air).mul(edge).mul(edge).mul(atan(far.sub(along).div(h)).add(atan(along.div(h)))).div(h)))
    })
    // The tram's own roof keeps street lamps off its desk, seats and floor.
    const height=dot(p,up).add(car.pane.w).toVar()
    const roofed=cabin.greaterThan(0).and(abs(dot(p,car.carSide.xyz).add(car.carSide.w)).lessThan(1.5)).and(height.greaterThan(.25)).and(height.lessThan(3.9))
      .and(abs(dot(p,car.carAhead.xyz)).lessThan(cabin))
    If(d.lessThan(reach).and(roofed.not()),()=>{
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
const lampPicture=(display:Pick<Display,'api'|'hasFeature'|'limitedMemory'>)=>passPicture(
  display.limitedMemory&&(display.api!=='WebGPU'||display.hasFeature('rg11b10ufloat-renderable'))?{format:T.RGBFormat,type:T.UnsignedInt101111Type}:{})

type Pool=(x:number,y:number,z:number,reach:number,watt:number,r:number,g:number,b:number)=>void
/** Dipped beams reach the road some way ahead. Side windows light the
 * pavement just outside the glass, including those of a passing tram. */
export const pooled=(give:Pool)=>(...[x,y,z,reach,watt,r,g,b,ahead]:Lamp)=>{
  if(ahead===undefined)return give(x,y,z,reach,watt,r,g,b)
  if(ahead>4){
    const facing=ahead-WINDOW
    return give(x+Math.sin(facing),y,z+Math.cos(facing),reach*.73,watt*.42,r,g,b)
  }
  // A driver only has the full beam on in clear air.
  if(reach>FULL)return
  // Air lights up little before the lamps of a car, as they shine down.
  give(x+Math.sin(ahead)*reach*.2,y,z+Math.cos(ahead)*reach*.2,reach*.38,watt*(reach===DIPS?.006:.0163),r,g,b)
}
/** Service lights are independent of street lighting and the clock. */
export function nearServiceLights(city:LightCity,eye:T.Vector3){
  const close=([x,,z]:Lamp)=>Math.abs(x-eye.x)<REACH&&Math.abs(z-eye.z)<REACH
  return city.eastTrack?.lamps.some(close)||city.metrosilta?.lamps?.some(close)
}
/** Shop windows follow the same closing hours as the glass in the facade. */
export function eachShop(city:LightCity,ctx:LightTime,eye:T.Vector3,visit:(...lamp:Lamp)=>void){
  if(!city.layers.buildings.visible||ctx.night<=.005||(ctx.below??0)>.99)return
  for(const row of city.active.values()){
    openShops(row.house?.userData.shops,ctx,eye,visit)
    openShops(row.props?.userData.shops,ctx,eye,visit)
  }
}
/** This passes over every window of the city in every frame. Most are far away, so it looks at the place first and takes nothing apart. */
function openShops(shops:readonly ShopLight[]|undefined,ctx:LightTime,eye:T.Vector3,visit:(...lamp:Lamp)=>void){
  if(shops)for(let i=0;i<shops.length;i++){
    const lamp=shops[i][0],x=lamp[0],z=lamp[2],dx=x-eye.x,dz=z-eye.z
    if(dx>95||dx< -95||dz>95||dz< -95)continue
    const far=1-T.MathUtils.smoothstep(Math.hypot(dx,dz),60,95),plan=shops[i][1]
    // The sign over the window has the same number, so both come back together.
    const late=plan*.618%1*LATEST
    if(far>0)visit(x,lamp[1],z,lamp[3],lamp[4]*far*(ctx.mains?.(x,z,late)??1)*ctx.night*spills(plan,ctx.hour),lamp[5],lamp[6],lamp[7],lamp[8],lamp[9])
  }
}
/** Lamps are lit before the last daylight is gone. On Ultra shops and trams burn in full by then. */
export const lit=(night:number)=>initialLevel.passes===3?Math.max(night,T.MathUtils.smoothstep(night,.02,.5)):night
/** How much of the pool of a street lamp shows on dry ground. When the sun has just set the sky still gives ten times the light of the lamp, so the lamp
 * shines and its pool only begins. Three degrees further down they are alike. Wet ground is dark, and shows the lines of the lamps from the start. */
export const poolAt=(night:number,wet:number)=>initialLevel.passes===3?T.MathUtils.lerp(T.MathUtils.smoothstep(night,.3,1),lit(night),wet):night
const TILE=192,known=new WeakMap<Lamp,number>(),onWires=new WeakMap<readonly Lamp[],Map<string,Lamp[]>>()
/** The lamps on poles, by their tile. */
function wired(poles:readonly Lamp[]){
  let tiles=onWires.get(poles)
  if(!tiles){
    onWires.set(poles,tiles=new Map())
    for(const lamp of poles){
      const key=Math.floor(lamp[0]/TILE)+'_'+Math.floor(lamp[2]/TILE),row=tiles.get(key)
      if(row)row.push(lamp)
      else tiles.set(key,[lamp])
    }
  }
  return tiles
}
/** Which way the street of a lamp runs, as `wayOf` keeps it. It goes by the list of the whole city, so it stays the same while tiles come and go. Until that is here no lamp knows its street. */
export function wayAt(city:Pick<LightCity,'places'|'poles'>,lamp:Lamp){
  let way=known.get(lamp)
  if(way===undefined){
    if(!city.places)return wayOf(0,0)
    const [x,,z]=lamp,poles=city.poles&&wired(city.poles),around:Lamp[]=[]
    for(let k=Math.floor((z-ROW)/TILE);k<=(z+ROW)/TILE;k++)for(let i=Math.floor((x-ROW)/TILE);i<=(x+ROW)/TILE;i++)
      around.push(...city.places(i+'_'+k)??[],...poles?.get(i+'_'+k)??[])
    const {turn,sure}=streetOf(x,z,around)
    known.set(lamp,way=wayOf(turn,sure))
  }
  return way
}
/** Every lamp that is lit around the eye, with its power now. The lanterns of streets go to `street`, with the way of their street. */
export function eachLamp(city:LightCity,ctx:LightTime,eye:T.Vector3,shownOnly:boolean,visit:(...lamp:Lamp)=>void,street?:(way:number,...lamp:Lamp)=>void){
  const post=(lamp:Lamp,x:number,z:number)=>{
    const y=lamp[1],r=lamp[5],g=lamp[6],b=lamp[7],reach=lamp[3]*streetPool.reach,power=lamp[4]*(ctx.mains?.(x,z)??1)*ctx.night*streetPool.power
    if(street)street(wayAt(city,lamp),x,y,z,reach,power,r,g,b)
    else visit(x,y,z,reach,power,r,g,b)
  }
  const glow=Math.max(ctx.night,rainfall(ctx)*.94)
  // A station deep underground has its own light.
  if((ctx.below??0)>.99)return
  if(nearServiceLights(city,eye)){
    for(const lamps of [city.eastTrack?.lamps,city.metrosilta?.lamps])for(const [i,[x,y,z,reach,watt,...rest]] of (lamps??[]).entries()){
      // Every fifth lamp of a station hangs on a battery.
      const left=Math.max(ctx.mains?.(x,z)??1,i%5===2?.35:0)
      if(left>0)visit(x,y,z,reach,watt*left,...rest)
    }
  }
  if(glow<=.002)return
  // What moves comes first, as a square of the ground has room for only so many.
  for(const lamp of ctx.dynamicLamps??[])visit(...lamp)
  for(const [x,y,z,range,power,r,g,b] of city.rata?.lamps??[])visit(x,y,z,range,ctx.night*power*(ctx.mains?.(x,z)??1),r,g,b)
  if(city.layers.landmarks.visible)for(const item of city.square)
    if(item.group.visible&&item.lamps)for(const [x,y,z,range,power,r,g,b] of item.lamps)visit(x,y,z,range,glow*power*(ctx.mains?.(x,z)??1),r,g,b)
  if(!city.layers.objects.visible||ctx.night<=.005)return
  for(const lamp of city.poles??[])if(Math.abs(eye.x-lamp[0])<REACH&&Math.abs(eye.z-lamp[2])<REACH)post(lamp,lamp[0],lamp[2])
  for(const row of city.active.values()){
    // Posts are only drawn close by, but a lamp lights the street long before.
    const lamps=row.lights??(shownOnly&&row.props?.visible===false?undefined:row.props?.userData.lamps)
    if(!lamps||Math.abs(eye.x-row.tile.x-96)>REACH+96||Math.abs(eye.z-row.tile.z-96)>REACH+96)continue
    for(const lamp of lamps){
      const sways=swaying.get(lamp)
      post(lamp,lamp[0]+(sways?.x??0),lamp[2]+(sways?.z??0))
    }
  }
}

/** Finds the tile of a place. */
function tilesOf(city:LightCity|undefined){
  let last:LightTile|undefined
  return (x:number,z:number)=>{
    const within=({tile}:LightTile)=>x>=tile.x&&z>=tile.z&&x<tile.x+192&&z<tile.z+192
    if(last&&within(last))return last
    const direct=city?.active.get(Math.floor(x/192)+'_'+Math.floor(z/192))
    if(direct&&within(direct))return last=direct
    for(const row of city?.active.values()??[])if(within(row))return last=row
  }
}
/** Whether a house stands so high over a place that a lamp there would hang in it, as far as the 4 m of the skyline tell. */
export function housed(city:LightCity|undefined){
  const tileAt=tilesOf(city)
  return (x:number,y:number,z:number)=>{
    const row=tileAt(x,z),roofs=row?.house?.userData.skyline
    return !!roofs&&roofs[Math.floor((z-row.tile.z)/4)*48+Math.floor((x-row.tile.x)/4)]>y
  }
}
/** How freely the eye sees a lamp past the houses, from 0 to 1. */
export function sightline(city:LightCity|undefined){
  const tileAt=tilesOf(city)
  return (eye:T.Vector3,x:number,y:number,z:number)=>{
    const far=Math.hypot(x-eye.x,z-eye.z),steps=Math.floor((far-3)/3)
    let hidden=0
    for(let i=1;i<=steps&&hidden<3;i++){
      const t=i*3/far,u=eye.x+(x-eye.x)*t,w=eye.z+(z-eye.z)*t
      const row=tileAt(u,w),roofs=row?.house?.userData.skyline
      if(roofs&&roofs[Math.floor((w-row.tile.z)/4)*48+Math.floor((u-row.tile.x)/4)]>eye.y+(y-eye.y)*t)hidden++
    }
    return 1-hidden/3
  }
}

/** Single lamps end this many metres from the eye. */
const REACH=180
const COUNT=160,POOL=1024,REST=20_000
/** Metres of roofs that can keep the sun from the air around the eye, and how bright a crystal gleams in it. */
const SHADED=220,GLINT=7
export function localLights(display:Display,camera:T.PerspectiveCamera,
                            city:LightCity|undefined,shared:Inputs){
  const map=lampPicture(display),surface=numberPicture({type:T.UnsignedByteType})
  const airMetres=numberPicture({type:T.FloatType,format:T.RGFormat})
  // Both take memory from the first lit lamp until lamps have been off for a while.
  // A timer also covers a pause or a setting that skips this pass.
  let glint=0
  let used=0,timer:ReturnType<typeof setTimeout>|undefined
  function rest(){
    const left=used+REST-performance.now()
    timer=left>0?setTimeout(rest,left):undefined
    if(timer)return
    map.dispose()
    surface.dispose()
    airMetres.dispose()
    farthest.dispose()
  }
  const settle=new Pass('Lit surface',surfaceNode(shared.space))
  const rain={past:four(),gone:number()}
  const farthest=numberPicture({type:T.FloatType,format:T.RedFormat}),spread=new Pass('Farthest metres',farthestNode(shared.space))
  const airDepth=new Pass('Air metres',airMetresNode(shared.space,farthest.texture,rain))
  const g=new T.InstancedBufferGeometry()
  const centres=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(T.DynamicDrawUsage)
  const colours=new T.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,1,1,0],3))
  g.setAttribute('centerView',centres)
  g.setAttribute('colour',colours)
  g.setIndex([0,1,2,2,1,3])
  const up=new T.Vector3(),v=new T.Vector3()
  const params={up:triple(),wet:number(),air:number(),cabin:number()}
  const shader=poolMaterial(shared,surface.texture,params)
  const airShader=airMaterial(shared.space,airMetres.texture,params.air)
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
  const shade=city&&initialLevel.passes===3?createShopShade(city):undefined
  /** The street lamps around the eye that may throw shadows. */
  const near:Post[]=[]
  /** Hand the lamps to the materials, before the city is drawn. */
  function light(ctx:LightTime&CinemaFrame&{season?:Season}){
    const {lamps}=display
    near.length=0
    if(!lamps||!city)return
    const {x,z}=camera.position,{cabin}=ctx
    lamps.wet.value=wetness(ctx)*(1-(ctx.below??0))
    lamps.film.value=ctx.season==='winter'?0:lamps.wet.value
    underLamps.wet.value=lamps.wet.value*ctx.night
    underLamps.snow.value=ctx.night
    headGlare.value=shared.film.value>0?3:1
    lamps.begin(camera.position)
    freeze(ctx)
    darkCar(ctx.below)
    const open=sightline(city)
    // No ice floats in a warm hall.
    const icy=!!dust&&frost.value>0&&ctx.night>.005&&(ctx.inHall??0)<.5
    if(dust){
      // In the shade of a house nothing glitters.
      const {sunDir,sunlight,sunBright}=shared.water!.u,{x:sx,y:sy,z:sz}=sunDir.value,sunny=frost.value>0&&sunBright.value>.02&&(ctx.inHall??0)<.5
      glint+=((sunny&&sy>.005?open(camera.position,x+sx*SHADED,camera.position.y+sy*SHADED,z+sz*SHADED):0)-glint)*.06
      if(!sunny)glint=0
      dust.sun.value.copy(sunDir.value)
      dust.shine.value.copy(sunlight.value).multiplyScalar(glint>.004?glint*sunBright.value*GLINT:0)
      dust.mesh.visible=icy||glint>.004
      dust.night.value=ctx.night
      dust.room.value=cabin?1.9:.7
      dust.time.value=ctx.time%4096
      dust.begin()
    }
    const mirror=(u:number,y:number,w:number,watt:number,r:number,g:number,b:number)=>{
      if(icy)dust?.add(u-x,y-camera.position.y,w-z,watt,r,g,b)
    }
    // The light of a closed sky by day drowns them.
    const sooner=ctx.night>0?lit(ctx.night)/ctx.night:1,base=POSTS*(initialLevel.passes===3?ULTRA*(1-.6*shared.water!.u.lid.value):1),posts=base*sooner
    const ground=poolAt(ctx.night,ctx.season==='winter'?0:wetness(ctx)),pools=ctx.night>0?base*ground/ctx.night:base
    const mirrored=(u:number,y:number,w:number,ahead?:number)=>lamps.wet.value&&mirrors(u-x,w-z,ahead)?open(camera.position,u,y,w):0
    const ultra=initialLevel.passes===3,give=(way:number,...[u,y,w,reach,watt,r,g,b,ahead,pane,tip]:Lamp)=>{
      if(cabin&&ahead===undefined){
        if(cabin.front)overhead(camera.position,u,y,w,reach,watt,g<r*.5)
        else passBy(camera.position,u,y,w,watt)
      }
      // The farthest are dark before they drop out.
      const far=1-T.MathUtils.smoothstep(Math.hypot(u-x,w-z),...GONE)
      if(watt*far>.004){
        const [wide,power]=way?softPool(reach,watt):[reach,watt]
        if(way){
          const all=power*far*pools
          near.push([u,y,w,Math.round(wide*16)/16,r*all,g*all*WARM[1],b*all*WARM[2],way])
        }
        lamps.add(u,y,w,wide,power*far*(way?pools:ahead===undefined?posts:sooner),r,g,b,mirrored(u,y,w,ahead),ahead,pane,way,tip)
      }
      mirror(u,y,w,ahead===undefined?watt*far:watt,r,g*(ahead===undefined?WARM[1]:1),b*(ahead===undefined?WARM[2]:1))
    }
    eachLamp(city,ctx,camera.position,shared.high.value>0,(...lamp)=>give(0,...lamp),ultra?give:undefined)
    shade?.gather(ctx)
    eachShop(city,ctx,camera.position,(u,y,w,reach,watt,r,g,b,ahead,pane)=>{
      lamps.add(u,y,w,reach,watt*1.65*sooner,r,g,b,mirrored(u,y,w,ahead),ahead,shade?shade.before(u,y,w,reach,watt,r,g,b,ahead,pane):pane)
      mirror(u,y,w,watt,r,g,b)
    })
    for(const [u,y,w,,watt,r,g,b] of icy?ctx.glows??[]:[])mirror(u,y,w,watt,r,g,b)
    dust?.end()
    lamps.car.value.set(cabin?.x??0,cabin?.y??0,cabin?.z??0,0)
    lamps.way.value.set(cabin?.tx??0,cabin?.tz??0,cabin?cabin.front?3.5:30:0,0)
    if(lamps.end()){
      display.initTexture(lamps.picture)
      if(lamps.air?.count.value)display.compute(lamps.air.work)
    }
    distant?.update(camera.position,ctx.night>.005&&(ctx.below??0)<=.99?ctx.night:0,
      {over:ctx.over,time:ctx.time,ground})
  }
  const dust=city&&display.lamps&&!initialLevel.compact&&initialLevel.detail===2?createDust(shared.over):undefined
  const distant=city&&display.lamps&&createDistantLamps(display,city,display.lamps.far,shared.haze,2500,WARM,shared.water)
  /** The glow of lamps in the air. The grid of mist.ts leaves it out, because its cells are wider than a lamp. */
  function draw(ctx:LightTime,w:number,h:number){
    const wet=wetness(ctx)
    count=found=0
    shared.spill.value=0
    const air=shared.film.value>0?ctx.night*(ctx.turning??LOOKS[ctx.weather]).air*(1-.5*frost.value):0
    // Without light on surfaces, the soft glow in the air is left. When the air is dry or dark, nothing draws at all.
    const plain=!!display.lamps?.lit.value
    if(plain&&air<=0)return
    // High keeps the row of lamps down the street lit.
    sight=shared.film.value>0?150:82
    limit=shared.film.value>0?COUNT:80
    const give=pooled(send),[,green,blue]=WARM
    if(city)eachLamp(city,ctx,camera.position,shared.high.value>0,(x,y,z,reach,watt,r,g,b,ahead)=>
      ahead===undefined?give(x,y,z,reach,watt,r,g*green,b*blue):give(x,y,z,reach,watt,r,g,b,ahead))
    if(city&&!plain)eachShop(city,ctx,camera.position,give)
    choose()
    shared.spill.value=count?1:0
    if(!count)return
    used=performance.now()
    timer??=setTimeout(rest,REST)
    const width=plain?Math.max(1,w>>1):w,height=plain?Math.max(1,h>>1):h
    map.setSize(width,height)
    if(plain){
      airMetres.setSize(width,height)
      const {way,amount,gone}=rainPast
      v.copy(way).transformDirection(camera.matrixWorldInverse)
      rain.past.value.set(v.x,v.y,v.z,amount)
      rain.gone.value=gone
      farthest.setSize(width,height)
      spread.draw(display,farthest)
      airDepth.draw(display,airMetres)
      mesh.material=airShader
    }else{
      surface.setSize(w,h)
      settle.draw(display,surface)
      mesh.material=shader
    }
    centres.needsUpdate=colours.needsUpdate=true
    g.instanceCount=count
    params.air.value=air*(1-wet*.25)
    if(!plain){
      params.up.value.copy(up.set(0,1,0).transformDirection(camera.matrixWorldInverse))
      params.wet.value=wet
      // Metres of car beside the eye. The road starts just past the windscreen.
      params.cabin.value=ctx.cabin?ctx.cabin.front?3.5:30:0
    }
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
    distant?.off()
    if(dust)dust.mesh.visible=false
    underLamps.wet.value=underLamps.snow.value=0
    headGlare.value=1
    clearTimeout(timer)
    timer=undefined
    map.dispose()
    surface.dispose()
    airMetres.dispose()
    farthest.dispose()
  }
  function dispose(){
    clearTimeout(timer)
    for(const resource of [g,shader,airShader,map,surface,airMetres,farthest,settle,spread,airDepth])resource.dispose()
    distant?.dispose()
    dust?.dispose()
  }
  return {map,posts:near,light,draw,dispose,release,dots:distant?.dots,dust:dust?.mesh}
}
