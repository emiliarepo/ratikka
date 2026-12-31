import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {attribute,cameraPosition,cos,cross,exp,float,floor,fract,hash,int,ivec2,max,mix,normalize,positionGeometry,sin,smoothstep,texture,uint,varying,vec3,vec4} from 'three/tsl'
import {number} from './gpu/nodes.js'
import {LAND_ENDS} from './land.js'
import type {Exposure} from '../core/exposure.js'
import type {SkyUniforms} from './weather.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
type Light=Pick<SkyUniforms,'night'|'sunBright'|'sunlight'|'skyMid'|'haze'>
const ROW=256
/** How far the glow of a streak reaches, in half widths. */
const REACH=6
/** The lit windows and the paint of a tram, the light rail, a train, the Metro and the player's own vehicle. */
const SALOONS=[[1,.52,.13],[.16,.95,.62],[.30,.24,.58],[1,.34,.06],[.03,.42,1]] as const,LIVERIES=[[.10,.62,.26],[.05,.62,.58],[.42,.22,.56],[1,.30,.04],[.03,.42,1]] as const
/** Which of them is the player's. */
export const OWN=4

/** Metres above the sea between which the glow of a hidden street begins to show over the roofs. */
const OVER=[90,280] as const

/** A strip of light along a road or a track, seen from afar. It is never thinner than a point of the picture, and pays for that with its strength. */
function strips(count:number,u:Light,ends:readonly [number,number]=LAND_ENDS,over:readonly [number,number]=OVER){
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  g.instanceCount=count
  const pixel=number(.001),least=number(.62),amount=number(0),risen=number(0),bright=number(1)
  const sheet=(depthTest:boolean)=>{
    const material=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,depthTest,side:T.DoubleSide,fog:false}),mesh=new T.Mesh(g,material)
    Object.assign(material,{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
    return Object.assign(mesh,{frustumCulled:false,renderOrder:6000})
  }
  // From high above the houses hide most streets. What shines in them still shows as a glow over the roofs.
  const mesh=sheet(true),glow=sheet(false)
  mesh.add(glow)
  return {g,mesh,least,
    /** `along` is the way it runs at this end, and `half` its real width to each side. A `solid` one is a single line from nearby too. */
    lay(place:V3,along:V3,half:F,solid:F=float(0)){
      const eye=cameraPosition.sub(place).toVar(),away=eye.length().toVar(),across=normalize(cross(along,eye)).toVar(),side=positionGeometry.y
      const width=max(half,away.mul(pixel).mul(least)).toVar(),thick=away.mul(u.haze)
      mesh.material.positionNode=glow.material.positionNode=place.add(across.mul(side.mul(REACH).mul(width)))
      const d=varying(side.mul(REACH)).abs()
      const real=varying(half.div(width)).toVar(),near=smoothstep(.75,1,real).mul(float(1).sub(varying(solid)))
      return {
        // From nearby a streak falls apart into the thin threads of single lamps.
        core:float(1).sub(smoothstep(.6,1.35,d)).mul(mix(float(1),smoothstep(-.1,1,cos(d.mul(9))).mul(1.15),near)),
        halo:exp(d.mul(-1.05)).mul(float(1).sub(smoothstep(REACH*.55,REACH,d))).mul(mix(float(1),float(.3),near)),
        /** How much of the drawn width is real. */
        real,
        /** 1 where it runs towards the eye, and -1 away from it. */
        facing:varying(along.dot(eye.div(away)) as unknown as F),
        /** What the air leaves of it. A streak right before the eye would only be a bar across the picture, and one beyond
         * the last land that is drawn would run out over the sea. */
        clear:varying(exp(thick.mul(thick).negate()).mul(smoothstep(30,150,away)).mul(float(1).sub(smoothstep(...ends,away)))),
      }
    },
    /** `lit` is added to the picture, and `cover` hides what is behind. `over` is what rises out of a street. */
    paint(lit:V3,cover:F,over:V3){
      mesh.material.colorNode=vec4(lit.mul(amount).mul(bright),cover.mul(amount)) as unknown as Node<'vec4'>
      glow.material.colorNode=vec4(over.mul(amount).mul(bright).mul(risen),0) as unknown as Node<'vec4'>
    },
    /** `more` is how much brighter lamps are than the rest of a dark picture. */
    look(camera:T.PerspectiveCamera,height:number,strength:number,more:number){
      bright.value=more
      pixel.value=2*Math.tan(camera.fov*Math.PI/360)/Math.max(1,height)
      amount.value=strength
      risen.value=T.MathUtils.smoothstep(camera.position.y,...over)
      mesh.visible=strength>.001
      glow.visible=risen.value>0
    },
    dispose(){g.dispose();mesh.material.dispose();glow.material.dispose()}}
}

