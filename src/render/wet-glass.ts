import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,float,fwidth,length,min,mix,positionGeometry,sign,smoothstep,varying,vec2,vec3,vec4} from 'three/tsl'
import {number} from './gpu/nodes.js'
import {cinemaUniforms,createCinema,dropNodes,TRAM_SIDE as SIDE,type CinemaFrame} from './optics/cinema.js'
import type {Sky} from './weather.js'

const upright=(x:number,from:number,to:number)=>[x,.6,from,x,.6,to,x,3.4,from,x,3.4,to]

/** Drops on the windows of the own car, for phones and for computers below High. The
 * final pass of High bends its finished picture in every drop. Without that pass these
 * are panes of clear glass, where each drop is dark in its crown and at its rim, with
 * the sky in its foot. */
export function wetGlass(sky:Sky){
  const u=cinemaUniforms(),cinema=createCinema(sky,u),raindrops=dropNodes(u,sky.u.grains.value,false),along=number()
  const pane=(name:string,corners:number[],place:Node<'vec3'>,on:Node<'vec2'>,facing:Node<'float'>)=>{
    const g=new T.BufferGeometry(),m=new NodeMaterial()
    g.setAttribute('position',new T.Float32BufferAttribute(corners,3))
    g.setIndex(Array.from({length:corners.length/12},(_,i)=>[0,1,2,2,1,3].map(n=>n+i*4)).flat())
    const at=varying(on),side=varying(facing)
    Object.assign(m,{name,lights:false,fog:false,transparent:true,depthWrite:false,side:T.DoubleSide,
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
      positionNode:place,
      fragmentNode:Fn(()=>{
        const drop=raindrops(at,fwidth(at),side).toVar(),foot=smoothstep(.75,-.85,drop.y)
        const rim=smoothstep(.45,1,min(1,length(drop.xy)))
        return vec4(sky.u.airTint.mul(foot.mul(foot).mul(rim.oneMinus()).mul(drop.z).mul(.5).add(drop.w.mul(.09))),mix(foot.oneMinus().mul(.38),.62,rim).mul(drop.z))
      })()})
    const mesh=new T.Mesh(g,m)
    mesh.name=name
    mesh.renderOrder=20
    mesh.frustumCulled=mesh.matrixAutoUpdate=false
    return mesh
  }
  const p=positionGeometry
  // The windscreen leans back from its foot.
  const front=pane('Drops on the windscreen',[-1.16,.9,0,1.16,.9,0,-1.16,3.3,0,1.16,3.3,0],vec3(p.xy,u.pane.x.add(u.pane.y.mul(p.y.sub(.97)))),p.xy,float(0))
  const way=vec2(sign(p.x).negate().mul(p.z.add(along)),p.y)
  const sides=pane('Drops on the windows',[...upright(-SIDE,-5,5),...upright(SIDE,-5,5)],p,way,sign(p.x).negate())
  // In the cab the windows end at the windscreen.
  const cab=pane('Drops on the cab windows',[...upright(-SIDE,-5,1),...upright(SIDE,-5,1)],p,way,sign(p.x).negate())
  const group=new T.Group(),eye=new T.Vector3(),ahead=new T.Vector3(),aside=new T.Vector3(),up=new T.Vector3(0,1,0)
  group.add(front,sides,cab)
  let first=true
  function update(ctx:CinemaFrame,camera:T.PerspectiveCamera){
    // The final pass of High draws its own drops.
    if(sky.u.film.value>0){
      front.visible=sides.visible=cab.visible=false
      return
    }
    const c=ctx.cabin
    camera.updateWorldMatrix(true,false)
    cinema.update(ctx,camera,true,false)
    const wet=!!c&&u.wetGlass.value>0
    // The first frame here draws dry glass, so that rain brings no new shaders.
    front.visible=first||wet&&u.blade.value.w>0
    sides.visible=first||wet&&!c.front
    cab.visible=first||wet&&c.front
    first=false
    if(!wet)return
    front.matrix.copy(u.carLocal.value).invert().premultiply(camera.matrixWorld)
    eye.setFromMatrixPosition(camera.matrixWorld)
    ahead.set(c.tx,0,c.tz)
    aside.set(-c.tz,0,c.tx).multiplyScalar(u.pane.value.z/SIDE)
    along.value=c.along
    // Level with the car, in the middle of it and beside the eye.
    const gone=(eye.x-c.x)*c.tx+(eye.z-c.z)*c.tz
    sides.matrix.makeBasis(aside,up,ahead).setPosition(c.x+c.tx*gone,c.y,c.z+c.tz*gone)
    cab.matrix.copy(sides.matrix)
  }
  return {group,update,get wiper(){return cinema.wiper}}
}
