import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {metroSight} from '../web/scene/metro-world.js'
import type {ClearGround} from '../web/scene/clearance.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroFleet} from '../web/scene/metro-fleet.js'
import {saloonFor} from '../web/vehicles/m300/saloon.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group,Mesh,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {createMetroTrain} from '../web/vehicles/m300/index.js'
import {signUV} from '../web/vehicles/m300/finishes.js'
import {m300DoorFrame} from '../web/vehicles/m300/geometry.js'

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>drawing)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing})},configurable:true})
const straight={pose:(s:number)=>({x:s,y:0,z:0,tx:1,tz:0})}
const curve={pose:(s:number)=>({x:180*Math.sin(s/180),z:180*(1-Math.cos(s/180)),y:.023*s,
  tx:Math.cos(s/180),tz:Math.sin(s/180)})}
const ray=(x:number,y:number,z:number,dx:number,dz:number,far:number)=>
  new Raycaster(new Vector3(x,y,z),new Vector3(dx,0,dz),0,far)

for(const stock of ['M100','M200'] as const)for(const detail of ['near','far'] as const){
  test(stock+' '+detail+' fits a pair of pairs, opens only platform doors and follows each car on curves',t=>{
    const train=createMetroTrain({stock,detail})
    t.after(()=>train.dispose())
    train.update(straight,0)
    const bounds=new Box3().setFromObject(train.group,true)
    const half=stock==='M100'?44.2:44.3
    assert.ok(bounds.max.distanceTo(new Vector3(half,bounds.max.y,1.60))<.0001)
    assert.ok(bounds.min.distanceTo(new Vector3(-half,0,-1.60))<.0001)
    assert.ok(bounds.max.y>3.5&&bounds.max.y<3.71)
    const leading=stock==='M100'?39.45:39.20
    const pitch=stock==='M100'?7:6.85
    for(const side of ['left','right'] as const){
      train.update(straight,0,1,side)
      train.group.updateMatrixWorld()
      for(let i=0;i<12;i++){
        const d=train.door(i,side)
        if(i>=9)assert.ok(Math.abs(d.x-leading+(11-i)*pitch)<.001)
        for(const sign of [-1,1])for(const offset of [-.68,-.63,.02,.63,.68]){
          const open=sign===(side==='right'?1:-1)&&Math.abs(offset)<.65
          const hits=ray(d.x+offset,1.48,sign*2,0,-sign,.65).intersectObject(train.group)
          assert.equal(hits.length===0,open,side+' door '+i+' offset '+offset)
        }
      }
    }
    const blocked=(x:number)=>ray(x,2,0,1,0,6).intersectObject(train.group).length>0
    assert.equal(blocked(-3),true)
    assert.equal(blocked(19),stock==='M100')
    train.update(curve,370,.96,'right')
    for(let i=0;i<12;i++){
      const frame=m300DoorFrame(curve,370,i,'right',.96,train.geometry)!
      const d=train.door(i,'right')
      assert.ok(frame.sill.distanceTo(new Vector3(d.x,d.y,d.z))<.00001)
    }
  })
}

test('the M100 has a wall beside each door, and its bicycle shows no white dots inside',t=>{
  const train=createMetroTrain({stock:'M100'})
  t.after(()=>train.dispose())
  train.update(straight,0)
  train.group.updateMatrixWorld()
  const door=train.door(11,'right').x
  // From the cab side of the front door, look out at the height of the windows.
  const through=(offset:number)=>ray(door+offset,2.6,1.2,0,1,.36).intersectObject(train.group)
  for(const wall of [-1.2,-.8,.8,1.2])assert.ok(through(wall).some(hit=>hit.distance<.32),'wall at '+wall)
  const colour=new Vector3(),dark:boolean[]=[]
  for(let u=1.42;u<2.1;u+=.01)for(let y=1.98;y<2.3;y+=.01){
    const [hit]=ray(door+u,y,1.57,0,1,.04).intersectObject(train.group),mesh=hit?.object
    if(!hit?.face||!(mesh instanceof Mesh)||!mesh.geometry.attributes.color)continue
    dark.push(colour.fromBufferAttribute(mesh.geometry.attributes.color,hit.face.a).length()<.2)
  }
  assert.ok(dark.length>15)
  assert.ok(dark.every(Boolean),'a white dot shows through the window')
})

test('a passenger can walk only to the end of their own connected saloon',()=>{
  for(const stock of ['M100','M200','M300'] as const)for(const sign of [-1,1]){
    const seat={x:0,z:sign*39,bearing:0,pitch:0},layout=saloonFor(stock)
    for(let i=0;i<1000;i++)layout.corridor.move(seat,0,-sign*.10)
    if(stock==='M100')assert.ok(sign*seat.z>23)
    if(stock==='M200')assert.ok(sign*seat.z>2&&sign*seat.z<3)
    if(stock==='M300')assert.ok(sign*seat.z<-40)
    assert.ok(layout.valid(seat))
    assert.equal(layout.connectedToCab({...seat,z:-11}),stock!=='M100')
    assert.equal(layout.connectedToCab({...seat,z:11}),stock==='M300')
    assert.equal(layout.valid({...seat,z:0}),stock==='M300')
    assert.equal(layout.valid({...seat,z:22.1}),stock!=='M100')
  }
})