/** The streaks that vehicles leave on their tracks, for a camera with an open shutter. */
export function createTrails(exposure:Exposure,u:Light){
  const n=exposure.kinds.length,strip=strips(n,u),rows=Math.ceil(exposure.count/ROW),spots=new Float32Array(4*ROW*rows),light=new Float32Array(2*ROW*rows)
  spots.set(exposure.spots.subarray(0,4*exposure.count))
  const nearest=(map:T.DataTexture)=>{map.minFilter=map.magFilter=T.NearestFilter;map.needsUpdate=true;return map}
  const places=nearest(new T.DataTexture(spots,ROW,rows,T.RGBAFormat,T.FloatType)),lights=nearest(new T.DataTexture(light,ROW,rows,T.RGFormat,T.FloatType))
  const link=new Float32Array(3*n)
  for(let i=0;i<n;i++)link.set([exposure.links[2*i],exposure.links[2*i+1],exposure.kinds[i]],3*i)
  strip.g.setAttribute('link',new T.InstancedBufferAttribute(link,3))
  /** How quickly light fills the film. */
  const gain=number(10)
  const ends=attribute<'vec3'>('link','vec3'),end=positionGeometry.x,own=ends.z.sub(OWN).abs().lessThan(.5).select(float(1),float(0)).toVar()
  const at=(map:T.Texture,i:F)=>{const k=int(i.add(.5));return texture(map).load(ivec2(k.mod(int(ROW)),k.div(int(ROW)))) as unknown as V4}
  const a=at(places,ends.x).toVar(),b=at(places,ends.y).toVar()
  // Both strips that meet at a place turn there in the same way, so no gap opens between them.
  const bearing=end.greaterThan(.5).select(b.w,a.w) as unknown as F
  const along=vec3(sin(bearing),0,cos(bearing).negate()).toVar()
  // The tracks of a station lie side by side. Narrower streaks leave the gaps between them open.
  const rail=ends.z.sub(2).abs().lessThan(.5).select(float(1),float(0)).toVar()
  const {core,halo:wide,real,facing,clear}=strip.lay(mix(a.xyz,b.xyz,end).add(vec3(0,1.7,0)) as unknown as V3,along as unknown as V3,mix(1.25,.7,rail).add(own.mul(1.3)) as unknown as F,own)
  const kept=varying(mix(at(lights,ends.x).xy,at(lights,ends.y).xy,end)),kind=varying(ends.z),halo=wide.mul(varying(mix(1,.4,rail)))
  // A place that is often lit gets bright, but never without end. Only the brightest ones burn out to white.
  const filled=(x:F,share=1)=>float(1).sub(exp(x.mul(gain).mul(share).negate())),streak=filled(kept.x).mul(.9).add(filled(kept.y).mul(.45)),hot=filled(max(kept.x,kept.y),.12)
  const pick=(row:readonly (readonly [number,number,number])[])=>row.slice(1).reduce((c,tint,i)=>
    mix(c,vec3(...tint),kind.sub(i+1).abs().lessThan(.5).select(float(1),float(0))) as unknown as V3,vec3(...row[0]) as unknown as V3)
  const ahead=smoothstep(.05,.8,facing),behind=smoothstep(.05,.8,facing.negate())
  const others=pick(SALOONS).mul(float(1).sub(behind.mul(.55))).add(vec3(1,.84,.58).mul(ahead).mul(.8)).add(vec3(1,.05,.02).mul(behind).mul(.9))
  // The player's line has one colour from end to end.
  const mine=varying(own),lamps=mix(others,pick(SALOONS),mine)
  const shine=lamps.mul(streak).mul(u.night.sqrt().mul(1.7).add(.04)).mul(mix(float(1),real,.55)).mul(clear).toVar()
  const lit=shine.mul(core.add(halo.mul(.5))).add(vec3(1,.9,.75).mul(hot).mul(core).mul(u.night).mul(clear).mul(.6).mul(float(1).sub(mine)))
  const body=pick(LIVERIES).mul(u.sunlight.mul(u.sunBright).mul(.8).add(u.skyMid.mul(.7)))
  const cover=filled(max(kept.x,kept.y.mul(.8)),2.4).mul(core).mul(mix(.7,.95,mine)).mul(mix(real,float(1),mine)).mul(max(float(1).sub(u.night),mine)).mul(clear)
  strip.paint(lit.add(body.mul(cover)) as unknown as V3,cover,shine.mul(halo.mul(.38).add(core.mul(.22))) as unknown as V3)
  strip.mesh.name='Trails'
  return {mesh:strip.mesh,gain,least:strip.least,
    /** Show what the shutter has kept. */
    show(camera:T.PerspectiveCamera,height:number,strength=1,more=1){
      strip.look(camera,height,strength,more)
      if(!strip.mesh.visible)return
      light.set(exposure.light)
      lights.needsUpdate=true
    },
    dispose(){strip.dispose();places.dispose();lights.dispose()}}
}
export type Trails=ReturnType<typeof createTrails>

