import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,exp,float,length,max,mix,min,normalize,positionGeometry,screenSize,smoothstep,sqrt,texture,varying,vec2,vec3,vec4} from 'three/tsl'
import {number} from '../gpu/nodes.js'
import {grit} from '../grit.js'
import type {SkyUniforms} from '../weather.js'
import {UNSEEN,slopesAt,type Waves} from '../sea-waves.js'
import type {Lamp} from './lamps.js'
import type {Space} from './space.js'

/** What the streaks need of the sea: its height, where it is open, and its weather. `space` is the depth of the last picture. */
export interface Water {level:number;open(x:number,z:number):boolean;u:Pick<SkyUniforms,'t'|'wind'|'snow'|'sunDir'|'sunlight'|'sunBright'|'lid'>;space:Pick<Space,'rangeAt'|'pixel'>;
  /** The waves of Ultra. The lamps shine on the same ones that the player sees. */swells?:Waves}
/** Metres from a lamp towards the eye within which its light must find open water, and the steps on the way. */
const SHORE=90,STEP=13
/** Crests reach this far above the level of the sea. */
const CREST=.24

/** The share of a lamp's light that comes down on open water in front of it, from 0 to 1. Houses stand between the others and the sea. */
export function byTheWater(open:Water['open'],[x,,z]:readonly [x:number,y:number,z:number,...rest:unknown[]],eye:{x:number;z:number}){
  const dx=eye.x-x,dz=eye.z-z,far=Math.hypot(dx,dz)
  for(let s=0;s<Math.min(SHORE,far);s+=STEP)if(open(x+dx/far*s,z+dz/far*s))return 1-s/SHORE
  return 0
}

/** Every lamp by the sea draws a long broken streak on the water, towards whoever looks. Each streak lies on the water as a narrow
 * strip, along which waves of the right slope send the light to the eye. So quays, ships and bridges hide it like the water itself. */
