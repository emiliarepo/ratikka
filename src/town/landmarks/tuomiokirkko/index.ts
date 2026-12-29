import {repeated} from '../../buildings/facade.js'
import {cityGlass} from '../../buildings/glass.js'
import type {Node} from 'three/webgpu'
import {abs,cos,float,fract,fwidth,select,sign,materialEmissive,max,min,normalGeometry,positionGeometry,smoothstep,step} from 'three/tsl'
import {dress,ink} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'
import {packSurface} from '../../../render/packed.js'
import {Batch,group,paint} from '../../../render/mesh.js'
import {east,south,yaw,blocks,foot,half,landing,lip,rise,slant,tuomiokirkkoSurface} from './ground.js'
import {Frame} from './masonry.js'
import {church} from './church.js'
import {terrace} from './terrace.js'

export const replacedIds=['b740432','b765817','b766658']
export {blocks,tuomiokirkkoSurface}

export function createTuomiokirkko(quality=1,sun?:Node<'vec3'>){
  const root=group('Helsingin tuomiokirkko'),solid=new Batch(),light=new Batch()
  const frame=new Frame(solid,light,quality>0)
  church(frame)
  terrace(frame)
  root.position.set(east,0,south)
  root.rotation.y=yaw
  const stone=paint(),windows=cityGlass(paint()),dusk={value:0}
  // Keep the shadows under the cornices when the floodlights come on.
  steady(dress(stone,{emissiveNode:materialEmissive.mul(ink).mul(ink)},light=>{
    // Fold the four porticos into one. The wall is at 24.715 m, the shafts at
    // 27.88 m. Their centres are 4 m apart, either side of the central door.
    const {x,y,z}=abs(positionGeometry),across=min(x,z),out=max(x,z)
    const depth=smoothstep(24.4,24.7,out).mul(smoothstep(24.72,27.88,out).oneMinus())
    const inside=depth.mul(smoothstep(9.8,11.5,across).oneMinus()).mul(smoothstep(31.43,31.65,y).oneMinus())
    const height=smoothstep(18.65,31.4,y)
    const recess=height.mul(.52).add(.29).add(cos(across.mul(Math.PI/2)).mul(.07))
    light.indirectDiffuse.mulAssign(inside.mul(recess).mul(smoothstep(18.45,18.75,y)).oneMinus())
    if(quality){
      // Every step juts out a little over its riser. Seen from the square that draws a worn, pale edge and a line of shade below it.
      const {x:u,y:up,z:v}=positionGeometry,down=u.mul(-slant).add(landing).sub(up).div(rise).toVar(),wide=fwidth(down).mul(.6).max(.02)
      const flight=step(abs(u),half).mul(step(lip-.1,v)).mul(step(v,foot+.1)).mul(step(.7,normalGeometry.z))
      const edge=repeated(down,wide,float(0),float(.2)),under=repeated(down,wide,float(.2),float(.36)),low=repeated(down,wide,float(.56),float(.44))
      light.directDiffuse.mulAssign(edge.mul(.12).sub(under.mul(.72)).sub(low.mul(.12)).mul(flight).add(1))
      light.indirectDiffuse.mulAssign(under.mul(.42).add(low.mul(.25)).mul(flight).oneMinus())
    }
    if(sun){
      // The square is outside the near shadow map. Project the wall
      // towards the sun in the frame of the nearest of the four porches.
      const c=Math.cos(yaw),s=Math.sin(yaw)
      const u=sun.x.mul(c).sub(sun.z.mul(s)),v=sun.x.mul(s).add(sun.z.mul(c))
      const face=z.greaterThan(x),p=positionGeometry
      const outward=select(face,v.mul(sign(p.z)),u.mul(sign(p.x))).toVar()
      const along=select(face,p.x,p.z),side=select(face,u,v)
      const distance=max(0,out.negate().add(27.88)).div(max(.05,outward)).toVar()
      const shaft=along.add(side.mul(distance)).toVar()
      const offset=abs(fract(shaft.div(4)).sub(.5)).mul(4)
      const columns=smoothstep(.62,.93,offset).oneMinus().mul(smoothstep(10.6,11,abs(shaft)).oneMinus())
      const roof=smoothstep(31.1,31.6,y.add(sun.y.mul(distance)))
      const beam=smoothstep(.02,.16,outward).mul(smoothstep(0,.1,sun.y))
      light.directDiffuse.mulAssign(max(roof,columns).mul(inside).mul(smoothstep(18.45,18.75,y)).mul(beam).mul(.95).oneMinus())
    }
  }),dusk)
  const shell=solid.add(root,stone,'Engel & Lohrmann',quality>0)
  if(quality===0&&shell)packSurface(shell.geometry)
  light.add(root,windows,'Ikkunat')
  function update(night:number){
    dusk.value=night
    stone.emissive.setHex(0xffedcd).multiplyScalar(.64*night)
    windows.emissive.setHex(0xffb862).multiplyScalar(1.09*night)
  }
  function dispose(){
    root.removeFromParent()
    root.userData.dispose()
    stone.dispose()
    windows.dispose()
  }
  return {group:root,update,dispose,blocks,surface:tuomiokirkkoSurface}
}