/** The lamp on the roof of a snow plough or a sweeper. One in so many metres of road at most. */
const AMBER=[1,.46,.05] as const,APART=900
/** Metres of road that such a lamp draws, and between two of its flashes. */
const DRAWN=130,FLASH=17

/** Roads for `createRoadLight`: from where to where, metres from the start of the road at both ends, and the cars of a day. */
export interface Lanes {count:number;from:Float32Array;to:Float32Array;flow:Float32Array}
/** The cars on all roads as a stream of light. No car is known by itself, only how many pass and where to. */
/** `ends` is where it fades out, and `over` the heights between which the glow of hidden streets comes. */
export function createRoadLight({count,from,to,flow}:Lanes,u:Light,ends?:readonly [number,number],over?:readonly [number,number]){
  const strip=strips(count,u,ends,over)
  strip.g.setAttribute('begin',new T.InstancedBufferAttribute(from,4))
  strip.g.setAttribute('finish',new T.InstancedBufferAttribute(to,4))
  strip.g.setAttribute('flow',new T.InstancedBufferAttribute(flow,2))
  /** The cars of this hour as a share of the busiest one, and the metres that the stream has moved. */
  const share=number(0),moved=number(0)
  /** The share of the ploughs that are out, and the metres that they have gone. */
  const crews=number(0),gone=number(0)
  const a=attribute<'vec4'>('begin','vec4'),b=attribute<'vec4'>('finish','vec4'),cars=attribute<'vec2'>('flow','vec2'),end=positionGeometry.x
  const {core,halo,real,facing,clear}=strip.lay(mix(a.xyz,b.xyz,end) as unknown as V3,normalize(b.xyz.sub(a.xyz)) as unknown as V3,float(1.5))
  const s=varying(mix(a.w,b.w,end)),busy=varying(cars.x),seed=varying(cars.y)
  // Few cars come one by one, and many flow together.
  const wave=(long:number,speed:number)=>{
    const x=s.sub(moved.mul(speed)).div(long).add(seed.mul(917)).toVar(),i=floor(x),f=fract(x),t=f.mul(f).mul(float(3).sub(f.mul(2)))
    const at=(k:F)=>hash(uint(k.add(1e5)).add(uint(seed.mul(65521))))
    return mix(at(i),at(i.add(1)),t)
  }
  const many=busy.mul(share),lone=float(1).sub(smoothstep(0,.5,many))
  const waves=wave(170,1).mul(.62).add(wave(61,1.35).mul(.38)),stream=mix(waves.mul(.9).add(.55),smoothstep(.52,.86,waves).mul(2.1),lone)
  const strength=float(1).sub(exp(many.mul(-2.4))).mul(stream)
  const ahead=smoothstep(-.12,.3,facing),lamps=mix(vec3(1,.075,.03).mul(.95),vec3(1,.86,.62).mul(1.25),ahead)
  const shine=lamps.mul(strength).mul(u.night.sqrt().mul(2.8).add(.02)).mul(mix(float(1),real,.6)).mul(clear).toVar()
  // A crew is alone on its road. Its lamp turns, so it draws a row of short flashes that ends at the plough.
  const x=s.sub(gone).div(APART).add(seed.mul(613)).toVar(),cell=floor(x),dice=hash(uint(cell.add(1e5)).add(uint(seed.mul(32749)))).toVar()
  const behind=dice.mul(37).fract().mul(1-DRAWN/APART).add(DRAWN/APART).sub(fract(x)).mul(APART).toVar(),out=dice.lessThan(crews).and(behind.greaterThan(0)).select(float(1),float(0))
  const flash=out.mul(exp(behind.mul(-3/DRAWN))).mul(smoothstep(.1,.9,cos(s.mul(2*Math.PI/FLASH)).mul(.5).add(.5)).mul(.75).add(.25)).mul(u.night).mul(clear)
  const amber=vec3(...AMBER).mul(flash).mul(2.6).toVar()
  strip.paint(shine.mul(core.add(halo.mul(.26))).add(amber.mul(core.add(halo.mul(.6)))) as unknown as V3,float(0),shine.mul(halo.mul(.13).add(core.mul(.1))).add(amber.mul(halo.mul(.3).add(core.mul(.3)))) as unknown as V3)
  strip.mesh.name='Road light'
  return {mesh:strip.mesh,least:strip.least,share,
    /** `metres` that the stream has moved on, the cars of the hour from 0 to 1, and the share of the ploughs that are out. */
    show(camera:T.PerspectiveCamera,height:number,strength:number,metres:number,hourly:number,out=0,more=1){
      strip.look(camera,height,strength,more)
      moved.value=metres
      gone.value=metres*.55
      share.value=hourly
      crews.value=out
    },
    dispose:strip.dispose}
}
export type RoadLight=ReturnType<typeof createRoadLight>
