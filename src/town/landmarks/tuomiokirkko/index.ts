import {abs,cos,materialEmissive,max,min,positionGeometry,smoothstep} from 'three/tsl'
import {dress,ink} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'
import {packSurface} from '../../../render/packed.js'
import {Batch,group,paint} from '../../../render/mesh.js'
import {east,south,yaw,blocks,tuomiokirkkoSurface} from './ground.js'
import {Frame} from './masonry.js'
import {church} from './church.js'
import {terrace} from './terrace.js'

export const replacedIds=['b740432','b765817','b766658']
export {blocks,tuomiokirkkoSurface}

export function createTuomiokirkko(quality=1){
  const root=group('Helsingin tuomiokirkko'),solid=new Batch(),light=new Batch()
  const frame=new Frame(solid,light,quality>0)
  church(frame)
  terrace(frame)
  root.position.set(east,0,south)
  root.rotation.y=yaw
  const stone=paint(),windows=paint(),dusk={value:0}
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
