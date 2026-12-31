import * as T from 'three'
import {group,paint} from '../../../render/mesh.js'
import {packSurface} from '../../../render/packed.js'
import {angle,blocks,east,south} from './site.js'
import {glazing,Shell} from './finish.js'
import {entrance} from './entrance.js'
import {hall} from './hall.js'
import {galleries} from './gallery.js'
import {signs} from './signs.js'
import {onMains} from '../../../render/dress.js'

export {blocks}
export const replacedIds=['b794282','b794284'] as const

export function createLansi(quality=1){
  const root=group('Länsiterminaali 2')
  root.position.set(east,0,south)
  root.rotation.y=-angle
  const b=new Shell(quality>0)
  entrance(b)
  hall(b)
  galleries(b)
  const metal=paint(),{glass,night}=glazing()
  const lights=onMains(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  lights.color.setScalar(.53)
  for(const mesh of [
    b.metal.add(root,metal,'Merialumiini ja teräs',true),
    b.glass.add(root,glass,'Lasiseinät ja matkustajasillat'),
    b.lights.add(root,lights,'Laituri ja sisäänkäynti')
  ])if(mesh)packSurface(mesh.geometry)
  signs(root)
  let disposed=false
  return {
    group:root,blocks,
    update(n:number,_clockSeconds:number){
      const f=Number.isFinite(n)?Math.min(1,Math.max(0,n)):0
      if(f===night.value)return
      night.value=f
      lights.color.setScalar(.53+.81*f)
    },
    dispose(){
      if(disposed)return
      disposed=true
      root.userData.dispose()
      metal.dispose();glass.dispose();lights.dispose()
    }
  }
}