test('the route and speed stay in view at the physical seat in portrait and landscape',{skip:!geometryDir},t=>{
  const {service}=geometry([]),route=service.routes[0],j=new MetroJourney(service,[])
  const fleet=metroFleet(j,new Group(),'light',2)
  t.after(()=>fleet.dispose())
  for(const stock of ['M100','M200','M300'] as const){
    const run=route.runs.find(r=>r.stock===stock&&r.calls[1].depart>26190)!
    j.start({mode:'drive',index:1,direction:0,line:run.trip.line,time:run.calls[1].arrive})
    const {own}=fleet.updateCars()
    assert.equal(own?.model.geometry.stock,stock)
    assert.ok(own)
    fleet.desk(own,'cab',.01,0)
    const panel=own.model.group.getObjectByName('Driver display')
    assert.ok(panel instanceof Mesh)
    panel.updateWorldMatrix(true,false)
    const vertices=panel.geometry.getAttribute('position')
    const camera=new PerspectiveCamera(),eyes=metroSight(j,camera,{} as ClearGround,{fov:54})
    eyes.reset()
    for(const aspect of [393/852,3/4,16/9]){
      Object.assign(globalThis,{innerWidth:900*aspect,innerHeight:900})
      eyes.frame(own,1/60,false)
      camera.updateMatrixWorld()
      const seat=own.model.cab()
      // The driver sits up and leans to see the desk, but stays in the seat.
      const lean=camera.position.clone().sub(seat)
      assert.ok(Math.hypot(lean.x,lean.z)<.2&&lean.y>-.06&&lean.y<.32,`${stock} at aspect ${aspect}: ${lean.toArray().map(v=>v.toFixed(2))}`)
      for(let i=0;i<12;i++){
        const point=new Vector3().fromBufferAttribute(vertices,i).applyMatrix4(panel.matrixWorld).project(camera)
        assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y))<1,stock+' at aspect '+aspect)
      }
    }
  }
})

for(const stock of ['M100','M200','M300'] as const)for(const detail of ['near','far'] as const){
  test(stock+' '+detail+' fleet numbers clear the body on both sides and cab faces',t=>{
    const train=createMetroTrain({stock,detail})
    t.after(()=>train.dispose())
    train.update(straight,0)
    train.group.updateMatrixWorld()
    const cells=[0,1,2,3].map(signUV)
    let sides=0,ends=0
    train.group.traverse(mesh=>{
      if(!(mesh instanceof Mesh)||!mesh.parent)return
      const {uv,position}=mesh.geometry.attributes
      if(!uv)return
      const body=mesh.parent.children.filter(child=>child!==mesh&&child instanceof Mesh)
      for(let i=0;i+3<uv.count;i++){
        if(!cells.some(([u,v,right,top])=>uv.getX(i)===Math.fround(u)&&uv.getY(i)===v&&
          uv.getX(i+2)===Math.fround(right)&&uv.getY(i+1)===top))continue
        const vertex=(j:number)=>new Vector3().fromBufferAttribute(position,i+j)
        const a=vertex(0),b=vertex(1),c=vertex(2)
        const side=a.x===c.x
        if(side)sides++
        else ends++
        const outward=side?new Vector3(Math.sign(a.x),0,0):new Vector3(0,0,Math.sign(a.z))
        outward.transformDirection(mesh.matrixWorld)
        for(const v of [.02,.5,.98]){
          const point=a.clone().lerp(c,.5).addScaledVector(b.clone().sub(a),v).applyMatrix4(mesh.matrixWorld)
          const probe=new Raycaster(point.addScaledVector(outward,.1),outward.clone().negate(),0,.1001)
          assert.equal(probe.intersectObjects(body,false).length,0,
            (side?'side':'cab')+' number at height fraction '+v)
        }
      }
    })
    assert.equal(sides,8)
    assert.equal(ends,stock==='M300'?2:4)
  })
}

for(const stock of ['M100','M200'] as const){
  test(stock+' cab floor stays behind the lower nose on both ends',t=>{
    const train=createMetroTrain({stock})
    t.after(()=>train.dispose())
    train.update(straight,0)
    train.group.updateMatrixWorld()
    const nose=stock==='M100'?43.85:44
    for(const end of [-1,1])for(const lateral of [-.7,.7]){
      const hits=ray(end*45,1.095,lateral,-end,0,1.4).intersectObject(train.group)
      assert.equal(hits.filter(hit=>Math.abs(end*hit.point.x-nose)<.001).length,1)
    }
  })
}

test('street cameras skip deep trains, retaining platform and daylight views',{skip:!geometryDir},t=>{
  const {service}=geometry([]),j=new MetroJourney(service,[])
  const fleet=metroFleet(j,new Group(),'light',2)
  t.after(()=>fleet.dispose())
  j.clock=43200
  const route=service.routes[0],end=route.direction.bore![1]
  function visible(underground:boolean,height:number){
    const row=j.frames(0).find(f=>underground?f.s>310&&f.s<end-310:f.s>end)!
    const {x,y,z}=route.pose(row.s)
    fleet.updateCars(new Vector3(x,y+height,z))
    return [...fleet.cars.values()].some(car=>car.frame.run===row.run)
  }
  assert.ok(visible(true,2))
  assert.equal(visible(true,25),false)
  assert.ok(visible(false,25))
  assert.ok(visible(true,2))
})
