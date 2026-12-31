import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {attribute,cameraPosition,exp,float,hash,max,min,mix,positionGeometry,sin,smoothstep,varying,vec2,vec3,vec4} from 'three/tsl'
import {number} from '../../render/gpu/nodes.js'
import {mainsAt} from '../../render/mains.js'
import type {SkyUniforms} from '../../render/weather.js'

/** A lamp so near to water, in metres, is seen in it, up to so many metres of its way to the eye. */
const NEAR=46,LONG=420
/** The surface of the sea, with room for the plane of its own. */
const SEA=.34

/** The lamps of the shore, drawn out on the water towards the eye. `water` says whether there is some at a place. */
export function shoreLight(lamps:Iterable<readonly [x:number,z:number]>,water:(x:number,z:number)=>boolean,u:Pick<SkyUniforms,'night'|'haze'|'shutter'>){
  const feet:number[]=[]
  for(const [x,z] of lamps){
    let wet=false
    for(let a=0;a<8&&!wet;a++)wet=water(x+NEAR*Math.sin(a*Math.PI/4),z+NEAR*Math.cos(a*Math.PI/4))
    if(wet)feet.push(x,z)
  }
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,0,0,1,0,0,1,1,0,-1,1,0]),3))
  g.setIndex([0,1,2,0,2,3])
  g.setAttribute('foot',new T.InstancedBufferAttribute(new Float32Array(feet),2))
  g.instanceCount=feet.length/2
  const m=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,fog:false}),pixel=number(.001),time=number(0)
  Object.assign(m,{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const foot=attribute<'vec2'>('foot','vec2'),way=cameraPosition.xz.sub(foot),flat=max(way.length(),1).toVar(),to=way.div(flat).toVar(),high=max(cameraPosition.y,2)
  const lot=hash(foot.x.mul(3).add(foot.y.mul(917)).add(1e7)),away=flat.mul(flat).add(high.mul(high)).sqrt().toVar()
  // The flatter the look, the longer the light. From straight above it is a spot.
  const long=min(float(LONG).mul(lot.mul(lot).mul(1.1).add(.2)),flat.mul(.3)).mul(smoothstep(.02,.9,flat.div(away)).mul(.85).add(.15)),wide=max(float(1.5),away.mul(pixel).mul(.7)).toVar()
  const at=foot.add(to.mul(positionGeometry.y.mul(long))).add(vec2(to.y.negate(),to.x).mul(positionGeometry.x).mul(wide))
  m.positionNode=vec3(at.x,SEA,at.y)
  const along=varying(positionGeometry.y),across=varying(positionGeometry.x),run=varying(positionGeometry.y.mul(long)),thick=away.mul(u.haze)
  // Waves break it into pieces, which melt together far away.
  const wave=sin(run.mul(.55).add(varying(lot).mul(40)).add(time.mul(2.1))).mul(.5).add(.5),broken=mix(wave,float(.5),varying(smoothstep(500,1800,away)))
  const body=exp(along.mul(-2.6)).mul(float(1).sub(along)).mul(smoothstep(0,.03,along)).mul(float(1).sub(across.mul(across)))
  m.colorNode=vec4(vec3(1,.6,.27).mul(body).mul(broken.mul(1.1).add(.15)).mul(varying(lot.mul(13).fract().mul(.9).add(.2))).mul(varying(mainsAt(foot).mul(exp(thick.mul(thick).negate()).mul(float(1.5).div(wide).min(1).sqrt())))).mul(u.night).mul(u.shutter).mul(.3),0) as unknown as Node<'vec4'>
  const mesh=new T.Mesh(g,m)
  mesh.name='Lights on the water'
  mesh.frustumCulled=false
  mesh.renderOrder=5990
  return {mesh,pixel,time,count:feet.length/2,dispose(){g.dispose();m.dispose()}}
}
