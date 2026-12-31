import assert from 'node:assert/strict'
import test from 'node:test'
import {DoubleSide,Material,Mesh,Raycaster,Vector3,Vector4,type BufferGeometry,type Object3D} from 'three'
import {bePage} from './fixtures/gpu-card.mjs'
import {createTram} from '../web/vehicles/artic/index.js'
import {maximum,recommended,startGraphics} from '../web/render/levels.js'
import {lookOf} from '../web/life/people/body/look.js'
import {poseSize,strike} from '../web/life/people/body/pose.js'
import {Cab} from '../web/vehicles/desk/parts.js'
import {cabDriver} from '../web/scene/fleet.js'
import {cabAround} from '../web/vehicles/saloon/cab-glass.js'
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
      if(ahead>0&&ahead<2.6)ys.push(position.getY(i)-seat.y)
    }
  }
  return ys.some(y=>Math.abs(y-room.x)<.3)&&ys.some(y=>Math.abs(y-room.y)<.3)
}
for(const [name,make] of vehicles)for(const detail of ['high','low'] as const)test(`one driver sits behind the windscreen of the ${detail} ${name}`,()=>{
  const {group}=make(detail)
  assert.deepEqual(ends(group),[-1],'at the leading end')
  for(const cab of cabsOf(group))assert.ok(screened(cab),'the windscreen is before the eyes')
})
/** What a level look at the driver meets at a height, from the street to the wall behind the seat. */
function look({body,seat}:Seen,y:number){
  const way=Math.sign(seat.z),meshes=body.children.filter((o):o is Mesh<BufferGeometry>=>o instanceof Mesh&&o.visible)
  for(const {material} of meshes)if(material instanceof Material)material.side=DoubleSide
  const from=body.localToWorld(new Vector3(seat.x+.03,y,seat.z+way*6)),to=body.localToWorld(new Vector3(seat.x+.03,y,seat.z-way*.7))
  return new Raycaster(from,to.sub(from).normalize(),0,6.7).intersectObjects(meshes,false).map(({object,face,faceIndex})=>{
    const id=(object as Mesh<BufferGeometry>).geometry.attributes.finishId
    return {object,order:faceIndex??-1,glass:object.name==='glass'||!!face&&id?.getX(face.a)===1}
  })
}
/** The face of the driver shows in the middle of the windscreen, and nothing is painted over it. */
function facing(root:Object3D,name:string){
  root.updateMatrixWorld(true)
  for(const cab of manned(root)){
    const heights=Array.from({length:120},(_,i)=>1+i*.025).filter(y=>look(cab,y)[0]?.glass),low=Math.min(...heights),high=Math.max(...heights)
    const share=(cab.seat.y-low)/(high-low)
    assert.ok(share>.3&&share<.7,`${name}: the eyes are ${Math.round(share*100)} % up the windscreen`)
    const [pane,...behind]=look(cab,cab.seat.y)
    assert.ok(pane.glass,`${name}: the eyes are behind glass`)
    for(const {object,order} of behind)if(object===pane.object&&object.name==='glass')assert.ok(order<pane.order,`${name}: the windscreen is drawn after the partition`)
  }
}
for(const [name,make] of vehicles)test(`the street sees the face of the driver of the ${name}`,()=>facing(make('high').group,name))
// The shader takes any seat with a fourth number over nought for a cab, and paints its dark glass over the street outside.
for(const [name,make] of vehicles)test(`the saloon windows of the ${name} are no cab`,()=>{
  const {group}=make('high'),cabs=new Set(cabsOf(group).map(({body})=>body)),others:number[]=[]
  group.traverse(o=>{if(o instanceof Mesh&&o.parent&&!cabs.has(o.parent))others.push(cabAround('cabSeat',o).w)})
  assert.ok(others.length,'some shapes are not in a cab')
  assert.deepEqual([...new Set(others)],[0])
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
    facing(coaches[0].group,cars)
  }
  stock.dispose()
})

test('on Ultra whoever stands in the saloon sees the back of the driver, who does not lean through the wall of the cab',()=>{
  const tram=createTram({detail:'high'})
  try{
    tram.update({})
    tram.group.updateMatrixWorld(true)
    for(const {body,seat} of cabsOf(tram.group)){
      const eye=body.localToWorld(new Vector3(0,1.7,seat.z+6))
      startGraphics(recommended)
      assert.equal(cabDriver(body,eye,12),undefined)
      startGraphics(maximum)
      const driver=cabDriver(body,eye,12)
      assert.equal(!!driver,seat.w===1)
      if(driver)assert.ok(body.worldToLocal(new Vector3(driver.x,driver.y,driver.z)).z<seat.z)
    }
  }finally{
    startGraphics(recommended)
    tram.dispose()
  }
})