export function createSeaLamps(most:number,haze:Node<'float'>,{level,open,u,space,swells}:Water,tint:readonly [r:number,g:number,b:number]){
  const g=new T.InstancedBufferGeometry(),at=new T.InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('lampHead',at)
  g.instanceCount=0
  const night=number(),material=new NodeMaterial(),head=attribute<'vec4'>('lampHead','vec4')
  const way=head.xz.sub(cameraPosition.xz).toVar(),far=max(length(way),1).toVar(),ahead=way.div(far).toVar()
  const eye=cameraPosition.y.sub(level),lamp=head.y.sub(level),rough=u.wind.mul(.05).add(.034)
  // The nearest and the farthest water that a steep wave can light, by the slope that it needs.
  const steep=rough.mul(4.6),from=eye.div(lamp.div(far).add(steep)).max(.6),to=far.sub(lamp.div(eye.div(far).add(steep)).max(.4))
  const along=mix(from,to,positionGeometry.y).toVar()
  /** Half the width at which a wave still sends the light sideways, in metres, `d` metres from the eye. */
  const spread=(d:Node<'float'>)=>rough.mul(.7).mul(eye.add(lamp.mul(d).div(max(far.sub(d),1))))
  const pixel=float(1.3).div(screenSize.y.mul(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y))
  const wide=max(spread(along).mul(3.2),pixel.mul(along).mul(3)).min(12).toVar()
  const shown=eye.greaterThan(.3).and(to.greaterThan(from)).select(1,0)
  // What hides a lamp from the eye mostly hides it from the water in front of the eye too: a house, a wood or the deck of its bridge.
  const lit=Fn(()=>{
    const at=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(head.xyz,1))).toVar(),place=at.xy.div(max(at.w,.1)).toVar(),sum=float(1).toVar()
    If(at.w.greaterThan(.1).and(max(place.x.abs(),place.y.abs()).lessThan(.99)),()=>{
      sum.assign(0)
      for(const [x,y] of [[0,0],[2,1],[-2,1],[0,3]]){
        const metres=space.rangeAt(place.mul(.5).add(.5).add(vec2(x,y).mul(space.pixel))).toVar()
        sum.addAssign(metres.lessThanEqual(0).or(metres.greaterThan(at.w.mul(.996).sub(1))).select(.25,0))
      }
    })
    return sum
  })()
  const flat=cameraPosition.xz.add(ahead.mul(along)).add(vec2(ahead.y.negate(),ahead.x).mul(wide.mul(positionGeometry.x)))
  const clip=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(flat.x,level+CREST,flat.y,1)))
  const vWay=varying(vec3(ahead,far)),vLamp=varying(vec2(lamp,head.w.mul(lit))),vEye=varying(eye),vFlat=varying(flat.sub(cameraPosition.xz)),vBase=varying(cameraPosition.xz)
  const thick=far.mul(haze),clear=varying(exp(thick.mul(thick).negate()))
  material.vertexNode=vec4(clip.xyz,clip.w).mul(shown)
  material.fragmentNode=Fn(()=>{
    const d=vFlat.dot(vWay.xy).toVar(),left=max(vWay.z.sub(d),.5).toVar(),side=vFlat.dot(vec2(vWay.y.negate(),vWay.x)).toVar(),place=vFlat.add(vBase).toVar()
    if(swells){
      // Every face that sends the lamp to the eye, as with the path of the sun.
      const [big,middle,small]=[0,1,2].map(i=>slopesAt(swells,place,i).toVar()) as unknown as [Node<'vec4'>,Node<'vec4'>,Node<'vec4'>]
      const ripples=u.wind.mul(1.6).add(.1).min(1).toVar(),s=big.xy.add(middle.xy).add(small.xy.mul(ripples)).mul(.9).toVar()
      const wide=max(big.zw.sub(big.xy.mul(big.xy)),0).add(max(middle.zw.sub(middle.xy.mul(middle.xy)),0)).add(max(small.zw.sub(small.xy.mul(small.xy)),0).add(UNSEEN).mul(ripples)).add(.0011)
        .add(min(s.dFdx().pow2().add(s.dFdy().pow2()).mul(.3),.02)).toVar()
      const eyeward=normalize(vec3(vFlat.x.negate(),vEye,vFlat.y.negate())).toVar(),lampward=normalize(vec3(vWay.x.mul(vWay.z).sub(vFlat.x),vLamp.x,vWay.y.mul(vWay.z).sub(vFlat.y))).toVar()
      const half=eyeward.add(lampward).toVar(),off=half.xz.div(max(half.y,.01)).add(s).toVar(),fresnel=eyeward.dot(normalize(half)).clamp(0,1).oneMinus().pow(5).mul(.98).add(.02)
      const share=exp(off.mul(off).div(wide).mul(-.75).dot(vec2(1))).mul(float(.0035).div(sqrt(wide.x.mul(wide.y))).min(.8))
      // The strip ends where this reaches zero.
      const reach=max(rough.mul(.7).mul(vEye.add(vLamp.x.mul(d).div(left))),pixel.mul(d)),tilt=vLamp.x.div(left).sub(vEye.div(d)).mul(.5).div(rough),across=side.div(reach)
      // The waves break its sides. Towards the eye it gets thin, and only the steepest faces still send a glint.
      const frayed=across.add(s.dot(vec2(vWay.y.negate(),vWay.x)).mul(5)).div(exp(tilt.mul(tilt).mul(-.07)).max(.35)).toVar(),border=exp(frayed.mul(frayed).mul(.33).add(tilt.mul(tilt).mul(.13)).negate()).sub(.045).max(0)
      const light=share.mul(fresnel.mul(1.6).add(.09)).mul(border).mul(vLamp.y)
      return vec4(vec3(tint[0],.8*tint[1],.5*tint[2]).mul(light.mul(night).mul(clear).mul(u.snow.oneMinus()).mul(2.1).div(vWay.z.mul(vWay.z).div(360_000).add(1))),1)
    }
    // Long crests lie across the wind. Two trains that pass through each other make the water flicker in place.
    const crest=(turn:readonly [number,number],size:readonly [number,number],pace:number)=>{
      const p=vec2(place.x.mul(turn[0]).sub(place.y.mul(turn[1])),place.x.mul(turn[1]).add(place.y.mul(turn[0])))
      return texture(grit,p.mul(vec2(...size)).add(vec2(0,u.t.mul(pace))).div(256))
    }
    const one=crest([.84,.54],[.55,1.9],1.5),two=crest([.93,-.37],[.8,2.6],-1.9),small=crest([.75,.66],[1.9,6.1],2.6),slow=crest([.6,.8],[.09,.21],.12)
    const wave=one.r.add(two.g).sub(1).add(small.b.sub(.5).mul(.8)).toVar(),half=rough.mul(.7).mul(vEye.add(vLamp.x.mul(d).div(left))).toVar(),least=pixel.mul(d)
    const drawn=max(half,least).toVar()
    side.addAssign(one.b.sub(.5).add(two.a.sub(.5)).mul(drawn).mul(1.7))
    const across=side.div(drawn),tilt=vLamp.x.div(left).sub(vEye.div(d)).mul(.5).div(rough)
    // Single crests light up near the eye. Far away they run together into one line.
    const broken=smoothstep(-.08,.16,wave.add(slow.r.sub(.5).mul(.5)))
    const glancing=vEye.div(d).min(1).oneMinus().pow(3).mul(.7).add(.12)
    // The strip ends where this reaches zero.
    const strength=exp(across.mul(across).add(tilt.mul(tilt)).mul(-.5)).sub(.07).max(0).mul(broken).mul(glancing).mul(half.div(drawn).min(1)).mul(vLamp.y).mul(two.b.mul(1.3).add(.35))
    return vec4(vec3(tint[0],.8*tint[1],.5*tint[2]).mul(strength.mul(night).mul(clear).mul(u.snow.oneMinus()).mul(1.25).div(vWay.z.mul(vWay.z).div(360_000).add(1))),1)
  })()
  Object.assign(material,{name:'Lamps on the sea',lights:false,fog:false,transparent:true,depthWrite:false,side:T.DoubleSide,
    // Where streaks cross, the brightest counts. Their sum would turn a row of lamps into one white sheet.
    blending:T.CustomBlending,blendEquation:T.MaxEquation,blendEquationAlpha:T.AddEquation,
    blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const mesh=new T.Mesh(g,material)
  mesh.name='Lamps on the sea'
  mesh.frustumCulled=false
  // After the water.
  mesh.renderOrder=5001
  let count=0
  return {mesh,night,
    begin(){count=0},
    add(lamp:Lamp,eye:{x:number;z:number}){
      if(count>=most)return
      const share=byTheWater(open,lamp,eye)
      if(share)at.setXYZW(count++,lamp[0],lamp[1],lamp[2],share)
    },
    end(){g.instanceCount=count;at.needsUpdate=true},
    dispose(){g.dispose();material.dispose()}}
}
