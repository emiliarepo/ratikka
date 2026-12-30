import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,exp,float,length,max,min,mix,mx_noise_float,positionGeometry,screenSize,smoothstep,sqrt,varying,vec2,vec3,vec4} from 'three/tsl'
import {frost} from '../frost.js'
import {number} from '../gpu/nodes.js'

type F=Node<'float'>
const STEPS=28
/** How far plates of ice rock out of the level as they sink, in radians. */
const ROCK=.024
/** Metres above the eye to which the air is full of them. */
const DEEP=190
/** The light of one watt of a lamp in a pillar, a metre above it. */
const SHARE=.05

/** Light pillars. Thin plates of ice sink level through still air, and each is a small mirror. Those that send a lamp to the eye hang halfway
 * between the two, so the eye sees the lamp drawn out into a column that stands on it. At `e` metres above a lamp, as the eye measures it there,
 * the light is that of the plates `e / 2` above the middle of the way. It falls as 1 / e, and with the share that ice mirrors at that angle:
 * nearly all of it at a flat one. The column is as wide as the plates rock, times its height above the eye. So a lamp far away has a low, thin
 * and bright one, and one close by a tall, pale and wide one. */
export function createPillars(most:number,haze:F){
  const g=new T.InstancedBufferGeometry(),corners:number[]=[],order:number[]=[]
  const at=new T.InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(T.DynamicDrawUsage),colours=new T.InstancedBufferAttribute(new Float32Array(most*3),3).setUsage(T.DynamicDrawUsage)
  for(let i=0;i<=STEPS;i++){
    corners.push(-1,i/STEPS,0,1,i/STEPS,0)
    if(i<STEPS)order.push(i*2,i*2+1,i*2+2,i*2+2,i*2+1,i*2+3)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(corners,3))
  g.setIndex(order)
  g.setAttribute('lampHead',at)
  g.setAttribute('lampLight',colours)
  g.instanceCount=0
  const night=number(),time=number(),material=new NodeMaterial(),head=attribute<'vec4'>('lampHead','vec4')
  const way=head.xz.sub(cameraPosition.xz).toVar(),far=max(length(way),.5).toVar(),ahead=way.div(far).toVar(),side=vec2(ahead.y.negate(),ahead.x)
  const rise=head.y.sub(cameraPosition.y)
  const e=positionGeometry.y.mul(positionGeometry.y).mul(max(float(DEEP*2).sub(rise),1)).toVar(),high=e.add(rise).toVar(),slant=length(vec2(high,far)).toVar(),sine=max(high.div(slant),.0001).toVar()
  // Fresnel for ice, off the lower face and once more from inside off the upper one.
  const inside=sqrt(float(1).sub(float(1).sub(sine.mul(sine)).div(1.31*1.31))).toVar()
  const across=sine.sub(inside.mul(1.31)).div(sine.add(inside.mul(1.31))),along=inside.sub(sine.mul(1.31)).div(inside.add(sine.mul(1.31)))
  const once=across.mul(across).add(along.mul(along)).mul(.5),mirrored=once.mul(2).div(once.add(1))
  // Halfway to the lamp, and half as high as the eye sees it there.
  const middle=mix(cameraPosition.xz,head.xz,.5),plates=high.mul(.5)
  const sheet=mx_noise_float(vec3(middle.x.div(260).add(time.mul(.004)),plates.div(26),middle.y.div(260))).mul(.55).add(mx_noise_float(vec3(middle.x.div(70),plates.div(9),middle.y.div(70).add(time.mul(.01)))).mul(.3))
  const density=exp(plates.div(DEEP*.42).negate()).mul(smoothstep(DEEP*.6,DEEP,plates).oneMinus()).mul(max(sheet.mul(1.5).add(.75),.08))
  const pixel=float(1).div(screenSize.y.mul(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y)).mul(2).mul(slant)
  const real=high.max(0).mul(ROCK).add(.14).toVar(),drawn=max(real,pixel.mul(.7)).toVar()
  const light=mirrored.mul(density).mul(SHARE).div(e.add(far.mul(ROCK*.5)).add(.8)).mul(min(slant.div(far),4)).mul(real.div(drawn)).mul(smoothstep(0,ROCK,high.div(far))).mul(smoothstep(3,12,far))
  const thick=far.mul(haze),clear=exp(thick.mul(thick).negate())
  const place=vec3(head.x,head.y.add(e),head.z).add(vec3(side.x,0,side.y).mul(positionGeometry.x).mul(drawn).mul(2.6))
  material.vertexNode=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(place,1)))
  const vLight=varying(attribute<'vec3'>('lampLight','vec3').mul(light.mul(clear))),vAcross=varying(positionGeometry.x)
  material.fragmentNode=Fn(()=>{
    const x=vAcross.mul(2.6)
    return vec4(vLight.mul(exp(x.mul(x).mul(-.5))).mul(night).mul(frost),1)
  })()
  Object.assign(material,{name:'Light pillars',lights:false,fog:false,transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const mesh=new T.Mesh(g,material)
  mesh.name='Light pillars'
  mesh.frustumCulled=false
  mesh.renderOrder=5002
  let count=0
  return {mesh,night,time,
    begin(){count=0},
    add(x:number,y:number,z:number,watt:number,r:number,g:number,b:number){
      if(count>=most||watt<=0)return
      at.setXYZW(count,x,y,z,1)
      colours.setXYZ(count++,r*watt,g*watt,b*watt)
    },
    end(){g.instanceCount=count;at.needsUpdate=colours.needsUpdate=true},
    dispose(){g.dispose();material.dispose()}}
}