test('the street sees one seated driver close to the active tram cab, never in the driving view',()=>{
  startGraphics(maximum)
  const tram=createTram({detail:'high'})
  try{
    tram.group.rotation.y=1.3
    for(const reverse of [false,true]){
      tram.update({reverse})
      tram.group.updateMatrixWorld(true)
      for(const {body,seat} of cabsOf(tram.group)){
        const point=(d:number)=>body.localToWorld(new Vector3(seat.x,seat.y,seat.z-d))
        const driver=cabDriver(body,point(2.5),12)
        assert.equal(!!driver,seat.w===1)
        if(!driver)continue
        assert.ok(driver.driving&&driver.hands?.left&&!driver.hands.right)
        assert.ok(body.worldToLocal(new Vector3(driver.x,driver.y,driver.z)).distanceTo(new Vector3(seat.x,seat.y-1.18,seat.z-.14))<1e-5)
        for(const eye of [point(0),undefined]){
          assert.equal(cabDriver(body,eye,12),undefined)
        }
      }
    }
  }finally{startGraphics(recommended);tram.dispose()}
})

test('the left hand closes around the actual lever from brake to full power at either end',()=>{
  startGraphics(maximum)
  try{
    for(const make of [createTram,createX34,createValmet]){
      const tram=make===createTram?createTram({detail:'high'}):make({detail:'high',number:make===createX34?410:80})
      try{
        const cab=tram.sections[0].group.children.find(o=>o instanceof Cab)
        assert.ok(cab)
        const lever=cab.parts.find(p=>p.action==='lever')
        assert.ok(lever?.grip&&lever.pivot&&lever.swing)
        const axis=new Vector3(...lever.axis??[1,0,0]),pivot=new Vector3(...lever.pivot)
        const look=lookOf(12,'summer',{driving:true,proportions:true,tall:1})
        const out=new Float32Array(poseSize)
        tram.group.rotation.y=1.3
        for(const reverse of [false,true])for(const effort of [-1,0,1]){
          tram.update({reverse,brake:Math.max(-effort,0),traction:Math.max(effort,0)})
          tram.group.updateMatrixWorld(true)
          const [{body,seat}]=manned(tram.group)
          const eye=body.localToWorld(new Vector3(seat.x,seat.y,seat.z-2.5))
          const driver=cabDriver(body,eye,12)!
          const grip=new Vector3(...lever.grip).sub(pivot).applyAxisAngle(axis,lever.swing*lever.value).add(pivot)
          grip.sub(new Vector3(...cab.seat)).add(new Vector3(seat.x,seat.y,seat.z))
          const pose=strike(driver,look,2,0,out,0)
          const hand=body.worldToLocal(new Vector3(...pose.palms[0]).applyMatrix4(pose.base))
          assert.ok(hand.distanceTo(grip)<.005,`${make.name} missed the handle by ${hand.distanceTo(grip)} m at ${effort}`)
        }
      }finally{tram.dispose()}
    }
  }finally{startGraphics(recommended)}
})

test('on approach from the street the same seated driver stays at the controls of a detailed tram on Ultra',()=>{
  startGraphics(maximum)
  const tram=createTram({detail:'high'})
  try{
    tram.group.rotation.y=1.3
    for(const reverse of [false,true]){
      tram.update({reverse})
      tram.group.updateMatrixWorld(true)
      for(const {body,seat} of cabsOf(tram.group)){
        for(const angle of [0,.5,-1.2]){
          for(const d of [80,24,15,8,5.1,4.9,3,8]){
            const eye=body.localToWorld(new Vector3(seat.x+d*Math.sin(angle),seat.y-.26,seat.z-d*Math.cos(angle)))
            const driver=cabDriver(body,eye,12)
            if(seat.w!==1){assert.equal(driver,undefined);continue}
            assert.ok(driver?.driving&&driver.hands,`missing driver at ${d} m`)
            assert.equal(driver.id,12)
            assert.equal(driver.fade??1,1)
          }
        }
      }
    }
  }finally{
    startGraphics(recommended)
    tram.dispose()
  }
})

test('the approach shows the same navy front as the close driver jacket',()=>{
  for(const number of [109,441,638,702])for(const season of ['summer','winter']){
    const look=lookOf(number*101+314,season,{driving:true,tall:1,proportions:true})
    assert.equal(look.top,'jacket')
    assert.equal(look.second,look.topInk)
  }
})
