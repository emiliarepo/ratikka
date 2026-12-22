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
  const stone=paint(),windows=paint()
  // Keep the shadows under the cornices when the floodlights come on.
  stone.customProgramCacheKey=()=> 'tuomiokirkko-lime'
  stone.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= diffuseColor.rgb * diffuseColor.rgb;')
  }
  const shell=solid.add(root,stone,'Engel & Lohrmann',quality>0)
  if(quality===0&&shell)packSurface(shell.geometry)
  light.add(root,windows,'Ikkunat')
  function update(night:number){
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
