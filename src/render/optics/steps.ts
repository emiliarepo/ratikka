import type {Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {develop} from '../film.js'
import {Break,Fn,If,Loop,abs,acos,ceil,clamp,cos,countOneBits,cross,dot,exp,exp2,float,floor,fract,int,inverseSqrt,length,log,max,min,mix,neutralToneMapping,normalize,pow,
  round,sRGBTransferOETF,screenCoordinate,select,sign,sin,smoothstep,step,uint,vec2,vec3,vec4} from 'three/tsl'
import {underLamps} from '../gpu/lamplight.js'
import {leafy,paned,pictured,roomy,swapping,thin} from '../gpu/marks.js'
import {colour,matrix,number,pair,triple} from '../gpu/nodes.js'
import {besides,liesIn,look,looksAround,passes,pick,pictureNode,place,softShade,softSun,underPixel} from '../gpu/passes.js'
import type {Clouds} from '../clouds.js'
import type {Bodies} from './bodies.js'
import type {Cells} from './cells.js'
import {PLAIN,roomShare} from './rooms.js'
import {initialLevel} from '../levels.js'
import {mains} from '../mains.js'
import {closeSun} from '../people-sun.js'
import {frost} from '../frost.js'
import {unlitAir} from '../sky.js'
import {KNOWN,evenHaze,sunnyHaze} from './mist.js'
import type {SkyUniforms} from '../weather.js'
import {cinemaNodes,inOwnCar,wiperAt,type CinemaUniforms} from './cinema.js'
import {createHalo} from './halo.js'
import {noisy,photo,veiled} from './photographer.js'
import {speckle,standsFor,type Space} from './space.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** The desk of the driver, in metres from the eye. */
const ABOARD=2.4
/** Light in the picture above which an eye sees all colours in a street without lamps. Middle grey is .18. */
const STARLIT=.3
export const opticsUniforms=()=>({
  spill:number(),exposure:number(1),soft:number(1),/** How far snow makes the ground as bright as the closed sky above it, so that the eye opens for both alike. */alike:number(),sunEye:triple(),vertical:triple(),height:number(),sunClip:matrix(),scattering:number(),
  distantClip:matrix(),world:matrix(),/** How many texels of the map of the sun its soft edge is wide. */sunRing:number(),distant:number(),beam:colour(),skyFill:colour(),groundFill:colour(),fillEye:triple(),
  /** A little way towards the sun in its depth map. */
  towardsSun:number(),distantEnd:number(900),
  /** Is the air in the grid of mist.ts? */
  misty:number(),
  /** Does the sun throw shadows? Without them Ultra has no use for the picture of shade. */
  sunny:number(),
  /** The size of a metre in the depth maps of the sun, for `softSun`. */
  sunMetre:triple(1,1,1),distantMetre:triple(1,1,1),
  distantTexel:number(),
  /** Does rain or snow fall over the picture? */
  over:number(),
  /** Turns the patterns of the looks from picture to picture, from 0 to 1. */
  turn:number()})
export type OpticsUniforms=ReturnType<typeof opticsUniforms>
export type Pictures=Record<'raw'|'lighting'|'near'|'indirect'|'bright'|'wide'|'glow'|'spread'|'halo'|'spill'|'disc'|'small'|'smallRange'|'over'|'smoke'|'marks',Texture>&{sun:TextureNode;distantSun:TextureNode;sunDepth:TextureNode;farthest?:(at:V2)=>F}
/** Sizes in pixels of the small pictures. */
export const stepSizes=()=>({lighting:pair(1,1),near:pair(1,1),small:pair(1,1),smoke:pair(1,1)})
export type StepSizes=ReturnType<typeof stepSizes>

type Through=(uv:V2,z:F)=>V4
const one=float(1),TURN=6.2831853
/** Looks further apart than this many pixels read the small picture. */
const APART=16
const luminance=(c:V3)=>dot(c,vec3(.2126,.7152,.0722))
/** Forward and backward differences along one axis of the sun receiver,
 * expressed in view metres. Ignore a difference that crosses a silhouette. */
export function sunSlope(a:V3,b:V3,reach:F){
  return mix(a,b,smoothstep(reach.negate(),reach,abs(a.z).sub(abs(b.z))))
}

/** Average the positive part of the cosine over the small range of
 * directions on a curved patch. Outside it the usual cosine is exact. A cheek turns by `bend`, about .4, within the patch. A trunk
 * hardly turns, and its dark side is drawn without any sun: a cloud that took some from there left a blue stripe. */
export function sunFacing(cosine:F,close:F,bend:F=float(.36)){
  const edge=max(0,float(.36).sub(abs(cosine)))
  return max(0,cosine).add(edge.mul(edge).mul(close).mul(smoothstep(.15,.36,bend)).div(4*.36))
}

/** The share of the light that a rough surface mirrors, for its normal and the way from the eye to it: the more, the flatter one looks
 * along it. */
export const mirrored=(n:V3,p:V3)=>one.sub(dot(n,p).negate().div(max(length(p),.01)).clamp(0,1)).pow(5).mul(.96).add(.04)

/** How white the shade of a cloud is, from 0 for the blue of the sky to 1 for grey. The cloud itself is bright and white and lights the street too.
 * The eye of Ultra takes the shade for white already, so it needs less. */
const milky=()=>initialLevel.passes===3?.2:.5
/** What is left of each colour after a cloud took the share `hidden` of a light of which `sunny` came from the sun. The cloud takes the warm
 * light of the sun and leaves the paler blue of a sky with a cloud in it, as bright together as if it took from all colours alike. */
export function underCloud(hidden:F,sunny:F,fill:V3,beam:V3){
  const sun=beam.mul(sunny.div(max(one.sub(sunny),.02)).mul(luminance(fill)).div(max(luminance(beam),1e-4)))
  const lit=fill.add(sun),shade=mix(fill,vec3(luminance(fill)),milky())
  return vec3(1).sub(lit.sub(shade).div(max(lit,vec3(1e-4))).mul(hidden.div(max(sunny,1e-4))))
}

/** Each step turns a direction by the same angle, so that the taps form a spiral. */
const turned=(d:V2)=>vec2(d.x.mul(-.73737).sub(d.y.mul(.67549)),d.x.mul(.67549).sub(d.y.mul(.73737)))
const both=(p:V2)=>min(p,vec2(1).sub(p))
const inwards=(p:V2)=>{const e=both(p).toVar();return min(e.x,e.y)}

/** The deeper of two shades. One place has its light as a colour and another as how open it is to the sky, so only the whole of each can be
 * compared. The least of every part by itself was black. */
export const deeper=(a:Node<'vec4'>,b:Node<'vec4'>)=>vec4(min(a.rgb.add(a.a),b.rgb.add(b.a)),0)

export function createSteps(space:Space,sky:SkyUniforms,u:OpticsUniforms,cinema:CinemaUniforms,sizes:StepSizes,through:Through|undefined,maps:Pictures,grains:Texture,around?:{open:F;white:V3;all:V3;light(p:V3,n:V3,even:V3):V3},clouds?:Clouds,sharedCurve=false,bodies?:Bodies,cells?:Cells){
  const {image,pixel,frustum,ray,rangeAt,eyeAt,normalAt}=space,{night,dusk,high,film,sunlight,airTint,adaptation}=sky
  const picture=(name:Exclude<keyof Pictures,'sun'|'distantSun'|'sunDepth'|'farthest'>)=>pictureNode(maps[name])
  const spill=picture('spill'),halo=createHalo(space,sky,u)
  const snapped=()=>floor(place.div(pixel)).add(.5).mul(pixel).toVar()

  const kept=(at:V2)=>standsFor(at,pixel)
  const smallRange=picture('smallRange')
  /** Where the surface stands that the small picture has at `q`. */
  const eyeOf=(q:V2)=>ray(kept(floor(q.mul(sizes.small)).add(.5).div(sizes.small))).mul(pick(smallRange,q,sizes.small).r)

  /** Contact shade in X, sunbeams in Y and metres in Z. W is shopfront light at night, and by day, below zero, the sun that something
   * small keeps from a surface close behind it. Without `taps` X and the light of the shopfronts are left to `surround` and to the windows. */
  function field(taps:number,steps:number,windows:boolean,far:number,apart=false){
    const small=apart?picture('small'):undefined
    const contact=(uv:V2,p:V3,seed:F)=>{
      const occlusion=float(0).toVar(),bounce=float(0).toVar(),depth=p.z.negate().toVar()
      If(depth.lessThanEqual(105),()=>{
        const n=normalAt(p,uv).toVar(),metres=depth.mul(2).mul(pixel.y).mul(frustum.y).toVar(),radius=min(2.15,metres.mul(94)).toVar()
        const angle=seed.mul(TURN).toVar(),dir=vec2(cos(angle),sin(angle)).toVar(),sum=float(0).toVar()
        if(taps)Loop(taps,({i})=>{
          const f=float(i).add(.55).div(taps).toVar(),reach=radius.div(metres).mul(f).mul(f).add(1).toVar()
          const d=round(dir.mul(reach)).mul(pixel),q=clamp(uv.add(d),pixel.mul(.5),one.sub(pixel.mul(.5))).toVar(),seen=vec3(0).toVar()
          if(small)If(reach.greaterThan(APART),()=>{seen.assign(eyeOf(q))}).Else(()=>{seen.assign(eyeAt(q))})
          else seen.assign(eyeAt(q))
          const delta=seen.sub(p).toVar()
          const r2=dot(delta,delta).toVar(),facing=dot(n,delta).mul(inverseSqrt(max(r2,1e-10)))
          const range=max(0,one.sub(r2.div(radius.mul(radius)))).toVar()
          sum.addAssign(max(0,facing.sub(.085)).mul(range).mul(range))
          dir.assign(turned(dir))
        })
        if(taps)occlusion.assign(min(.56,sum.mul(3.35/taps)))
        if(windows){
          // Short-range screen-space contact shadows toward the sun ground tram
          // bogies, tires, kerbs, bollards and pedestrians where the 152 m shadow
          // map texels are too coarse.
          If(high.greaterThan(0).and(night.lessThan(.85)).and(depth.lessThan(50)).and(dot(n,u.sunEye).greaterThan(.05)),()=>{
            const cs=float(0).toVar()
            Loop(4,({i})=>{
              const q=p.add(u.sunEye.mul(float(i).add(seed).mul(.25).add(.11))).toVar()
              If(q.z.greaterThan(-.1),()=>{Break()})
              const at=q.xy.div(q.z.negate().mul(frustum.xy)).sub(frustum.zw).mul(.5).add(.5).toVar()
              If(inwards(at).lessThan(.005),()=>{Break()})
              const dz=q.z.negate().sub(rangeAt(at)).toVar()
              If(dz.greaterThan(.022).and(dz.lessThan(.48)),()=>{
                cs.assign(max(cs,one.sub(smoothstep(.24,.48,dz)).mul(one.sub(float(i).mul(.17)))))
              })
            })
            bounce.subAssign(cs.mul(one.sub(night)).mul(one.sub(smoothstep(32,50,depth))))
          })
          // On upward-facing surfaces, look just above the receiver for visible
          // shopfronts. Use depth to bound the light to the first few metres of
          // pavement. A distant window above a roof cannot light the parapet.
          // On Ultra the windows throw their own light, and this would light the pavement twice.
          const upward=smoothstep(.22,.85,dot(n,u.vertical)).toVar()
          if(taps)If(high.mul(night).greaterThan(.005).and(upward.greaterThan(0)).and(depth.greaterThan(2)),()=>{
            // A stratified arc on the image plane, rotated with the camera.
            const axis=u.vertical.xy.add(u.vertical.z.mul(p.xy).div(depth)).toVar()
            axis.mulAssign(inverseSqrt(max(dot(axis,axis),.0001)))
            const side=vec2(axis.y,axis.x.negate()).toVar()
            Loop(6,({i})=>{
              const f=float(i).add(seed).div(6).toVar(),height=fract(f.mul(3).add(seed.mul(.62))).mul(1.93).add(.42)
              const shift=side.mul(f.sub(.5).mul(3.1)).add(axis.mul(height))
              const q=uv.add(shift.div(frustum.xy.mul(2).mul(max(depth,6)))).toVar(),valid=smoothstep(0,.018,inwards(q))
              const delta=(small?eyeOf(q):eyeAt(q)).sub(p).toVar(),r2=dot(delta,delta).toVar()
              const facing=max(0,dot(n,delta).mul(inverseSqrt(max(.01,r2)))),falloff=max(0,one.sub(r2.div(21))).toVar()
              const flux=clamp(dot((small?pick(small,q,sizes.small):look(image,q)).rgb,vec3(.55,.41,.04)).sub(.11),0,.86)
              bounce.addAssign(valid.mul(flux).mul(facing).mul(falloff).mul(falloff))
            })
            bounce.mulAssign(select(bounce.greaterThan(0),upward.div(6),1))
          })
        }
      })
      return vec2(occlusion,bounce).mul(one.sub(smoothstep(42,105,depth)))
    }
    // Integrate the illuminated part of the viewing ray in the existing
    // directional shadow volume. This also sees casters outside the viewport.
    const shafts=(view:V3,seed:F)=>{
      const beam=float(0).toVar()
      If(u.scattering.greaterThanEqual(.001),()=>{
        const full=length(view).toVar(),metres=min(full,76).toVar(),dir=normalize(view).toVar(),phase=max(dot(dir,u.sunEye),0).toVar()
        const air=pow(phase,4).mul(.009).add(pow(phase,24).mul(.115)).toVar()
        If(air.greaterThanEqual(.001).and(metres.greaterThanEqual(.5)),()=>{
          // Concentrate the optical depth near the viewer, where gaps in the
          // canopy and street wall cast the most legible shadows.
          const density=one.sub(exp(metres.div(-31))).toVar(),light=float(0).toVar()
          const start=u.sunClip.mul(vec4(0,0,0,1)).xyz.toVar(),travel=u.sunClip.mul(vec4(dir,0)).xyz.toVar()
          Loop(steps,({i})=>{
            const t=float(i).add(seed).div(steps).toVar()
            const q=start.add(travel.mul(log(one.sub(density.mul(t))).mul(-31))).toVar(),edge=min(q,vec3(1).sub(q)).toVar()
            light.addAssign(smoothstep(0,.065,min(min(edge.x,edge.y),edge.z)).mul(through?softSun(maps.sunDepth,q,u.sunMetre,besides(t.mul(steps))):passes(maps.sun,q)))
          })
          const veil=density.mul(light.div(steps)).toVar()
          // Raise local contrast where only part of the ray is lit.
          beam.assign(u.scattering.mul(air).mul(veil).mul(float(1.65).sub(veil.mul(.85))))
          if(far){
            // Sunbeams between buildings, down the whole street.
            const end=min(full,520).toVar()
            If(u.distant.greaterThan(0).and(end.greaterThan(70)),()=>{
              start.assign(u.distantClip.mul(vec4(0,0,0,1)).xyz)
              travel.assign(u.distantClip.mul(vec4(dir,0)).xyz)
              light.assign(0)
              Loop(far,({i})=>{
                const t=float(i).add(seed).div(far).toVar(),q=start.add(travel.mul(mix(66,end,t.mul(t)))).toVar()
                light.addAssign(select(inwards(q.xy).lessThan(0),1,passes(maps.distantSun,q)))
              })
              beam.addAssign(u.scattering.mul(pow(phase,3).mul(.012).add(pow(phase,16).mul(.10))).mul(light.div(far)).mul(one.sub(exp(end.sub(66).div(-240)))))
            })
          }
        })
      })
      return beam
    }
    return Fn(()=>{
      const uv=snapped(),p=eyeAt(uv).toVar(),seed=(apart?fract(speckle().add(u.turn)):speckle()).toVar(),surface=contact(uv,p,seed).toVar()
      return vec4(surface.x,steps?shafts(p,seed):0,p.z.negate(),surface.y)
    })()
  }

  /** The light of the picture at a quarter of its size, and the metres with it. The taps of `gather` lie far apart, and in the whole
   * picture nearly every one of them waits for memory. */
  const shrink=Fn(()=>{
    const at=(x:number,y:number)=>min(look(image,place.add(vec2(x,y).mul(pixel))).rgb,vec3(1.6))
    return vec4(at(-1,-1).add(at(1,-1)).add(at(-1,1)).add(at(1,1)).mul(.25),1)
  })()
  const shrinkRange=vec4(rangeAt(kept(place)),0,0,1)

  // Light carried between surfaces a few metres apart, at quarter resolution.
  // RGB is sunlit colour seen from the receiver and alpha is the blocked sky.
  // A 4 x 4 rotation pattern matches the resolve below, so the pattern cancels
  // without a history buffer.
  const gather=(taps:number,reach:number)=>Fn(()=>{
    const small=picture('small'),uv=kept(place).toVar(),z=rangeAt(uv).toVar(),sum=vec4(0).toVar()
    If(z.lessThanEqual(170).and(z.greaterThanEqual(.6)),()=>{
      const p=ray(uv).mul(z).toVar(),n=normalAt(p,uv).toVar()
      const metres=z.mul(2).mul(pixel.y).mul(frustum.y).toVar(),radius=min(reach,metres.mul(.31).div(pixel.y)).toVar()
      const cx=int(screenCoordinate.x).bitAnd(int(3)).toVar(),cy=int(screenCoordinate.y)
      const seed=float(cx.mul(4).add(cy.add(cx.mul(2)).bitAnd(int(3)))).add(.5).div(16).toVar()
      const angle=seed.mul(TURN).toVar(),dir=vec2(cos(angle),sin(angle)).toVar()
      Loop(taps,({i})=>{
        const f=float(i).add(fract(seed.mul(7).add(.3))).div(taps).toVar()
        const q=uv.add(dir.mul(radius.div(metres).mul(f).mul(f.sqrt()).add(2)).mul(pixel)).toVar()
        If(inwards(q).greaterThan(.002),()=>{
          const delta=eyeOf(q).sub(p).toVar(),r2=dot(delta,delta).toVar()
          const direction=delta.mul(inverseSqrt(max(r2,1e-8))).toVar()
          const facing=max(0,dot(n,direction).sub(.06)),share=max(0,one.sub(r2.div(radius.mul(radius))))
          // An overhang takes away bright sky. A pavement below a wall
          // can return sunlight, but hides only the dim ground hemisphere.
          const above=dot(direction,u.vertical).toVar()
          const cover=mix(.56,2.38,smoothstep(-.6,.68,above))
          const lit=one.sub(smoothstep(-.76,.05,above)).mul(sky.sunBright)
          const light=pick(small,q,sizes.small).rgb.mul(lit.mul(1.35).add(.67))
          sum.addAssign(vec4(light,cover).mul(facing).mul(share))
        })
        dir.assign(turned(dir))
      })
      sum.mulAssign(one.sub(smoothstep(90,170,z)).div(taps))
    })
    return sum
  })()
  // What the grid of bounced light is too coarse to know, on Ultra. Alpha is the share of the light from around that still
  // arrives here, and RGB is what the surfaces close by send back in place of the rest, as a share of the same light. Each
  // pixel looks along two lines in the picture and marks which of 32 parts of the half circle above it are taken, so a thin
  // pole takes little and nothing gets a halo. The trams and cars around count as boxes, seen or not.
  const LINES=2,LOOKS=8,PARTS=32,ROOM=1.2
  const surround=(reach:number)=>Fn(()=>{
    const small=picture('small'),marks=picture('marks'),uv=kept(place).toVar(),z=rangeAt(uv).toVar(),out=vec4(0,0,0,1).toVar()
    // Hands and the desk of a cab are nearer than that. In a hall one may lean against a wall.
    If(z.lessThanEqual(170).and(z.greaterThanEqual(cells?select(roomShare.greaterThan(0),.2,.6):.6)),()=>{
      const p=ray(uv).mul(z).toVar(),n=normalAt(p,uv).toVar(),v=normalize(p.negate()).toVar()
      // While a model takes over from the paint of a wall, the points of both lie side by side at two depths, and each would be a pit to the other.
      const comes=(q:V2)=>swapping(pick(marks,q,space.size).a),own=comes(uv).toVar()
      const mixed=([[0,1],[0,-1],[1,0],[-1,0]] as const).reduce<Node<'bool'>>((any,way)=>any.or(comes(uv.add(vec2(...way).mul(pixel)))),own).toVar()
      If(mixed,()=>{
        // Nor does one say which way the other faces. A normal from both looked up the light inside the wall, which is black.
        const along=(by:V2)=>{
          const best=vec3(0).toVar(),least=float(1e9).toVar()
          for(const far of [1,-1,2,-2,3,-3]){
            const q=uv.add(by.mul(far)).toVar(),step=eyeAt(q).sub(p).div(far).toVar(),bend=abs(step.z).add(select(comes(q).xor(own),1e3,0)).toVar()
            If(bend.lessThan(least),()=>{least.assign(bend);best.assign(step)})
          }
          return best
        }
        n.assign(normalize(cross(along(vec2(pixel.x,0)),along(vec2(0,pixel.y)))))
      })
      // Between the walls of a room the few rays find next to nothing. There only what stands within reach of a hand makes shade.
      const room=cinema.roofed.mul(one.sub(smoothstep(45,90,z))).toVar()
      const metres=z.mul(2).mul(pixel.y).mul(frustum.y).toVar(),wide=min(mix(float(reach),ROOM,room).div(metres),float(.36).div(pixel.y)).toVar()
      const cx=int(screenCoordinate.x).bitAnd(int(3)).toVar(),cy=int(screenCoordinate.y)
      const seed=fract(float(cx.mul(4).add(cy.add(cx.mul(2)).bitAnd(int(3)))).add(.5).div(16).add(u.turn)).toVar()
      const light=vec3(0).toVar(),open=float(0).toVar(),total=float(1e-4).toVar()
      const at=u.world.mul(vec4(p,1)).xyz.toVar(),up=u.world.mul(vec4(n,0)).xyz.toVar(),far=length(p).toVar()
      const traced=vec4(0).toVar(),fine=float(1e9).toVar()
      // A crown far away is a card, which cuts through the rough shape that the rays know in level slabs. Only those had cells, and each was a bright band.
      const housed=roomy(pick(marks,uv,space.size).a).toVar()
      const part=cells?select(housed,roomShare,cells.share):float(0)
      if(cells)If(part.greaterThan(0).and(room.lessThan(.99).or(housed)).and(inOwnCar(p,far,cinema).not()).and(leafy(pick(marks,uv,space.size).a).not()),()=>{
        traced.assign(cells.at(at,up,far,housed).mul(part))
        // The cells know all that is larger than they are.
        fine.assign(mix(1e3,max(.35,far.mul(.03)),smoothstep(0,.5,traced.w)))
      })
      fine.assign(mix(min(fine,1e3),ROOM,select(housed,room.mul(smoothstep(0,.5,traced.w).oneMinus()),room)))
      // A tram or a house goes on behind the side that the picture shows. A twig does not.
      const thick=z.mul(.02).add(.55).toVar()
      Loop(LINES,({i})=>{
        const angle=float(i).add(seed).mul(Math.PI/LINES).toVar(),dir=vec2(cos(angle),sin(angle)).toVar()
        const across=normalize(cross(vec3(dir,0),v)).toVar(),flat=n.sub(across.mul(dot(n,across))).toVar(),size=length(flat).add(1e-5).toVar()
        const lean=sign(dot(flat,cross(v,across))).negate().mul(acos(clamp(dot(flat,v).div(size),-1,1))).toVar()
        const taken=uint(0).toVar()
        for(const s of [1,-1])Loop(LOOKS,({i:k}:{i:Node<'int'>})=>{
          const f=float(k).add(fract(seed.mul(7).add(s*.25+.3))).div(LOOKS).toVar()
          const off=wide.mul(f.mul(f)).add(1.5).toVar(),q=uv.add(dir.mul(off).mul(pixel).mul(s)).toVar(),seen=vec3(0).toVar()
          If(inwards(q).lessThan(.001),()=>{Break()})
          // Nothing in this line of sight, nor in those after it, comes as close as `fine`. The small picture may answer for a place 5 pixels away.
          If(off.sub(8).mul(metres).greaterThan(fine.mul(length(ray(q)))),()=>{Break()})
          If(off.greaterThan(APART),()=>{seen.assign(eyeOf(q))}).Else(()=>{seen.assign(eyeAt(q))})
          const d=seen.sub(p).toVar(),behind=d.sub(v.mul(thick)).toVar()
          const front=acos(clamp(dot(normalize(d),v),-1,1)),back=acos(clamp(dot(normalize(behind),v),-1,1))
          // From the angle to the share of the light that comes from below it.
          const at=(angle:F)=>sin(clamp(angle.mul(-s).sub(lean),-Math.PI/2,Math.PI/2)).mul(.5).add(.5)
          const a=at(front).toVar(),b=at(back).toVar(),low=min(a,b).toVar(),high=max(a,b)
          const first=uint(clamp(low.mul(PARTS),0,PARTS-1)).toVar(),some=uint(clamp(ceil(high.sub(low).mul(PARTS)),0,PARTS)).toVar()
          const mask=select(some.greaterThan(uint(0)),uint(0xffffffff).shiftRight(uint(PARTS).sub(some)).shiftLeft(first),uint(0)).toVar()
          const fresh=mask.bitAnd(taken.bitNot()).toVar()
          If(mixed,()=>{If(comes(q).xor(own),()=>{fresh.assign(uint(0))})})
          If(fresh.greaterThan(uint(0)).and(dot(d,d).lessThan(fine.mul(fine))),()=>{
            light.addAssign(min(pick(small,q,sizes.small).rgb,vec3(4)).mul(float(countOneBits(fresh) as unknown as Node<'uint'>)).mul(size.div(PARTS)))
            taken.assign(taken.bitOr(mask))
          })
        })
        open.addAssign(size.mul(float(1).sub(float(countOneBits(taken) as unknown as Node<'uint'>).div(PARTS))))
        total.addAssign(size)
      })
      const fade=one.sub(smoothstep(100,170,z)).toVar()
      open.assign(mix(1,open.div(total),fade))
      light.mulAssign(fade.mul(Math.PI).div(total))
      const close=open.toVar(),beside=float(1).toVar(),sent=light.toVar()
      // By day both count for more than the picture can measure. It misses what lies behind and beside, and the finest joints.
      const contrast=mix(1.9,1.2,night).toVar()
      open.assign(pow(open,contrast))
      if(bodies){
        // A vertical panel sees half the sky and half the street.
        const fill=luminance(u.skyFill.add(u.groundFill)).mul(.5)
        const sun=u.sunEye.mul(luminance(u.beam).div(max(.001,fill))).toVar()
        // On a clear day the sky is all that lights the shade of a tram, and grass beside a train was nearly black.
        // Where light is traced nothing is missing that contrast could stand for.
        beside.assign(bodies.open(p,n,sun,mix(contrast.sub(sky.daylit.mul(.5)),1,traced.w)))
        if(initialLevel.passes===3){
          // What water mirrors comes from what stands over there, and no car beside it hides that. Seen along the ground a wet street by night shows little else.
          const mirror=underLamps.wet.mul(smoothstep(.9,.98,dot(n,u.vertical))).mul(pow(one.sub(dot(n,p).negate().div(max(length(p),.01)).clamp(0,1)),3)).mul(.9).toVar()
          for(const part of [open,close,beside])part.assign(mix(part,1,mirror))
        }
        open.assign(min(open,beside))
      }
      light.mulAssign(mix(1.7,1,night))
      if(around){
        const even=mix(u.groundFill,u.skyFill,dot(n,u.fillEye).mul(.5).add(.5))
        const all=around.light(at,up,even).toVar()
        all.assign(max(all,vec3(luminance(all).mul(.35).add(.02))))
        light.assign(min(light.div(all),vec3(mix(2.2,1,night))))
        If(traced.w.greaterThan(0),()=>{
          // The boxes of cars and trams are exact and have it in full. Between blades of grass and leaves the picture sees hollows everywhere, and a lawn turned black.
          // A car hides the sky in the picture and again as a box. That is one shade, so the darker of the two counts.
          // What takes light from a joint or a reveal sends some of its own there, or every wall with relief is too dark. The picture has that light, as bright
          // as the grid makes it. Under a closed sky the picture's shade counts for half, which stands for the same.
          const known=min(traced.rgb.div(traced.w).div(all),vec3(4)).toVar(),back=sent.div(all).mul(min(known,vec3(1))).mul(sky.lid.oneMinus())
          light.assign(mix(light,min(known.mul(pow(close.max(.001),sky.lid.mul(-.5).add(1))).add(back),known.mul(beside)),traced.w))
          open.assign(mix(open,0,traced.w))
        })
      }
      // Lamps hang from the ceiling, so what stands on a floor keeps more from it than a beam from the ceiling. Pale walls send light into every
      // corner, and none is black. Walls and ceilings also get what the floor throws up, so a rail before a wall leaves no soot on it.
      const upward=smoothstep(.2,.9,dot(n,u.vertical)).toVar()
      out.assign(mix(vec4(light,open),vec4(0,0,0,mix(mix(.4,.1,upward),1,pow(close,mix(1.1,3,upward)))),room))
      // Paint in a room whose light is traced was drawn as if it had PLAIN from everywhere. Where the cells know nothing yet, its lamps stand in.
      if(cells)If(housed,()=>{
        const known=traced.w.div(max(part,1e-3)).clamp(0,1).toVar(),lit=traced.rgb.div(max(traced.w,1e-3)).toVar()
        If(known.lessThan(.98),()=>{lit.assign(mix(cells.guess(at,up),lit,known))})
        out.assign(vec4(mix(vec3(mix(.5,1,close)),lit.div(PLAIN*Math.PI).mul(mix(1,close,.7)),roomShare),0))
      })
    })
    return out
  })()
  /** How much a place in the picture belongs to the surface through `p`: how far it lies off its plane, and how much nearer or farther it is than that plane
   * runs from one point of the small picture to the next. A tyre and the wet road beside it stand equally far away, but its light is not theirs, while the road goes
   * on by metres from row to row. By depth alone every car had a dark seam of steps around it. Twigs have no plane, and there all count alike. */
  const onPlane=(p:V3,n:V3,z:F)=>{
    const metres=z.mul(pixel.y).mul(frustum.y).toVar(),slope=metres.mul(8).div(max(abs(dot(n,normalize(p))),.02)).toVar()
    return (at:V2,range:F)=>{
      const off=dot(n,ray(at).mul(range).sub(p)).div(metres.mul(2)).toVar(),dz=range.sub(z).div(z.mul(.05).add(.05).add(slope)).toVar()
      return max(.03,one.div(off.mul(off).add(1))).div(dz.mul(dz).mul(4).add(1))
    }
  }
  const level=(range:F,z:F)=>{
    const dz=range.sub(z).div(z.mul(.05).add(.05)).toVar()
    return one.div(dz.mul(dz).mul(4).add(1))
  }
  const settle=(byPlane:boolean)=>Fn(()=>{
    const near=picture('near'),own=kept(place).toVar(),z=rangeAt(own).toVar(),sum=vec4(0).toVar(),total=float(0).toVar(),p=ray(own).mul(z).toVar()
    const from=byPlane?onPlane(p,normalAt(p,own).toVar(),z):undefined
    for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
      const q=place.add(vec2(x,y).div(sizes.near)).toVar(),at=kept(q).toVar(),range=rangeAt(at).toVar(),w=float((Math.abs(x)===2?1:2)*(Math.abs(y)===2?1:2)).toVar()
      w.mulAssign(from?from(at,range):level(range,z))
      sum.addAssign(look(near,q).mul(w))
      total.addAssign(w)
    }
    return sum.div(total)
  })()
  // Bilateral prefilter at field resolution, then a depth-guided quadratic
  // B-spline at display resolution. Never accumulate history across camera cuts.
  const smooth=Fn(()=>{
    const raw=picture('raw'),centre=look(raw,place).toVar(),out=vec4(0,0,centre.z,0).toVar()
    If(centre.z.lessThanEqual(106).or(centre.y.greaterThanEqual(.0005)),()=>{
      const sum=vec4(0).toVar()
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
        const s=look(raw,place.add(vec2(x,y).div(sizes.lighting))).toVar(),dz=s.z.sub(centre.z).div(centre.z.mul(.044).add(.018)).toVar()
        const w=one.div(dz.mul(dz).add(1+.45*(x*x+y*y)))
        sum.addAssign(vec4(s.xyw,1).mul(w))
      }
      out.assign(vec4(sum.xy.div(sum.w),centre.z,sum.z.div(sum.w)))
    })
    return out
  })()
  const lampLight=(at:V2)=>{
    const light=vec3(0).toVar()
    If(u.spill.greaterThan(.5),()=>{light.assign(look(spill,at).rgb)})
    return light
  }
  /** The rain and snow over the rebuilt picture. */
  const rained=(c:V3,uv:V2)=>If(u.over.greaterThan(0),()=>{
    const drops=look(picture('over'),uv).toVar()
    c.assign(c.mul(one.sub(drops.a)).add(drops.rgb))
  })
  /** `lit` when the picture has the light of the lamps already. */
  const extract=(lit=false)=>Fn(()=>{
    const bright=(uv:V2)=>{
      const seen=look(image,uv).rgb.toVar()
      if(lit)rained(seen,uv)
      const c=min(lit?seen:seen.add(lampLight(uv)),mix(8,24,night)).toVar(),l=luminance(c).mul(u.exposure).mul(select(film.greaterThan(0),film,1)).toVar()
      const threshold=mix(mix(1.1,1.8,sky.daylit),.54,dusk),knee=clamp(l.sub(threshold).add(.22),0,.44).toVar()
      return c.mul(max(knee.mul(knee).div(.88),l.sub(threshold)).div(max(l,.001)))
    }
    const d=pixel.mul(vec2(1,-1))
    return vec4(bright(place.add(pixel)).add(bright(place.sub(pixel))).add(bright(place.add(d))).add(bright(place.sub(d))).mul(.25),1)
  })()
  const blur=(from:'bright'|'wide'|'glow'|'spread',stride:number,size:V2)=>Fn(()=>{
    const source=picture(from),d=vec2(stride).div(size).toVar(),at=(x:number,y:number)=>look(source,place.add(d.mul(vec2(x,y)))).rgb
    const c=at(0,0).mul(4).add(at(1,0).add(at(-1,0)).add(at(0,1)).add(at(0,-1)).mul(2)).add(at(1,1)).add(at(-1,-1)).add(at(1,-1)).add(at(-1,1))
    return vec4(c.mul(.0625),1)
  })()

  const {paneAt,raindrops,flake,beaded,glare,exposed,visibility}=cinemaNodes({...cinema,airTint,sunlight},grains,space,maps.disc)
  // Integrate an exponentially thinning layer between eye and surface. The two
  // quadrature points keep a clear view over the fog from high bridge decks.
  const atmosphere=(c:ReturnType<V3['toVar']>,z:F)=>{
    const v=ray(place).mul(z).toVar(),reach=length(v).toVar()
    const shadow=one.sub(smoothstep(.055,.32,dot(c,vec3(.21,.72,.07)))).toVar()
    c.mulAssign(adaptation.mul(one.sub(sky.traced)).mul(.18).mul(smoothstep(2,6,reach)).mul(shadow).mul(one.sub(smoothstep(16,40,reach))).add(1))
    If(z.lessThanEqual(2600).and(reach.greaterThanEqual(5)),()=>{
      const rise=dot(v,u.vertical),height=max(vec2(0),u.height.add(rise.mul(vec2(.211325,.788675))))
      // Clear air leaves the nearest streets their full contrast. Only mist starts at the eye.
      const layer=dot(exp2(height.div(-27)),vec2(.5)),optical=reach.sub(5).mul(sky.air).mul(layer).mul(max(smoothstep(12,155,reach),min(1,sky.mist.mul(4))))
      const amount=one.sub(exp(optical.negate())).mul(one.sub(smoothstep(1200,2600,z)))
      const forward=max(0,dot(v.div(reach),u.sunEye)).toVar()
      const haze=sunnyHaze(sky,u.world.mul(vec4(v.div(reach),0)).xyz,forward).toVar()
      // The grid of the air adds the sun of the first metres, where it gets in.
      if(initialLevel.passes===3&&through)If(u.misty.greaterThan(0).and(u.scattering.greaterThan(0)),()=>{
        const known=min(1,one.sub(exp(evenHaze(min(reach,KNOWN)).mul(sky.air).mul(layer).negate())).div(max(amount,1e-4)))
        haze.assign(mix(haze,sky.airShade,known))
      })
      if(initialLevel.passes===3)haze.mulAssign(unlitAir(night))
      // Subtle Baltic aerial perspective lifts distant shadow troughs slightly more than sunlit peaks.
      c.assign(mix(c,haze,clamp(amount.mul(shadow.mul(.22).mul(one.sub(night)).add(1)),0,.92)))
    })
  }
  // Share of the light left where a building outside the detailed sun map
  // blocks the sun. Same diffuse terms as the materials, without the albedo.
  // On Ultra the sea has real waves.
  const onSea=(p:V3,z:F,off=.03)=>abs(u.height.add(dot(p,u.vertical)).sub(.2)).lessThan(z.mul(.0002).add(initialLevel.deep?.35:off)).toVar()
  const farShade=Fn(([p,z,at,mark]:[V3,F,V2,F])=>{
    const share=float(1).toVar(),q=u.sunClip.mul(vec4(p,1)).xyz.toVar()
    const rim=min(q,one.sub(q)).toVar(),gap=min(rim.x,rim.y,rim.z).toVar()
    // Still water shades itself inside the detailed map, fading out over this rim.
    const sea=onSea(p,z)
    // The picture of a crown far away has no shade of its own from the detailed map. It takes all from this one.
    const part=max(one.sub(smoothstep(0,select(sea,.13,.085),gap)),pictured(mark,z)).toVar()
    If(part.greaterThan(0),()=>{
      const n=normalAt(p,at).toVar(),facing=max(0,dot(n,u.sunEye)).toVar()
      If(facing.greaterThanEqual(.01),()=>{
        const s=u.distantClip.mul(vec4(p.add(n.mul(z.mul(.0012).add(.35))),1)).xyz.toVar(),edge=min(s,vec3(1).sub(s)).toVar()
        const valid=smoothstep(0,.05,min(edge.x,edge.y)).mul(step(0,edge.z)).toVar()
        If(valid.greaterThan(0),()=>{
          const t=u.distantTexel,lit=float(0).toVar()
          for(const [x,y] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]])lit.addAssign(passes(maps.distantSun,s.add(vec3(t.mul(x),t.mul(y),u.towardsSun))))
          const fill=mix(u.groundFill,u.skyFill,dot(n,u.fillEye).mul(.5).add(.5)).toVar(),kept=fill.div(fill.add(u.beam.mul(facing)))
          const fog=exp(z.mul(z).mul(sky.haze).mul(sky.haze).negate())
          // Water mostly mirrors the sky, so a shadow takes less from it than from land.
          share.assign(mix(1,select(sea,.8,luminance(kept)),part.mul(valid).mul(one.sub(lit.mul(.25))).mul(fog).mul(u.distant)))
        })
      })
    })
    return share
  })
  // One pixel on a close cheek may sit entirely on a single triangle.
  // Read the same four depths over a wider patch for the share of direct
  // light. Opposite slopes balance on a curve. At a silhouette keep
  // only the neighbour at the depth of the surface.
  const receiver=(p:V3,z:F,at:V2=place)=>{
    if(!initialLevel.deep){
      const n=normalAt(p,at).toVar()
      return {n,facing:max(0,dot(n,u.sunEye)).toVar()}
    }
    // A radius of 21 mm reaches across the fold under the eye. Taper
    // back to a one-sided difference as it shrinks to a single pixel.
    const metres=pixel.y.mul(frustum.y).mul(2).mul(z).toVar()
    const span=clamp(round(float(.021).div(metres)),1,40).toVar()
    const close=smoothstep(.003,.009,metres).oneMinus().toVar()
    const reach=max(.000001,span.mul(metres).mul(2.6).mul(close)).toVar()
    const bend=float(0).toVar()
    const slope=(step:V2)=>{
      const offset=step.mul(span)
      const a=eyeAt(at.add(offset)).sub(p).toVar(),b=p.sub(eyeAt(at.sub(offset))).toVar()
      // At a silhouette the two sides belong to different things.
      const whole=one.sub(smoothstep(reach,reach.mul(2),abs(abs(a.z).sub(abs(b.z)))))
      bend.assign(max(bend,length(normalize(a).sub(normalize(b))).mul(whole)))
      return sunSlope(a,b,reach)
    }
    const normal=cross(slope(vec2(pixel.x,0)),slope(vec2(0,pixel.y))).toVar()
    const n=normal.mul(inverseSqrt(max(dot(normal,normal),1e-18))).toVar()
    return {n,facing:sunFacing(dot(n,u.sunEye).toVar(),close,bend).toVar()}
  }
  /** The share of `light` that a rough surface mirrors from the sky. A road seen along its length sends back as much sky as sun,
   * and no cloud before the sun takes that away. Without it a road under a cloud was darker than the shade of a tree on it. */
  const mirrors=(p:V3,n:V3,light:V3)=>min(.85,mirrored(n,p).mul(luminance(u.skyFill)).mul(.24).div(max(luminance(light),1e-4)))
  // The ground knows the sun by a soft shadow. One sharp look here took too much sun from the middle of a fleck between leaves and none from its rim.
  const soft=initialLevel.passes>=2&&through?(q:V3,p:V3,n:V3)=>{
    const pixels=vec2(maps.sunDepth.size(int(0) as unknown as Node) as unknown as V2).toVar(),flip=(at:V2)=>vec2(at.x,one.sub(at.y))
    const sun={pixels,way:sign(u.sunMetre.z),compare:(at:V2,depth:F)=>passes(maps.sun,vec3(flip(at),depth)),depth:(at:V2)=>pick(maps.sunDepth,flip(at),pixels).r}
    const at=vec3(flip(q.xy),q.z).toVar(),lies=liesIn(u.sunClip as unknown as Node<'mat4'>,n)
    // High draws the ground with five looks in a ring, which is wider the farther off the leaves hang (`shadows.ts`).
    if(initialLevel.passes<3){
      const close=sun.compare(at.xy,at.z.add(lies.deep.mul(sun.way).mul(5)))
      return looksAround(sun,at,lies.slope.mul(vec2(1,-1)).toVar()).lit(vec2(u.sunRing).div(pixels).mul(mix(1.85,.78,close)).toVar(),0,5,5).div(5)
    }
    const under=underPixel(p,n,dot(n,u.vertical),pixel.y.mul(frustum.y).mul(2)).toVar()
    return softShade(sun,at,lies,under,u.sunClip.mul(vec4(under,0)).xy)
  }:undefined
  /** The share of a surface's light that comes straight from the sun. Drifting cloud takes from this part alone, and what
   * stands close by hides the sky and takes from the rest alone. */
  const sunShare=Fn(([p,z,at,light,mark]:[V3,F,V2,V3,F])=>{
    const {n,facing}=receiver(p,z,at),free=float(1).toVar(),sea=onSea(p,z,.25)
    // A crown far away is a card that faces the eye, and in the map of the sun a card that faces the sun. They cross at the trunk, so half of the
    // crown would lie in its own shade, up to an upright line. Ask for the place before the crown instead.
    const before=select(leafy(mark),min(z.mul(.15),6),0).toVar(),stands=p.add(u.sunEye.mul(before)).toVar()
    If(facing.greaterThan(0),()=>{
      const q=u.sunClip.mul(vec4(stands.add(n.mul(z.mul(.001).add(.06))),1)).xyz.toVar(),near=inwards(q.xy).greaterThan(0).and(min(q.z,one.sub(q.z)).greaterThan(0))
      // Still water shades itself in the detailed map, so ask no map about water.
      const card=pictured(mark,z).toVar()
      If(sea,()=>{}).Else(()=>{
        If(near.and(card.lessThan(1)),()=>{
          // Leaves were moved towards the sun above, so theirs is another place than the one that they were drawn with.
          if(soft)If(leafy(mark),()=>{free.assign(passes(maps.sun,q))}).Else(()=>{free.assign(soft(q,p,n))})
          else free.assign(passes(maps.sun,q))
        })
        // Only houses and bridges are in the distant map. In the detailed one a crown far away would lie in the shade of the cards beside it.
        If(near.not().or(card.greaterThan(0)).and(u.distant.greaterThan(0)),()=>{
          const s=u.distantClip.mul(vec4(stands.add(n.mul(z.mul(.0012).add(.35))),1)).xyz.toVar(),far=select(inwards(s.xy).greaterThan(0),passes(maps.distantSun,s.add(vec3(0,0,u.towardsSun))),1)
          free.assign(mix(free,far,select(near,card,1)))
        })
      })
    })
    const fill=mix(u.groundFill,u.skyFill,dot(n,u.fillEye).mul(.5).add(.5)).toVar()
    const share=luminance(fill.div(fill.add(u.beam.mul(facing).mul(free)))).oneMinus()
    return select(sea,.15,initialLevel.compact?share:share.mul(one.sub(mirrors(p,n,light))))
  })
  // The last picture in one pass, or in two around the pass that rebuilds the picture over time: `light` is what reaches the
  // eye from each surface, at the size at which the city was drawn, and `lens` is what the glass and the film make of it.
  // The rebuilt picture holds the metres in its fourth channel.
  const open=around?around.open.mul(u.soft):one
  const composite=(smear:number,fieldBeams=true,moving=false,part:'whole'|'light'|'lens'='whole',surrounded=false,icy=false)=>Fn(()=>{
    const z=(part==='lens'?abs(look(image,place).a):rangeAt(place)).toVar(),uv=place.toVar(),drop=vec4(0).toVar(),glass=float(0).toVar(),aboard=cinema.carSide.w.lessThan(50)
    const drawn=part==='light'?look(image,place).toVar():undefined
    const p=ray(place).mul(z).toVar(),c=vec3(0).toVar(),fx=vec3(0).toVar()
    if(part!=='light')If(film.greaterThan(0).and(aboard),()=>{
      const on=paneAt(p).toVar()
      glass.assign(on.z)
      If(cinema.wetGlass.greaterThan(0),()=>{
        drop.assign(raindrops(on.xy,on.xy.fwidth(),on.w))
        drop.zw.mulAssign(glass)
        if(!initialLevel.compact)flake.mulAssign(glass)
        // No water lies between the glass and a wiper. Drops bent the bright street into a fast blade, and the film made its arm grey.
        if(initialLevel.passes>1){
          const dry=select(wiperAt(p,cinema),0,1).toVar()
          drop.zw.mulAssign(dry)
          flake.mulAssign(dry)
        }
        // Ease the refraction away at a bead's edge. A partly covered
        // pixel used to jump straight to a lamp many pixels away.
        const bend=drop.xy.mul(smoothstep(.03,.85,drop.z)).mul(vec2(.085,.17)).toVar()
        // The film behind a blade pulls the street into fine lines.
        bend.y.addAssign(drop.w.sub(.4).mul(drop.w).mul(.012))
        uv.assign(clamp(place.sub(bend),pixel,one.sub(pixel)))
        // A bead beside the frame still looks out at the street.
        If(paneAt(eyeAt(uv)).z.lessThan(.5),()=>{
          uv.assign(clamp(place.sub(bend.mul(.3)),pixel,one.sub(pixel)))
          If(paneAt(eyeAt(uv)).z.lessThan(.5),()=>{uv.assign(place)})
        })
      })
    })
    if(part==='lens'){
      c.assign(exposed(smear,moving,true)(place,uv,p,z,aboard.not().or(glass.greaterThanEqual(.5))))
      rained(c,uv)
    }else{
    /** Where the light on this point is looked up. */
    const lies=place.toVar()
    // What shows through a wire takes the shade of the wall or the sky beside it. In the shade of the wire itself the wall shone in full sun
    // while a cloud darkened all around, and a dark band lay before a bright sky.
    const marks=picture('marks'),markAt=(q:V2)=>pick(marks,q,space.size).a
    if(initialLevel.passes>=2)If(thin(markAt(place)),()=>{
      const found=float(0).toVar()
      // Far down a street all wires run together. Nothing but wires lies close to them there, and the eye that is open for a dark street would
      // draw them as white lines before the mist.
      for(const far of [2.5,5,8,13,21,34])for(const way of [[0,1],[0,-1],[1,0],[-1,0]] as const)If(found.lessThan(.5),()=>{
        const q=place.add(vec2(...way).mul(pixel).mul(far)).toVar()
        If(inwards(q).greaterThan(0).and(thin(markAt(q)).not()),()=>{lies.assign(q);found.assign(1)})
      })
      z.assign(rangeAt(lies))
      p.assign(ray(lies).mul(z))
    })
    // With beams, shade from nearer surfaces also darkens the edges of what is farther away.
    If(surrounded?u.sunny.greaterThan(0).and(z.lessThanEqual(112)):z.lessThanEqual(112).or(u.scattering.greaterThan(.001)),()=>{
      const lighting=picture('lighting'),size=sizes.lighting,at=lies.mul(size).sub(.5).toVar(),base=floor(at.add(.5)).toVar(),sum=vec4(0).toVar()
      for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
        const q=base.add(vec2(x,y)).toVar(),s=look(lighting,q.add(.5).div(size)).toVar()
        const dz=s.z.sub(z).div(z.mul(.036).add(.012)).toVar(),d=abs(q.sub(at)).toVar(),rest=float(1.5).sub(d)
        const k=mix(float(.75).sub(d.mul(d)),rest.mul(rest).mul(.5),step(vec2(.5),d)).toVar()
        sum.addAssign(vec4(s.xyw,1).mul(k.x.mul(k.y).div(dz.mul(dz).add(1))))
      }
      fx.assign(sum.xyz.div(max(sum.w,.09)))
    })
    // The way the surface faces, for all that asks below. Each asking would read the metres around it again.
    const faces=vec3(0,0,1).toVar(),flat=()=>surrounded?faces:normalAt(p,lies)
    if(surrounded)If(z.lessThan(space.outside),()=>{faces.assign(normalAt(p,lies))})
    c.assign((drawn?drawn.rgb:exposed(smear,moving)(place,uv,p,z,aboard.not().or(glass.greaterThanEqual(.5)))).add(lampLight(uv)))
    // No map of the sun, of the clouds or of the street knows the roof of a hall or of a stop. Out in the open behind it the street has its light.
    const hall=one.sub(smoothstep(45,90,z)),under=(surrounded?cinema.roofed.mul(hall):float(0)).toVar(),covered=surrounded?cinema.sheltered.mul(hall).toVar():undefined,outside=(share:F)=>covered?share.mul(covered.oneMinus()):share
    If(u.distant.greaterThan(0).and(z.greaterThan(40)).and(z.lessThan(u.distantEnd)),()=>{
      const shade=farShade(p,z,lies,markAt(lies))
      c.mulAssign(covered?mix(shade,1,covered):shade)
    })
    const sunny=float(0).toVar(),clouded=clouds?clouds.shading.mul(sky.sunBright).greaterThan(.05).and(z.lessThan(space.outside)):z.lessThan(0)
    // The own saloon is in no map of the sun. Its materials know what comes in through the windows, but a driver sits in the light of the street.
    const height=dot(p,cinema.carUp).add(cinema.pane.w),seated=aboard.and(cinema.blade.w.lessThan(.5)).and(abs(dot(p,cinema.carSide.xyz).add(cinema.carSide.w)).lessThan(cinema.pane.z))
      .and(height.greaterThan(.25)).and(height.lessThan(3.9)),far=u.distant.greaterThan(0).and(z.lessThan(170)).or(clouded)
    If(initialLevel.compact?far:far.and(seated.not()),()=>{
      sunny.assign(sunShare(p,z,lies,c,markAt(lies)))
      if(clouds)If(clouded,()=>{
        const hidden=clouds.through(u.world.mul(vec4(p,1)).xz).oneMinus().mul(exp(z.mul(z).mul(sky.haze).mul(sky.haze).negate())).mul(clouds.shading).mul(outside(sunny)).toVar()
        if(initialLevel.passes>=2)If(hidden.greaterThan(0),()=>{
          const fill=mix(u.groundFill,u.skyFill,dot(flat(),u.fillEye).mul(.5).add(.5)).toVar()
          c.mulAssign(underCloud(hidden,sunny,fill,u.beam))
        })
        else c.mulAssign(one.sub(hidden))
        sunny.assign(sunny.sub(hidden).div(max(one.sub(hidden),.05)))
      })
      const blocked=min(.8,max(0,fx.z.negate())).mul(outside(sunny)).toVar()
      // The maps of the street miss the shade of an arm or a chin. Whoever stands close has it from a finer one, and losing the
      // sun twice would take the light of the sky.
      if(initialLevel.deep)If(blocked.greaterThan(0),()=>{blocked.mulAssign(closeSun(u.world.mul(vec4(p,1)).xyz,u.world.mul(vec4(flat(),0)).xyz))})
      c.mulAssign(one.sub(blocked))
      sunny.assign(sunny.sub(blocked).div(one.sub(blocked)))
    })
    if(!surrounded)c.mulAssign(one.sub(fx.x.mul(one.sub(sunny)).mul(one.sub(night.mul(.35))).mul(vec3(1,.96,.89))))
    If(film.greaterThan(0).and(z.lessThan(170)),()=>{
      const indirect=picture('indirect'),size=sizes.near,at=lies.mul(size).sub(.5).toVar(),base=floor(at).toVar(),f=at.sub(base).toVar()
      // A twig before the sky finds none of these at its own depth. It stands in the open.
      const near=vec4(0,0,0,surrounded?1e-4:0).toVar(),total=float(1e-4).toVar()
      const from=surrounded?onPlane(p,flat(),z):undefined
      for(const [x,y] of [[0,0],[1,0],[0,1],[1,1]]){
        const q=base.add(vec2(x,y)).add(.5).div(size).toVar(),seen=kept(q).toVar(),range=rangeAt(seen).toVar(),w=(x?f.x:one.sub(f.x)).mul(y?f.y:one.sub(f.y)).add(.002).toVar()
        w.mulAssign(from?from(seen,range):level(range,z))
        near.addAssign(look(indirect,q).mul(w))
        total.addAssign(w)
      }
      near.divAssign(total)
      // The edge of a dark car may share its pixel with snow in the shade below it, many times as bright. With the light on the car that snow
      // would stay as a white line, so such a pixel takes the shade of what lies behind if that is deeper.
      if(surrounded&&maps.farthest){
        const back=maps.farthest(lies).toVar()
        If(back.sub(z).greaterThan(z.mul(.05).add(.05)).and(back.lessThan(60)),()=>{
          const behind=vec4(0,0,0,1e-4).toVar(),cell=floor(lies.mul(size)).toVar()
          total.assign(1e-4)
          for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
            const q=cell.add(vec2(x,y)).add(.5).div(size).toVar(),dz=rangeAt(kept(q)).sub(back).div(back.mul(.05).add(.05)).toVar(),w=one.div(dz.mul(dz).mul(40).add(1)).toVar()
            behind.addAssign(look(indirect,q).mul(w))
            total.addAssign(w)
          }
          near.assign(deeper(near,behind.div(total)))
        })
      }
      // The own car has light of its own, which knows its windows and its roof.
      // The eye that drives is used to its cab, and a camera is not.
      if(surrounded){
        // A driver has only the desk close by. A rider has the whole saloon, and there it fades with the distance, or a line would cut the floor.
        const own=select(seated,one.sub(smoothstep(4,14,z)),select(aboard.and(cinema.blade.w.greaterThanEqual(.5)).and(z.lessThan(ABOARD)),1,0)).toVar()
        // A room of the Metro needs none of this, and at the mouth of a tunnel what the street guesses for it would jump about on the seats.
        const housed=seated.and(cinema.housed.greaterThan(.5))
        c.mulAssign(sky.traced.mul(sky.noon).mul(1.2).mul(select(housed,0,own.mul(under.oneMinus()))).add(1))
        // No sun reaches a room by that map, and a lamp or its glow on the ceiling is bright by itself.
        const shining=smoothstep(.8,1.8,luminance(c).mul(u.exposure).mul(film))
        const mark=markAt(lies).toVar(),lamplit=roomy(mark).toVar()
        c.mulAssign(mix(max(near.rgb.add(near.a),vec3(own.mul(.6))),vec3(1),select(housed.or(paned(mark)),1,select(lamplit,0,mix(sunny,shining,under)))))
        // The eye is open for lamps there, not for the shade of a street.
        c.mulAssign(under.mul(cinema.shallow).mul(-.38).add(1))
      }
      else{
      // On a clear day the grid of bounced light has most of this already.
      const day=sky.daylit,direct=mix(smoothstep(.22,.75,luminance(c)).mul(.62),0,day)
      c.mulAssign(one.sub(min(mix(.72,.5,day),near.a.mul(mix(2.66,1.4,day))).mul(one.sub(max(direct,sunny)))))
      c.addAssign(near.rgb.mul(mix(2.25,.7,day)).mul(c).div(c.add(mix(.24,1,day))))
      }
    })
    if(!surrounded)If(high.greaterThan(0),()=>{
      const albedo=min(vec3(1),c.mul(12).add(.37))
      c.addAssign(high.mul(dusk).mul(clamp(fx.z.mul(1.44),0,.20)).mul(albedo).mul(vec3(1,.61,.29)).mul(smoothstep(2,5,z)))
    })
    If(sky.air.greaterThan(0),()=>{atmosphere(c,z)})
    if(through)If(u.misty.greaterThan(0),()=>{
      const air=through(place,z).toVar()
      c.assign(c.mul(air.w).add(air.rgb))
    })
    // Other air has a shader without all this, as even a branch that is never taken makes it slower.
    if(icy){
      // Smoke that ends at a pier must not bleed over it, so take the looks that went as far as this one.
      const smoke=picture('smoke'),size=sizes.smoke,at=place.mul(size).sub(.5).toVar(),base=floor(at).toVar(),sum=vec4(0).toVar(),total=float(0).toVar()
      // The mean of exactly three by three points, which their pattern fills.
      for(let y=-1;y<=2;y++)for(let x=-1;x<=2;x++){
        const q=base.add(vec2(x,y)).toVar(),to=q.add(.5).div(size).toVar(),dz=rangeAt(to).sub(z).div(z.mul(.08).add(.3)).toVar()
        const k=clamp(vec2(2).sub(abs(q.sub(at))),0,1).toVar(),w=k.x.mul(k.y).add(.001).div(dz.mul(dz).mul(4).add(1)).toVar()
        sum.addAssign(look(smoke,to).mul(w))
        total.addAssign(w)
      }
      sum.divAssign(total)
      c.assign(c.mul(sum.a).add(sum.rgb))
      If(frost.mul(sky.sunBright).greaterThan(.01),()=>{c.addAssign(halo(place,z))})
    }
    }
    // The eye opens less for the sky than for the street below it. A closed sky also shines in wet roofs and through the gaps of a crown, at the distance of the
    // roof and of the leaves. There it was brighter than the sky itself, and roofs and trees turned white. So what is as bright as the sky is held like the sky.
    const skyward=around?max(smoothstep(700,1500,z),smoothstep(.4,.9,luminance(c).div(max(luminance(sky.vault),1e-3))).mul(sky.lid)):smoothstep(700,1500,z)
    const afar=mix(open,1,skyward.mul(one.sub(night)).mul(.75).mul(one.sub(u.alike))).toVar()
    if(part==='light'){
      if(fieldBeams)c.addAssign(sunlight.mul(fx.y))
      // The eye is open for the street. Do this here, or the far edge of a roof would be lit by turns.
      return vec4(c.mul(afar).div(open),drawn!.a)
    }
    const bloom=look(picture('glow'),place).rgb.mul(mix(.24,high.mul(.11).add(.36),dusk))
    c.addAssign(fieldBeams&&part==='whole'?sunlight.mul(fx.y).add(bloom):bloom)
    If(film.greaterThan(0),()=>{
      // Wide scatter through damp air. Lamps and windows glow into the night.
      c.addAssign(look(picture('halo'),uv).rgb.mul(dusk.mul(.24).add(.05).add(cinema.wetGlass.mul(.10))))
      If(cinema.wetGlass.greaterThan(0),()=>{
        // Lamps break up in the drops and shine through the film.
        const lamps=look(picture('glow'),uv).rgb.mul(dusk).toVar()
        c.addAssign(lamps.add(airTint.mul(.10)).mul(drop.w).mul(.55))
        // Right behind a blade the film draws each lamp out the way the rubber went.
        if(initialLevel.passes===3)If(drop.w.greaterThan(.03),()=>{
          const drawn=vec3(0).toVar()
          for(const k of [-4,-3,-2,-1,1,2,3,4])drawn.addAssign(min(max(look(image,uv.add(vec2(k*.009,0))).rgb.sub(.8),0),4).mul(1-Math.abs(k)*.19))
          c.addAssign(drawn.mul(drop.w).mul(.22))
        })
        c.assign(beaded(c,drop,lamps.mul(1.3)))
      })
      c.addAssign(glare(place,glass))
    })
    If(high.greaterThan(0),()=>{
      const vig=place.mul(2).sub(1)
      c.mulAssign(one.sub(dot(vig,vig).mul(.065)))
    })
    // By starlight an eye sees hardly any colour, and what is left leans to blue. Lamps, and whatever they light, keep theirs.
    if(initialLevel.detail===2)If(mains.eyes.greaterThan(0),()=>{
      const l=luminance(c).toVar(),blind=smoothstep(.02,STARLIT,l.mul(u.exposure).mul(select(film.greaterThan(0),film,1)).mul(open)).oneMinus().mul(mains.eyes).mul(.85)
      c.assign(mix(c,vec3(.85,1,1.34).mul(l),blind))
    })
    const shown=vec3(0).toVar()
    If(film.greaterThan(0),()=>{
      if(part==='lens'&&around)If(photo.greaterThan(0),()=>{c.assign(veiled(c,around.all))})
      shown.assign(develop(c.mul(u.exposure).mul(film).mul(part==='lens'?open:afar).mul(around?around.white:one).toVar()))
    }).Else(()=>{
      shown.assign(sharedCurve?develop(c.mul(u.exposure)):(neutralToneMapping as unknown as (c:V3,e:F)=>V3)(c,u.exposure))
    })
    const paper=(sRGBTransferOETF as unknown as (c:V3)=>V3)(shown).toVar()
    if(part==='lens')If(photo.greaterThan(0),()=>{paper.assign(noisy(paper,grains,u.turn))})
    return vec4(paper,1)
  })()
  return {field,shrink,shrinkRange,gather,surround,settle,smooth,extract,blur,composite,visibility}
}
