import {BufferAttribute,DoubleSide,InstancedBufferAttribute,InstancedBufferGeometry,Mesh,type PerspectiveCamera} from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {attribute,cameraPosition,exp,float,mix,positionGeometry,positionWorld,screenUV,smoothstep,varying,vec2,vec3,vec4} from 'three/tsl'
import {createAir} from '../../render/sky.js'
import {number} from '../../render/gpu/nodes.js'
import type {Stage} from '../stage.js'

/** Clouds within so many metres of the start, the layers that each has, and how fast they drift in metres a second. */
const MANY=26,WIDE=9000,LAYERS=3,DRIFT=5
/** Metres above the sea between which they lie. The eye waits far above them. */
const HIGH=[640,860] as const
/** The share of the picture to each side of its middle that they leave free, and where they are whole. */
const FREE=[.2,.47] as const
const lot=(n:number)=>{const x=Math.sin(n*127.1+31.7)*43758.5453;return x-Math.floor(x)}

/** Where they lie: x, height, z and half their length, and then a turn and a number of their own. No two lie on each other. */
export function scatter(x:number,z:number){
  const spots=new Float32Array(4*MANY*LAYERS),lots=new Float32Array(4*MANY*LAYERS)
  for(let i=0,n=0;i<MANY;i++){
    const a=i*2.39996,r=WIDE*Math.sqrt((i+.5)/MANY),half=420+620*lot(i+7),y=HIGH[0]+(HIGH[1]-HIGH[0])*lot(i+90)
    for(let k=0;k<LAYERS;k++,n++){
      spots.set([x+r*Math.cos(a)+300*(lot(i)-.5),y+k*half*.045,z+r*Math.sin(a)+300*(lot(i+40)-.5),half*(1-k*.13)],4*n)
      lots.set([.5+.5*(lot(i+200)-.5),lot(i+300)*200,k/LAYERS,0],4*n)
    }
  }
  return {spots,lots}
}

/** A few thin clouds below the eye, at the sides of the picture. They only show how high it is. */
export class LowClouds {
  readonly mesh:Mesh<InstancedBufferGeometry,MeshBasicNodeMaterial>
  private readonly amount=number(0)
  private readonly gone=number(0)
  constructor(private readonly stage:Stage,x:number,z:number){
    const shape=new InstancedBufferGeometry(),{spots,lots}=scatter(x,z)
    shape.setAttribute('position',new BufferAttribute(new Float32Array([-1,0,-1,1,0,-1,1,0,1,-1,0,1]),3))
    shape.setIndex([0,1,2,0,2,3])
    shape.setAttribute('spot',new InstancedBufferAttribute(spots,4))
    shape.setAttribute('lot',new InstancedBufferAttribute(lots,4))
    shape.instanceCount=MANY*LAYERS
    this.mesh=new Mesh(shape,this.paint())
    this.mesh.name='Low clouds'
    this.mesh.frustumCulled=false
    // The lights of the streets shine up through them.
    this.mesh.renderOrder=6002
    this.mesh.visible=false
    stage.scene.add(this.mesh)
  }
  private paint(){
    const {u}=this.stage.sky,{noise}=createAir(u,u.grains.value),spot=attribute<'vec4'>('spot','vec4'),own=attribute<'vec4'>('lot','vec4')
    const c=own.x.cos(),s=own.x.sin(),long=positionGeometry.x.mul(spot.w),wide=positionGeometry.z.mul(spot.w).mul(.5)
    const m=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:DoubleSide,fog:false})
    m.positionNode=vec3(spot.x.add(long.mul(c)).sub(wide.mul(s)).add(this.gone),spot.y,spot.z.add(long.mul(s)).add(wide.mul(c)))
    const on=varying(vec2(long,wide)),at=varying(positionGeometry.xz),seed=varying(own.y),layer=varying(own.z)
    // The same cloud in every layer, and less of it further up. It changes its form while it drifts.
    const p=on.div(230).add(seed).toVar(),slow=this.gone.div(900)
    const form=noise(p.add(vec2(slow,0))).mul(.5).add(noise(p.mul(2.3).add(vec2(17,slow.negate()))).mul(.28)).add(noise(p.mul(5.7).add(41)).mul(.15)).add(noise(p.mul(13).add(9)).mul(.07))
    const edge=float(1).sub(at.length()).clamp(0,1),body=smoothstep(.42,.86,form.add(edge.sub(.55).mul(.55)).sub(layer.mul(.1))).mul(smoothstep(0,.3,edge)).toVar()
    const eye=cameraPosition.sub(positionWorld),away=eye.length(),thick=away.mul(u.haze)
    const aside=smoothstep(...FREE,screenUV.x.sub(.5).abs())
    // Whoever passes their height is in no cloud, and none comes close.
    const clear=smoothstep(120,420,eye.y.abs()).mul(smoothstep(500,1300,away)).mul(exp(thick.mul(thick).negate()))
    const paint=mix(u.skyMid,u.horizon,.45).mul(layer.mul(.3).add(.8)).add(vec3(1,.62,.34).mul(u.night).mul(.012))
    m.colorNode=vec4(paint,body.mul(aside).mul(clear).mul(this.amount).mul(.3)) as unknown as Node<'vec4'>
    return m
  }
  show(eye:PerspectiveCamera,up:number,dt:number){
    this.gone.value+=DRIFT*dt
    // Fog and falling snow have no clouds below them.
    this.amount.value=up*(1-this.stage.sky.u.mist.value)
    this.mesh.visible=eye.position.y>300&&this.amount.value>.01
  }
  dispose(){
    this.stage.scene.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
