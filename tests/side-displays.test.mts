import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,InstancedMesh,Mesh,Raycaster,Vector3,type Object3D} from 'three'
import {createTram} from '../web/vehicles/artic/index.js'
import {createTrain} from '../web/vehicles/commuter/index.js'
import {createValmet} from '../web/vehicles/valmet/index.js'
import {createX34} from '../web/vehicles/x34/index.js'
import {offPage} from '../qa/flush.mjs'

type Side=1|-1
type Car={roots:readonly Object3D[],open:(side:Side,doors:number)=>void}
const destination='Länsiterminaali 2 via Lentoasema–Helsinki-Vantaa'
const tram=(car:{sections:readonly {group:Object3D}[],update:(frame:{doors:number,doorSide:Side})=>unknown}):Car=>
  ({roots:car.sections.map(s=>s.group),open:(doorSide,doors)=>{car.update({doors,doorSide})}})
const train=(stock:'sm2'|'sm4'|'sm5'|'sm7'):Car=>{
  const car=createTrain({stock,destination})
  return {roots:[car.group],open:(side,doors)=>car.update({doors,side})}
}
const cars:Record<string,{boards:number,numbers?:number,make:()=>Car}>={
  Artic:{boards:4,numbers:4,make:()=>tram(createTram({variant:'Artic',destination}))},
  X54:{boards:4,numbers:4,make:()=>tram(createTram({variant:'X54',destination}))},
  Valmet:{boards:2,make:()=>tram(createValmet({destination}))},
  X34:{boards:4,numbers:4,make:()=>tram(createX34({destination}))},
  Sm2:{boards:2,make:()=>train('sm2')},
  Sm4:{boards:2,make:()=>train('sm4')},
  Sm5:{boards:8,make:()=>train('sm5')},
  Sm7:{boards:4,make:()=>train('sm7')},
}

/** Flat pictures on the outside of the vehicle: side displays high up, and car numbers below the windows. */
function pictures(meshes:readonly Mesh[],number:boolean){
  const found:Box3[]=[]
  for(const {geometry:{index,attributes:{position,uv}},matrixWorld} of meshes){
    if(!uv)continue
    for(let k=0;k+5<(index??position).count;k+=6){
      const ids=[0,1,2,3,4,5].map(j=>index?index.getX(k+j):k+j)
      const box=new Box3().setFromPoints(ids.map(i=>new Vector3().fromBufferAttribute(position,i).applyMatrix4(matrixWorld)))
      const size=box.getSize(new Vector3()),at=box.getCenter(new Vector3()),us=ids.map(i=>uv.getX(i))
      const wide=Math.max(...us)-Math.min(...us),shape=number?size.z>.2&&size.z<.5&&size.y>.1&&size.y<.25&&at.y>.7&&at.y<1.4&&wide>.3
        :size.z>.6&&size.z<1.9&&size.y>.1&&size.y<.34&&at.y>1.7&&at.y<3&&wide>.3
      if(size.x<.06&&Math.abs(at.x)>1.1&&shape)found.push(box)
    }
  }
  return found
}

for(const [name,{boards:least,numbers=0,make}] of Object.entries(cars))test(`nothing stands in front of the side displays and numbers of ${name}`,()=>{
  const names:{x:number,width?:number}[]=[]
  const car=offPage(make,(text,x,_,width)=>{if(text.toLocaleUpperCase('fi').includes(destination.toLocaleUpperCase('fi')))names.push({x,width})})
  assert.ok(names.length)
  for(const {x,width} of names)assert.ok(width&&x-width/2>=0&&x+width/2<=1024,'a long name is squeezed into its sign')
  for(const side of [1,-1] as const)for(const doors of [0,1]){
    car.open(side,doors)
    let seen=0,numbered=0
    for(const root of car.roots){
      root.updateMatrixWorld(true)
      // Behind the glass of an open door a picture is dim and cut by the frame.
      const all:Mesh[]=[]
      root.traverseVisible(o=>{if(o instanceof Mesh&&!(o instanceof InstancedMesh))all.push(o)})
      const meshes=all.filter(o=>![o.material].flat().some(m=>m.transparent))
      const shown=pictures(meshes,false),marks=pictures(meshes,true)
      seen+=shown.length
      numbered+=marks.length
      for(const board of [...shown,...marks]){
        const at=board.getCenter(new Vector3()),size=board.getSize(new Vector3()),out=Math.sign(at.x)
        for(let i=0;i<=24;i++)for(const up of [-.45,0,.45]){
          const from=new Vector3(at.x+out*3,at.y+up*size.y,at.z+(i/24-.5)*.98*size.z)
          const hit=new Raycaster(from,new Vector3(-out,0,0),0,6).intersectObjects(all,false)[0]
          assert.ok(hit&&Math.abs(hit.point.x-at.x)<.004,
            `picture at ${at.z.toFixed(2)}, doors ${doors} on side ${side}: ${hit?.point.x.toFixed(3)} is in front at ${from.z.toFixed(2)}`)
        }
      }
    }
    assert.ok(seen>=least,`${seen} displays`)
    assert.ok(numbered>=numbers,`${numbered} car numbers`)
  }
})
