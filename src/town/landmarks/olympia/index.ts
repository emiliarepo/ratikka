import * as T from 'three'
import {packSurface} from '../../../render/packed.js'
import {Parts,finish,paving} from './finish.js'
import {angle,blocks,east,local,south,world} from './site.js'
import {terminal} from './hall.js'
import {portico} from './canopy.js'
import {signage} from './signs.js'

export const replacedIds=['b740267']
type Ground={surface(x:number,z:number):{y:number}}
type Camera={position:{x:number,z:number}}

// Paint just the door apron on the 1 m NE–SW terrain triangles. No new
// walking level. Defer until the tile is loaded, keep it out of coarse LODs.
function apron(group:T.Group,ground:Ground,material:T.Material){
  const m=new Parts()
  m.kind=paving
  const [a,b]=world(40.4,5.75)
  const width=25
  for(let j=0;j<width;j++)for(let i=0;i<width;i++){
    const x=Math.floor(a)-12+i,z=Math.floor(b)-12+j
    const [u,v]=local(x,z)
    const y=ground.surface(x,z).y
    if(!(y>6&&y<10))return
    const k=j*width+i
    m.vertex([u,y,v],0xaca8a0)
    if(i&&j)m.i.push(k-width-1,k-1,k-width,k-width,k-1,k)
  }
  return m.build(group,material,'Olympiaranta · Kiveys')
}

export function createOlympia(quality=1,ground?:Ground){
  const group=new T.Group()
  group.name='Olympiaterminaali'
  group.position.set(east,0,south)
  group.rotation.y=-angle
  const night={value:0},mat=finish(night)
  const m=new Parts(),detail=new Parts()
  terminal(m,detail)
  portico(m,detail)
  const hall=m.build(group,mat,'Olympialaituri · M1',true)
  const trim=detail.build(group,mat,'Olympialaituri · Säleiköt')
  const far=new Parts()
  terminal(far)
  portico(far)
  const skyline=far.build(group,mat,'Olympialaituri · Siluetti')
  skyline.visible=false
  const signs=typeof document==='undefined'?undefined:signage(group)
  if(quality===0){
    packSurface(hall.geometry)
    packSurface(trim.geometry)
  }
  let pavingMesh:ReturnType<typeof apron>
  const stone=finish(night)
  stone.polygonOffset=true
  stone.polygonOffsetFactor=-1
  stone.polygonOffsetUnits=-2
  function update(ctx:{night:number},camera:Camera,level=quality){
    night.value=ctx.night
    const {x,z}=camera.position,[u,v]=local(x,z)
    const distance=Math.hypot(u-40.4,v-4.9)
    group.visible=distance<(level===0?1450:3150)
    skyline.visible=distance>=345
    hall.visible=!skyline.visible
    trim.visible=distance<(level===0?78:184)
    if(signs){
      signs.mesh.visible=distance<345
      signs.mesh.material.color.setScalar(.91+.72*ctx.night)
    }
    const near=distance<36
    if(near&&ground&&!pavingMesh)pavingMesh=apron(group,ground,stone)
    if(pavingMesh)pavingMesh.visible=near
  }
  function dispose(){
    hall.geometry.dispose();trim.geometry.dispose();skyline.geometry.dispose()
    pavingMesh?.geometry.dispose()
    signs?.dispose()
    mat.dispose();stone.dispose();group.clear()
  }
  return {group,blocks,update,dispose}
}
