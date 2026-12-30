import {cityGlass} from '../../buildings/glass.js'
import {group,paint} from '../../../render/mesh.js'
import {east,south,yaw} from './ground.js'
import {Stonework} from './masonry.js'
import {choir,tower} from './tower.js'
import {nave} from './nave.js'
import {terrace} from './terrace.js'

export {kallioSurface} from './ground.js'
export const replacedIds=['b740965']

export function createKallio(){
  const root=group('Kallion kirkko')
  const m=new Stonework(),rock=paint(),glass=cityGlass(paint())
  terrace(m)
  nave(m)
  tower(m)
  choir(m)
  m.stone.add(root,rock,'Sonck • granite and copper',true)
  m.glass.add(root,glass,'Choir, nave and chapel glazing')
  root.position.set(east,0,south)
  root.rotation.y=yaw
  return {
    group:root,
    update(night:number){
      glass.emissive.setHex(0xffaf55).multiplyScalar(.73*night)
    },
    dispose(){
      root.removeFromParent()
      root.userData.dispose()
      rock.dispose()
      glass.dispose()
    }
  }
}
