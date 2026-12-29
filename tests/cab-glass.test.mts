import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh,Vector3,Vector4,type BufferGeometry,type Object3D} from 'three'
import {bePage} from './fixtures/gpu-card.mjs'
import {createTram} from '../web/vehicles/artic/index.js'
import {createX34} from '../web/vehicles/x34/index.js'
import {createValmet} from '../web/vehicles/valmet/index.js'
import {createTram as createSparakoff} from '../web/vehicles/sparakoff/index.js'
import {createMetroTrain} from '../web/vehicles/m300/index.js'
import {runningTrain} from '../web/vehicles/commuter/service.js'
import {createStock} from '../web/vehicles/long-distance/models.js'
import {vehiclesOf} from '../web/vehicles/long-distance/spec.js'

bePage()
interface Seen {body:Object3D;seat:Vector4;room:Vector4}
const cabsOf=(root:Object3D)=>{
  const out:Seen[]=[]
  root.traverse(body=>{
    const {cabSeat:seat,cabRoom:room}=body.userData
    if(seat instanceof Vector4&&room instanceof Vector4)out.push({body,seat,room})
  })
  return out
}
const manned=(root:Object3D)=>cabsOf(root).filter(({seat})=>seat.w===1)
/** At which ends of a vehicle somebody drives. */
const ends=(root:Object3D)=>{
  root.updateMatrixWorld(true)
  return manned(root).map(({body,seat})=>Math.sign(root.worldToLocal(body.localToWorld(new Vector3(0,seat.y,seat.z))).z))
}
const trains=(['sm2','sm4','sm5','sm7'] as const).map(stock=>[stock,(detail:'high'|'low')=>runningTrain({line:'R',destination:'Helsinki',number:7,detail},stock)] as const)
const vehicles=Object.entries({
  x54:(detail:'high'|'low')=>createTram({detail}),
  artic:(detail:'high'|'low')=>createTram({detail,variant:'Artic',line:'4'}),
  x34:(detail:'high'|'low')=>createX34({detail,number:410}),
  valmet:(detail:'high'|'low')=>createValmet({detail,number:80}),
  sparakoff:(detail:'high'|'low')=>createSparakoff({detail}),
  ...Object.fromEntries((['M100','M200','M300'] as const).map(stock=>[stock,(detail:'high'|'low')=>createMetroTrain({stock,detail:detail==='high'?'near':'far'})])),
  ...Object.fromEntries(trains),
})
/** Whether some glass or paint lies before the eyes of the driver, between the desk and the top of the windscreen. */
function screened({body,seat,room}:Seen){
  const way=Math.sign(seat.z),ys:number[]=[]
  for(const mesh of body.children)if(mesh instanceof Mesh){
    const {position}=(mesh as Mesh<BufferGeometry>).geometry.attributes
    for(let i=0;i<position.count;i++){
      const ahead=position.getZ(i)*way-Math.abs(seat.z)
      if(ahead>.5&&ahead<2.6)ys.push(position.getY(i)-seat.y)
    }
  }
  return ys.some(y=>Math.abs(y-room.x)<.3)&&ys.some(y=>Math.abs(y-room.y)<.3)
}
for(const [name,make] of vehicles)for(const detail of ['high','low'] as const)test(`one driver sits behind the windscreen of the ${detail} ${name}`,()=>{
  const {group}=make(detail)
  assert.deepEqual(ends(group),[-1],'at the leading end')
  for(const cab of cabsOf(group))assert.ok(screened(cab),'the windscreen is before the eyes')
})
test('the driver changes ends, and only the first of two coupled units has one',()=>{
  const tram=createTram({detail:'low'})
  tram.update({reverse:true})
  assert.deepEqual(ends(tram.group),[1])
  const train=runningTrain({line:'R',destination:'Helsinki',number:7,detail:'low'},'sm4')
  for(const [lamps,direction,reverse,want] of [['front',1,false,[-1]],['rear',1,false,[]],['none',1,false,[]],['rear',-1,true,[1]],['front',-1,true,[]]] as const){
    train.update({lamps,direction,reverse})
    assert.deepEqual(ends(train.group),want,`${lamps} ${direction}`)
  }
})
test('of a long-distance train only the vehicle in front has a driver',()=>{
  const stock=createStock()
  for(const cars of ['Sr3 Ed Ed Edfs ERd CEd Edo','Edo Ed Ed Sr2','Sm3 Sm3 Sm3 Sm3 Sm3 Sm3','Sm6 Sm6 Sm6 Sm6 Sm6 Sm6 Sm6','Sr1 Ed Edo']){
    const list=vehiclesOf(cars),coaches=list.map((v,i)=>stock.vehicle(v,true,i===0?1:i===list.length-1?-1:0,i))
    assert.deepEqual(coaches.map(({group})=>manned(group).length),list.map((_,i)=>Number(!i)),cars)
    for(const {group} of coaches)for(const cab of cabsOf(group))assert.ok(screened(cab),cars)
  }
  stock.dispose()
})
