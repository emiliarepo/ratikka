import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,exp,float,length,max,min,mix,mx_noise_float,positionGeometry,screenSize,smoothstep,sqrt,step,varying,vec2,vec3,vec4} from 'three/tsl'
import {frost,outshone} from '../frost.js'
import {number} from '../gpu/nodes.js'
import {mainsAt} from '../mains.js'

type F=Node<'float'>
const STEPS=28
/** How far plates of ice rock out of the level as they sink, in radians. */
export const ROCK=.014
/** Metres above the lamp to which a pillar is drawn. */
const HIGH=560
/** The light of one watt of a lamp in a pillar, a metre above it. */
const SHARE=.1
/** Lamps with a tall pillar are so rare that a wide view shows a handful. One lamp of so many watts, or as many weaker ones together, has one. */
const STRONG=3600
/** One in so many of the others has a short glow above it. The rest have none. */
const GLOWS=7
/** Pixels of the picture that the edge of a pillar takes at least. Sharp ones side by side look like a barcode. */
const SOFT=2.2
/** How far their colours are pulled apart. */
const VIVID=1.7

/** The share of ice that is left so many metres above the eye, in air that holds some up to `top`. For an eye far above the lamp the height is below zero,
 * and the power of it would grow past all numbers. Times a light of zero that is no number, and a black block in the picture. */
export const thinned=(height:F,top:F)=>exp(max(height,0).div(top.mul(.38)).negate()).mul(smoothstep(top.mul(.3),top,height).oneMinus().pow(1.6))

/** Light pillars. Thin plates of ice sink level through still air, and each is a small mirror. Those that send a lamp to the eye hang halfway
 * between the two, so the eye sees the lamp drawn out into a column that stands on it. At `e` metres above a lamp, as the eye measures it there,
 * the light is that of the plates `e / 2` above the middle of the way. It falls as 1 / e, and with the share that ice mirrors at that angle:
 * nearly all of it at a flat one. The column is as wide as the plates rock, times its height above the eye. High up it is drawn thinner than that, or it would look like a beam.
 * Most lamps never fill enough of the air to show one: the crystals drift in patches, and only the strongest lamps reach far up. */
