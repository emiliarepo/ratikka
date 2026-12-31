import {AddEquation,BufferGeometry,CustomBlending,Float32BufferAttribute,Mesh,OneFactor,ZeroFactor,type Matrix4} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {Fn,abs,exp,float,mix,modelWorldMatrix,normalize,positionGeometry,smoothstep,varying,vec2,vec3,vec4} from 'three/tsl'
import {openSky} from '../../render/gpu/lit.js'
import {grain} from '../../render/gpu/grain.js'
import {number} from '../../render/gpu/nodes.js'
import {skyIn,sunReaches,tones,windowSun} from '../../render/rainlight/shaders.js'
import {eye,lampLight} from './light.js'

/** Half the width of the picture of the steam and its height, in metres. */
const WIDE=.045,HIGH=.24
/** How much of it there is, and how long it has risen, in seconds. */
const heat=number(0),risen=number(0)
const wisps=Fn(()=>{
  const at=varying(positionGeometry.xy),up=at.y.div(HIGH).toVar()
  // It leaves the cup as one ribbon that wavers more and frays the higher it gets.
  const bend=grain(vec2(up.mul(2.6).sub(risen.mul(.55)),3.5)).sub(.5).mul(up).mul(.05).add(grain(vec2(up.mul(7).sub(risen.mul(1.3)),8.5)).sub(.5).mul(up.sqrt()).mul(.016))
  const off=at.x.sub(bend).toVar(),wide=mix(.015,.026,up)
  const threads=grain(vec2(off.mul(150).add(up.mul(3)),up.mul(5).sub(risen.mul(1.5)))).mul(.65).add(grain(vec2(off.mul(330).add(40),up.mul(9).sub(risen.mul(2.1)))).mul(.35))
  const much=exp(off.div(wide).pow2().negate()).mul(smoothstep(.28,.76,threads)).mul(smoothstep(0,.12,up)).mul(float(1).sub(up).max(0).pow(1.3)).mul(smoothstep(WIDE,WIDE*.7,abs(at.x)))
  // Where a house shades the cup, the steam is as pale as the sky. With a share of the sun all the same it burned like a flame in the dark cab.
  const sunny=sunReaches(modelWorldMatrix.mul(vec4(0,HIGH*.4,0,1)).xyz.add(vec3(tones.sunDir).mul(2.2)))
  const light=mix(vec3(skyIn),vec3(skyIn.y),.6).mul(.21).add(vec3(.3,.25,.18).mul(windowSun).mul(sunny)).mul(mix(.04,1,openSky)).add(lampLight().mul(.014)).add(.003)
  return light.mul(much).mul(heat)
})

/** What rises from hot coffee while it is cold outside. It turns to whoever looks, and adds its light to what is behind it. */
export class Steam extends Mesh<BufferGeometry,MeshBasicNodeMaterial>{
  constructor(){
    const geometry=new BufferGeometry(),material=new MeshBasicNodeMaterial()
    geometry.setAttribute('position',new Float32BufferAttribute([-WIDE,0,0,WIDE,0,0,-WIDE,HIGH,0,WIDE,HIGH,0],3))
    geometry.setIndex([0,1,2,2,1,3])
    material.positionNode=normalize(vec3(eye.z,0,eye.x.negate())).mul(positionGeometry.x).add(vec3(0,positionGeometry.y,0))
    material.colorNode=wisps()
    Object.assign(material,{transparent:true,depthWrite:false,fog:false,toneMapped:false,blending:CustomBlending,blendEquation:AddEquation,
      blendSrc:OneFactor,blendDst:OneFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor})
    super(geometry,material)
    this.name='Steam'
    this.frustumCulled=false
    this.renderOrder=9490
  }
  /** Let as much of it rise from a cup as is hot, `age` seconds after it was poured. */
  rise(cup:Matrix4,hot:number,age:number){
    this.visible=hot>0
    if(!hot)return
    this.position.setFromMatrixPosition(cup)
    heat.value=hot
    risen.value=age
  }
}
