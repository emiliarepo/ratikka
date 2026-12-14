// Count solid vertical rooftop faces in the actual game buffer, by building.
// Run after npm run build and a full bake. Use --all to include off-route cells.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {buildingKit} from '../web/view/buildings.js'
import {hydrate} from '../web/core/spatial.js'
import {enclosure} from '../web/view/roof.js'

const base=new URL('../web/city/',import.meta.url)
const meta=JSON.parse(readFileSync(new URL('city.json',base)))
const packed=name=>JSON.parse(gunzipSync(readFileSync(new URL(name,base))))
const all=process.argv.includes('--all')
const routes=packed('paths.rc').routes,cells=new Set()
if(!all)for(const {points} of Object.values(routes)){
  for(const [x,,z] of points)cells.add(Math.floor(x/192)+'_'+Math.floor(z/192))
}
const kit=buildingKit({u:{}}),skip=new Set()
let read=0,changed=0,wedge=0,caseCount=0,triangles=0
for(const key of meta.cells){
  if(!all&&!cells.has(key))continue
  const tile=hydrate(packed('tiles/'+key+'.rc'))
  for(const b of tile.buildings){
    if(!b.mesh)continue
    const mesh=kit.build({key,x:tile.x,z:tile.z,buildings:[b]},skip)
    if(!mesh)continue
    read++
    const {position,houseInfo:h,normal}=mesh.geometry.attributes
    let strips=0,plant=0
    for(let i=0;i<position.count;i+=3){
      if(Math.abs(normal.getY(i))>.29||h.getX(i)>=0)continue
      if(h.getX(i)===enclosure)plant++
      else strips++
    }
    triangles+=position.count/3
    if(plant+strips){
      changed++
      wedge+=strips
      caseCount+=plant
      if(b.address?.startsWith('Mikonkatu ')||b.id==='b741129')
        console.log(key,b.id,b.address,{strips,plant})
    }
    mesh.userData.dispose()
  }
}
kit.plaster.dispose()
console.log({read,changed,wedge,caseCount,triangles})