export function createPillars(haze:F,/** Room for so many of them. */most:number){
  const corners:number[]=[],order:number[]=[]
  for(let i=0;i<=STEPS;i++){
    corners.push(-1,i/STEPS,0,1,i/STEPS,0)
    if(i<STEPS)order.push(i*2,i*2+1,i*2+2,i*2+2,i*2+1,i*2+3)
  }
  const strip=new T.Float32BufferAttribute(corners,3)
  const night=number(),time=number(),material=new NodeMaterial(),head=attribute<'vec4'>('lampHead','vec4')
  const way=head.xz.sub(cameraPosition.xz).toVar(),far=max(length(way),.5).toVar(),ahead=way.div(far).toVar(),side=vec2(ahead.y.negate(),ahead.x)
  const rise=head.y.sub(cameraPosition.y)
  const e=positionGeometry.y.mul(positionGeometry.y).mul(HIGH).toVar(),high=e.add(rise).toVar(),slant=length(vec2(high,far)).toVar(),sine=max(high.div(slant),.0001).toVar()
  // Fresnel for ice, off the lower face and once more from inside off the upper one.
  const inside=sqrt(float(1).sub(float(1).sub(sine.mul(sine)).div(1.31*1.31))).toVar()
  const across=sine.sub(inside.mul(1.31)).div(sine.add(inside.mul(1.31))),along=inside.sub(sine.mul(1.31)).div(inside.add(sine.mul(1.31)))
  const once=across.mul(across).add(along.mul(along)).mul(.5),mirrored=once.mul(2).div(once.add(1))
  // Halfway to the lamp, and half as high as the eye sees it there.
  const middle=mix(cameraPosition.xz,head.xz,.5),plates=high.mul(.5)
  // Each lamp has its own patch of air.
  const lot=(n:number)=>head.w.mul(n).fract(),tall=step(1,head.w)
  const strong=mix(float(.13),lot(7).mul(.4).add(.5),tall),top=mix(lot(17).mul(16).add(12),lot(17).mul(95).add(60),tall)
  const breath=mx_noise_float(vec3(head.w.mul(311),time.div(34),lot(53).mul(97))).mul(.55).add(.85).clamp(.2,1.3)
  // Veils of crystals drift by, and in still air they gather in thin layers, one over the other, that all pillars share. Where the lowest air has
  // none, a pillar floats without a foot.
  const veil=mx_noise_float(vec3(middle.x.div(330).add(time.mul(.003)),plates.div(120),middle.y.div(330))).mul(1.5).add(.6).clamp(.03,1.4)
  const layer=mx_noise_float(vec3(middle.x.div(600),plates.div(10).add(mx_noise_float(middle.div(210)).mul(1.6)),middle.y.div(600).add(time.mul(.004)))).mul(1.5).add(.62).clamp(.06,1.5)
  const floor=mx_noise_float(middle.div(290).add(4.7)).mul(1.6).add(lot(29).mul(.7)).sub(.55).max(0).mul(46),foot=smoothstep(floor.mul(.55),floor.mul(1.3).add(.01),plates).mul(.97).add(.03)
  const density=thinned(plates,top).mul(veil).mul(layer).mul(foot).mul(strong).mul(breath)
  const pixel=float(1).div(screenSize.y.mul(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y)).mul(2).mul(slant)
  // Some plates lie much farther out of the level than most, so high up it fades more slowly than 1 / e.
  const near=far.mul(ROCK*.5).add(.8).toVar()
  const real=high.max(0).mul(ROCK).div(high.max(0).div(80).add(1)).add(.14).toVar(),drawn=max(real,pixel.mul(SOFT)).toVar()
  const light=mirrored.mul(density).mul(SHARE).div(near.pow(.3).mul(e.add(near).pow(.7))).mul(min(slant.div(far),4)).mul(real.div(drawn)).mul(exp(e.div(drawn).mul(-1.1)).oneMinus()).mul(smoothstep(0,ROCK,high.div(far))).mul(smoothstep(85,360,far).pow(1.3).mul(.98).add(.02))
  const thick=far.mul(haze),clear=exp(thick.mul(thick).negate())
  const place=vec3(head.x,head.y.add(e),head.z).add(vec3(side.x,0,side.y).mul(positionGeometry.x).mul(drawn).mul(2.6))
  material.vertexNode=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(place,1)))
  const vLight=varying(attribute<'vec3'>('lampLight','vec3').mul(light.mul(clear).mul(mainsAt(head.xz)))),vAcross=varying(positionGeometry.x)
  material.fragmentNode=Fn(()=>{
    const x=vAcross.mul(2.6)
    return vec4(vLight.mul(exp(x.mul(x).mul(-.5))).mul(night.pow(3)).mul(frost).mul(outshone),1)
  })()
  Object.assign(material,{name:'Light pillars',lights:false,fog:false,transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const g=new T.InstancedBufferGeometry()
  const at=new T.InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(T.DynamicDrawUsage),colours=new T.InstancedBufferAttribute(new Float32Array(most*3),3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',strip)
  g.setIndex(order)
  g.setAttribute('lampHead',at)
  g.setAttribute('lampLight',colours)
  g.instanceCount=0
  const mesh=new T.Mesh(g,material)
  mesh.name='Light pillars'
  mesh.frustumCulled=false
  mesh.renderOrder=5002
  let count=0
  return {mesh,night,time,
    /** All lamps are given anew between this and `end`. */
    begin(){count=0},
    add(x:number,y:number,z:number,watt:number,r:number,g:number,b:number){
      const place=Math.sin(x*12.9898+z*78.233)*43758.5453,lot=place-Math.floor(place),tall=watt/STRONG,short=(1-tall)/GLOWS
      if(count>=most||lot>=tall+short)return
      // The whole number says that it is tall, and what is left tells one from another.
      at.setXYZW(count,x,y,z,lot<tall?1+lot/tall*.999:(lot-tall)/short*.999)
      // The lamp itself is so bright that it looks white. Its pillar is faint enough to show the colour.
      const grey=(r+g+b)/3,deep=(c:number)=>Math.max(0,grey+(c-grey)*VIVID)*watt
      colours.setXYZ(count++,deep(r),deep(g),deep(b))
    },
    end(){g.instanceCount=count;at.needsUpdate=colours.needsUpdate=true},
    dispose(){g.dispose();material.dispose();mesh.removeFromParent()}}
}
