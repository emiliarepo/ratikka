import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,InstancedMesh,Mesh,MeshBasicMaterial,Raycaster,Vector3,Matrix4} from 'three'
import {streetScene} from '../web/scene/street.js'
import {carLights,coachwork,coachworks} from '../web/vehicles/cars/coachwork.js'
import {lightCar} from '../web/vehicles/cars/hull.js'
import {parkedCars} from '../web/town/streets/parked.js'
import {hydrate,type Tile} from '../web/town/ground/spatial.js'

test('every body stands on its wheels and stays inside its length and width',()=>{
  for(const car of coachworks){
    const g=coachwork(car)
    g.computeBoundingBox()
    const {min,max}=g.boundingBox!
    assert(Math.abs(min.y)<.05&&max.y<car.roof+.08&&max.y>car.roof-.05)
    assert(-min.z<car.l+.08&&max.z<car.l+.08)
    assert(max.x<car.w+.22&&-min.x<car.w+.22)
    assert(g.index!.count/3<3000,'a car stays cheap')
    // The body is closed from outside: its paint looks away from the middle of the car.
    const {position:p,normal:n,color:c}=g.attributes
    let out=0,all=0
    for(let i=0;i<p.count;i++)if(c.getX(i)>.99&&Math.abs(p.getX(i))>car.w-.02&&p.getY(i)<car.belt-.1){all++;if(p.getX(i)*n.getX(i)>0)out++}
    assert(all>50&&out/all>.9,`${out} of ${all}`)
  }
})

test('a parked car points along the yaw of the city data and lies on the slope',()=>{
  // The ground rises by a tenth to the east.
  const dim=194,h=new Float32Array(193*193).map((_,i)=>i%193*10)
  const tile={key:'0_0',x:0,z:0,h,dim,factor:1,ground:new Uint8Array(dim*dim),blocked:new Uint8Array(8000),
    props:[['parked_car',50,5,50,0,1,'bay:1:0'],['bin',20,2,20,0,1,'b']]} as unknown as Tile
  const group=parkedCars(tile)
  assert(group)
  const drawn=()=>group.children.filter(c=>c.visible)
  // Far away it is a light shape, and close by a round body in the same place.
  assert.deepEqual(drawn().map(c=>c.name),['parked cars far'])
  group.approach(50+58,50)
  assert.deepEqual(drawn().map(c=>c.name),['parked cars'])
  group.approach(50+64,50)
  assert.deepEqual(drawn().map(c=>c.name),['parked cars'],'it does not change to and fro')
  group.approach(50+70,50)
  assert.deepEqual(drawn().map(c=>c.name),['parked cars far'])
  const [mesh]=drawn()
  assert(mesh instanceof InstancedMesh&&mesh.count===1&&mesh.geometry.attributes.position.count<600)
  const m=new Matrix4()
  mesh.getMatrixAt(0,m)
  const nose=new Vector3(0,0,-1).transformDirection(m)
  assert(nose.x>.99&&Math.abs(nose.z)<1e-6)
  assert(Math.abs(nose.y/nose.x-.1)<.01,`the slope is ${nose.y/nose.x}`)
  assert.equal(parkedCars({...tile,props:[]}),null)
})

test('a street with parked cars gives all of its shapes back when it is left',()=>{
  const zeros=(bytes:number)=>Buffer.alloc(bytes).toString('base64')
  const tile=hydrate({version:1,i:0,k:0,factor:1,h:zeros(193**2*2),ground:zeros(194**2),blocked:zeros(4657),plants:[],buildings:[],rails:[],
    props:[['parked_car',50,0,50,0,1,'bay:1:0'],['bin',20,0,20,0,1,'b'],['light',30,0,30,0,1,'l']]})
  const street=streetScene(tile,0),kept=new Set<unknown>(),left=new Set<unknown>()
  const shade=street?.getObjectByName('contact shade')
  assert.ok(shade instanceof Mesh)
  assert.equal(shade.geometry.attributes.position.count,4*(1+4+1),'one body, four tyres and the lamp share one draw')
  street?.traverse(o=>{
    if(!(o instanceof Mesh))return
    // Cars share their shape and own only their places.
    const part:{name?:string;addEventListener(type:'dispose',heard:()=>void):void}=o instanceof InstancedMesh?o:o.geometry
    kept.add(part)
    part.addEventListener('dispose',()=>{left.add(part)})
  })
  assert(kept.size>=4)
  assert(typeof street?.userData.dispose==='function')
  street.userData.dispose()
  assert.equal(left.size,kept.size)
})

test('the taxi keeps its roof sign when its wheels and windows simplify',()=>{
  const taxi=coachworks.find(car=>car.taxi)
  assert.ok(taxi)
  for(const g of [coachwork(taxi),coachwork(taxi,true),lightCar(taxi,true),lightCar(taxi,false)]){
    g.computeBoundingBox()
    assert.ok(Math.abs(g.boundingBox!.max.y-taxi.roof-.077)<.001)
    g.dispose()
  }
})

test('paint wraps behind the centre of both bumpers at the corners',()=>{
  for(const car of coachworks){
    const g=coachwork(car),{position:p,color:c}=g.attributes
    for(const side of [-1,1]){
      let centre=0,corner=0
      for(let i=0;i<p.count;i++){
        if(c.getX(i)<.999||p.getY(i)>car.belt)continue
        const reach=side*p.getZ(i),x=Math.abs(p.getX(i))
        if(x<.01)centre=Math.max(centre,reach)
        if(x>car.w*.7)corner=Math.max(corner,reach)
      }
      assert.ok(centre>=car.l-.005&&centre-corner>.035)
    }
    g.dispose()
  }
})

test('the door seam and sill are outside the pressed side panels',()=>{
  const material=new MeshBasicMaterial({side:DoubleSide})
  for(const car of coachworks){
    const geometry=coachwork(car),mesh=new Mesh(geometry,material)
    for(const side of [-1,1]){
      const darkAt=(z:number,y:number)=>{
        const ray=new Raycaster(new Vector3(side*2,y,z),new Vector3(-side,0,0))
        const hit=ray.intersectObject(mesh)[0]
        assert.ok(hit?.face)
        return geometry.attributes.color.getX(hit.face.a)<.1
      }
      const seam=car.roof>1.3?(car.foot+car.tail)/2+.02:.45
      assert.ok(darkAt(seam,car.belt-.29),String(car.roof))
      assert.ok(!darkAt(seam-.08,car.belt-.29))
      assert.ok(darkAt(0,car.clear+.015))
    }
    geometry.dispose()
  }
  material.dispose()
})

test('the glowing strip stays inside the tail lens even at night',()=>{
  for(const car of coachworks){
    const [y,x,z,turn,width,height]=carLights(car).back
    for(const side of [-1,1]){
      const along=side*.15*width*1.15,u=(x+along*Math.cos(turn))/car.w
      const centre=car.deck*.84+.14*(u-.48)
      assert.ok(u>.29&&u<.82)
      assert.ok(Math.abs(y-centre)+.085*height*1.15<.083*(1-.6*u))
      assert.ok(z-along*Math.sin(turn)<car.l+.03)
    }
  }
})
