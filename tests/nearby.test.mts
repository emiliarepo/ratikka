import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {nearbyStations} from '../web/scene/nearby.js'
import {freezeStaticSubtree,updateVisibleOnly} from '../web/render/gpu/still.js'
import {joinCasters} from '../web/render/shadows.js'
import {createLiftCar} from '../web/stations/parts/access/lift-car.js'
import {StreetPortals,type StreetPortal} from '../web/stations/parts/access/street-portal.js'
import {createEscalator} from '../web/stations/parts/escalator/index.js'
import {joinShut} from '../web/vehicles/artic/shut.js'

function station(){
  const root=new T.Group(),box=new T.BoxGeometry(2,2,2)
  const hall=new T.Mesh(box),platform=new T.Mesh(box),lift=new T.Group()
  hall.position.y=11
  platform.position.y=-10
  lift.add(platform)
  root.add(hall,lift)
  return {root,hall,platform,lift,doors:[[0,10,0]] as const}
}

test('distant stations are left out of a draw and restored afterwards',()=>{
  const s=station(),draw=nearbyStations([s])
  const seen=(x:number,y=11.7,onTrack=false)=>{
    let flags:boolean[]=[]
    draw({x,y,z:0},()=>{flags=[s.root.visible,s.hall.visible,s.platform.visible]},onTrack)
    assert.deepEqual([s.root.visible,s.hall.visible,s.platform.visible],[true,true,true])
    return flags
  }
  assert.deepEqual(seen(3),[true,true,true],'down the stairs from the door')
  assert.deepEqual(seen(60),[true,true,false],'too flat an angle to look down there')
  assert.deepEqual(seen(60,60),[true,true,true],'the same place from the air')
  assert.deepEqual(seen(300),[true,true,false],'rooms below the pavement')
  assert.deepEqual(seen(950),[false,true,true])
  assert.deepEqual(seen(300,-8),[true,true,true],'the next platform from a tunnel')
  assert.deepEqual(seen(300,11.7,true),[true,true,true],'the next platform from an open cutting')
  s.root.visible=false
  draw({x:950,y:11.7,z:0},()=>{})
  assert.equal(s.root.visible,false,'an owner keeps its own hidden state')
  s.root.visible=true
  assert.throws(()=>draw({x:950,y:11.7,z:0},()=>{throw Error('draw')}),/draw/)
  assert.equal(s.root.visible,true)
})

test('mirrors in the street show no platform at the foot of the stairs',()=>{
  const s=station(),draw=nearbyStations([s])
  const seen=(y:number,onTrack=false)=>{
    let flags:boolean[]=[]
    draw({x:3,y,z:0},()=>{flags=[s.hall.visible,s.platform.visible]},onTrack,false,false,true)
    return flags
  }
  assert.deepEqual(seen(11.7),[true,false])
  assert.deepEqual(seen(-8),[true,true],'from the platform itself')
  assert.deepEqual(seen(11.7,true),[true,true],'from a train')
  assert.equal(s.platform.visible,true)
})

test('on a phone, buried rooms wait until the player is close to a door',()=>{
  const s=station(),draw=nearbyStations([s],true)
  const platform=(x:number,y:number,onTrack=false,aboard=false)=>{
    let shown=false
    draw({x,y,z:0},()=>{shown=s.platform.visible},onTrack,aboard)
    return shown
  }
  assert.equal(platform(25,11.7),true,'walking towards the stairs')
  assert.equal(platform(50,11.7),false,'only passing in the street')
  assert.equal(platform(100,11.7),false)
  assert.equal(platform(50,12,false,true),false,'passing on a tram')
  assert.equal(platform(20,12,false,true),true,'beside the stairs')
  assert.equal(platform(100,5,false,true),false,'a tram on lower ground')
  assert.equal(platform(300,-8),true,'the next platform from a tunnel')
  assert.equal(platform(300,12,true),true,'the next platform from a train')
  draw({x:450,y:12,z:0},()=>assert.equal(s.root.visible,false))
})

test('people on their way up from the platform are drawn from the street',()=>{
  const s=station(),people=new T.InstancedMesh(s.platform.geometry,new T.MeshBasicMaterial(),1)
  people.instanceMatrix.setUsage(T.DynamicDrawUsage)
  people.setMatrixAt(0,new T.Matrix4().makeTranslation(0,-10,0))
  s.root.add(people)
  let flags:boolean[]=[]
  nearbyStations([s])({x:60,y:11.7,z:0},()=>{flags=[s.platform.visible,people.visible]})
  assert.deepEqual(flags,[false,true])
})

test('a tram on a phone that passes one door does not bring the platforms far below',()=>{
  const s=station(),far=new T.Mesh(s.platform.geometry),deep=new T.Mesh(s.platform.geometry)
  far.position.set(140,-10,0)
  // Below the door on the hill beside it, although higher than the door in the square.
  deep.position.set(90,14,0)
  s.root.add(far,deep)
  const open=new T.Group(),sign=new T.Mesh(s.hall.geometry,new T.MeshBasicMaterial({map:new T.Texture()})),deck=new T.Mesh(s.hall.geometry)
  open.add(sign,deck)
  const draw=nearbyStations([{root:s.root,doors:[[0,10,0],[92,20,0]]}],true,[open])
  const seen=(x:number,y=12,aboard=true)=>{
    let flags:boolean[]=[]
    draw({x,y,z:0},()=>{flags=[s.platform,far,deep,sign,deck].map(o=>o.visible)},false,aboard)
    return flags
  }
  assert.deepEqual(seen(-10),[true,false,false,true,true])
  assert.deepEqual(seen(-10,12,false),[true,false,false,true,true],'on foot one may look down these stairs')
  assert.deepEqual(seen(-10,7,false),[true,true,true,true,true],'on the stairs all of it is there')
  assert.deepEqual(seen(-1600).slice(3),[false,true],'a sign too small to see')
})

test('hidden branches catch up with moved parents when shown',()=>{
  const scene=new T.Scene(),s=station()
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  scene.add(s.root)
  scene.updateMatrixWorld()
  assert.equal(s.platform.matrixWorld.elements[13],-10)
  s.lift.visible=false
  s.root.position.y=3
  s.platform.position.y=-9
  scene.updateMatrixWorld()
  assert.equal(s.hall.matrixWorld.elements[13],14)
  assert.equal(s.platform.matrixWorld.elements[13],-10)
  scene.updateMatrixWorld()
  s.lift.visible=true
  scene.updateMatrixWorld()
  assert.equal(s.platform.matrixWorld.elements[13],-6)
  assert.equal(s.lift.matrixWorldNeedsUpdate,false)
})

/** A hall with a lift and an escalator below a street door at the origin. */
function movingHall(){
  const group=new T.Group(),lift=createLiftCar({cx:4,cz:0,depth:1,width:.95,door:.55,levels:[10,0],upperSide:1,travel:6,name:'Lift',cab:'Cab',destinations:['street','platform']})
  const belt=createEscalator({run:18,rise:10,width:3,quality:'light'})
  group.add(lift.group,belt.group)
  let updates=0
  const door={entrance:'A',label:'A',station:'X',surfaceKey:'x',group,contact:lift.contact,
    threshold:{point:[0,10,0],outward:0,halfWidth:1},contains:()=>false,terrainCut:()=>'',dispose(){},
    update(clock:number){updates++;belt.update(clock);lift.update()}} satisfies StreetPortal
  const portals=new StreetPortals([door],new Set(['X']),new Set(['x']))
  const treads=belt.group.getObjectByName('Escalator treads') as T.InstancedMesh
  function stands(){
    group.updateMatrixWorld(true)
    const rows:unknown[]=[Array.from(treads.instanceMatrix.array)]
    lift.group.traverse(o=>rows.push([o.name,o.visible,...o.matrixWorld.elements]))
    return rows
  }
  return {group,lift,belt,treads,portals,stands,updates:()=>updates}
}

test('a hall out of the picture rests, and stands where the clock says in the first picture after',()=>{
  const seen=movingHall(),still=movingHall(),draw=nearbyStations([{root:seen.group,doors:[[0,10,0]]}],true)
  // One hall is drawn from the eye of a tram. The other is moved in every frame, as before.
  let clock=1000,shown=0
  function frame(x:number,dt=1/15){
    clock+=dt
    for(const {lift} of [seen,still])lift.contact.advanceSupport!([4,lift.state().y,0],dt)
    const eye={x,y:11.7,z:0}
    draw(eye,()=>{
      seen.portals.animateNearby(eye,clock)
      still.portals.animateNearby({...eye,x:0},clock)
      if(!seen.group.visible)return
      shown++
      if(seen.treads.visible)assert.deepEqual(seen.stands(),still.stands(),'at '+x)
    },false,true)
  }
  const call=()=>{for(const {lift} of [seen,still])assert.ok(lift.contact.interaction!([4,lift.state().y,0],true)?.handled)}
  for(let x=20;x>0;x--)frame(x)
  call()
  // Leave while the car is between two floors, and come back when it has arrived.
  for(let i=0;i<30;i++)frame(10)
  assert.equal(seen.lift.state().phase,'travelling')
  const before=seen.updates()
  for(let i=0;i<200;i++)frame(600)
  assert.equal(seen.updates(),before,'nothing moves out of the picture')
  assert.equal(seen.lift.state().phase,'ready')
  frame(5)
  assert.equal(seen.updates(),before+1)
  // A door that is on its way when the eye jumps away and straight back.
  call()
  for(let i=0;i<5;i++)frame(5)
  frame(900,.4)
  frame(5)
  assert.ok(shown>50)
})

test('only the parts in the picture move',()=>{
  const {treads,belt,portals}=movingHall()
  const at=()=>Array.from(treads.instanceMatrix.array),first=at()
  treads.visible=false
  portals.animateNearby({x:0,z:0},.7)
  assert.deepEqual(at(),first)
  treads.visible=true
  portals.animateNearby({x:0,z:0},.7)
  const moved=at()
  assert.notDeepEqual(moved,first)
  belt.update(.2)
  belt.update(.7)
  assert.deepEqual(at(),moved)
})

test('a lift that stands still is moved with its hall, and answers a call at once',()=>{
  const {lift}=movingHall()
  lift.group.position.set(100,0,50)
  lift.update()
  const cab=lift.group.getObjectByName('Cab')!
  assert.equal(cab.matrixWorld.elements[12],100)
  assert.equal(cab.position.y,10)
  assert.ok(lift.contact.interaction!([4,10,0],true)?.handled)
  let y=10
  for(let i=0;i<200;i++){
    lift.contact.advanceSupport!([4,y,0],.05)
    y=lift.state().y
    lift.update()
    assert.equal(cab.position.y,y)
  }
  assert.equal(y,0)
})

test('rain asks for the rooms around the eye by their doors',()=>{
  const s=station(),draw=nearbyStations([s])
  assert.deepEqual(draw.near({x:90,z:90},130),[s.root])
  assert.deepEqual(draw.near({x:131,z:0},130),[])
})

test('deep under the ground only the halls of the station here are drawn, from any place on its platform',()=>{
  const west=station(),east=station(),next=station(),shop=station()
  const kamppi={station:'kamppi',middle:[0,-15,0]} as const,central={station:'central',middle:[500,-15,0]} as const
  const site=({root}:ReturnType<typeof station>,x:number)=>({root,doors:[[x,10,0]] as const})
  const draw=nearbyStations([{...site(west,-250),...kamppi},{...site(east,-240),...kamppi},{...site(next,110),...central},site(shop,30)])
  const shown=(x:number,sealed=true)=>{
    let seen:boolean[]=[]
    draw({x,y:-15,z:0},()=>{seen=[west,east,next,shop].map(({root})=>root.visible)},true,false,sealed)
    return seen
  }
  assert.deepEqual(shown(80),[true,true,false,true],'the far platform end, though a door of the next station is nearer')
  assert.deepEqual(shown(420),[false,false,true,true])
  assert.deepEqual(shown(80,false),[true,true,true,true],'where daylight gets in, all of them')
  assert.ok([west,east,next,shop].every(({root})=>root.visible))
})

function stockWorld(root:T.Object3D,target:T.Object3D){
  const saved=new Map<T.Object3D,number[]>()
  root.traverse(o=>saved.set(o,[...o.matrixWorld.elements]))
  T.Object3D.prototype.updateMatrixWorld.call(root,true)
  const expected=[...target.matrixWorld.elements]
  for(const [o,m] of saved)o.matrixWorld.fromArray(m)
  return expected
}

test('two views in one frame update hidden branches when shown for the second view',()=>{
  const scene=new T.Scene(),parent=new T.Group(),mirrorHidden=new T.Group()
  const child=new T.Mesh(new T.BoxGeometry())
  child.position.set(1,2,3)
  mirrorHidden.add(child)
  parent.add(mirrorHidden)
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  scene.add(parent)
  scene.updateMatrixWorld()

  // View 1 (mirror) hides mirrorHidden while parent moves; view 2 (main) shows it again.
  parent.position.set(10,0,-5)
  mirrorHidden.visible=false
  scene.updateMatrixWorld()
  mirrorHidden.visible=true
  scene.updateMatrixWorld()
  assert.deepEqual([...child.matrixWorld.elements],stockWorld(scene,child))
})

test('shut doors that tremble cost one more draw for each finish, however many leaves there are',()=>{
  const paint=new T.MeshBasicMaterial(),body=new T.Group(),leaves=[0,1,2,3].map(()=>{
    const leaf=new T.Group()
    leaf.add(new T.Mesh(new T.BoxGeometry(),paint))
    body.add(leaf)
    return leaf
  })
  body.add(new T.Mesh(new T.BoxGeometry(),paint))
  const settle=joinShut(body,leaves),drawn=()=>{
    const seen:T.Mesh[]=[]
    body.traverse(o=>{if(o instanceof T.Mesh&&o.layers.mask)seen.push(o)})
    return seen
  }
  for(let i=0;i<70;i++)settle()
  assert.equal(drawn().length,1)
  body.userData.quiver=.002
  settle()
  const [own,loose]=drawn()
  assert.equal(drawn().length,2)
  assert.equal(loose.position.x,.002)
  assert.deepEqual([own.geometry.drawRange,loose.geometry.drawRange],[{start:0,count:36},{start:36,count:144}])
  leaves[0].position.x=.1
  settle()
  assert.equal(drawn().length,5,'an open door shows its leaves')
})
test('a door that opens after joinShut updates both layers and world matrix at once',()=>{
  const scene=new T.Scene(),car=new T.Group(),body=new T.Group(),leaf=new T.Group()
  const mat=new T.MeshLambertMaterial()
  const wall=new T.Mesh(new T.BoxGeometry(),mat),panel=new T.Mesh(new T.BoxGeometry(.4,2,.1),mat)
  leaf.add(panel)
  body.add(wall,leaf)
  car.add(body)
  const settle=joinShut(body,[leaf])
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  scene.add(car)

  for(let i=0;i<65;i++){
    car.position.z=i*.5
    settle()
    scene.updateMatrixWorld()
  }
  assert.equal(panel.layers.mask,0,'shut door part is merged into body')

  // Open the door by a small amount: leaf position and layer mask must both take effect at once.
  leaf.position.set(.08,0,.6)
  settle()
  scene.updateMatrixWorld()
  assert.equal(panel.layers.mask,1,'opening door restores leaf layer mask')
  assert.deepEqual([...panel.matrixWorld.elements],stockWorld(scene,panel))
})

test('swapping a vehicle or reusing a pooled car updates matrices and joined shadow casters',()=>{
  const scene=new T.Scene(),fleet=new T.Group()
  const makeCar=(x:number)=>{
    const root=new T.Group(),mat=new T.MeshLambertMaterial({side:T.DoubleSide})
    const a=new T.Mesh(new T.BoxGeometry(),mat),b=new T.Mesh(new T.BoxGeometry(),mat)
    a.castShadow=b.castShadow=true
    b.position.z=4
    root.position.set(x,0,0)
    root.add(a,b)
    return {root,a,b}
  }
  const carA=makeCar(5),pooled=makeCar(-20)
  pooled.root.visible=false
  fleet.add(carA.root,pooled.root)
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  scene.add(fleet)
  scene.updateMatrixWorld()

  // Swap player vehicle A -> B and wake pooled car at a new spot.
  carA.root.removeFromParent()
  const carB=makeCar(42)
  const joined=joinCasters(carB.root)!
  assert.ok(joined,'new vehicle joins its shadow casters')
  fleet.add(carB.root)
  pooled.root.position.set(18,0,-9)
  pooled.root.visible=true
  scene.updateMatrixWorld()
  joined.follow()

  assert.deepEqual([...carB.b.matrixWorld.elements],stockWorld(scene,carB.b))
  assert.deepEqual([...pooled.b.matrixWorld.elements],stockWorld(scene,pooled.b))
  assert.equal(joined.mesh.matrixWorld.elements[12],42,'joined caster follows swapped vehicle')
  joined.dispose()
})

test('loading and evicting tiles, lazy landmark models, and dynamic rail lifts stay up to date',()=>{
  const scene=new T.Scene()
  const buildings=new T.Group(),landmarks=new T.Group(),bridges=new T.Group()
  for(const l of [buildings,landmarks,bridges])l.matrixAutoUpdate=false
  const localWrapper=new T.Group()
  localWrapper.matrixAutoUpdate=false
  const rata=new T.Group()
  rata.matrixAutoUpdate=false
  const lift=new T.Group(),cab=new T.Mesh(new T.BoxGeometry())
  lift.add(cab)
  rata.add(lift)
  landmarks.add(localWrapper)
  bridges.add(rata)
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  scene.add(buildings,landmarks,bridges)

  const makeTile=(x:number,z:number)=>{
    const tile=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry())
    mesh.position.set(x,2,z)
    tile.add(mesh)
    return {tile,mesh}
  }
  const tile1=makeTile(100,200)
  buildings.add(tile1.tile)
  freezeStaticSubtree(tile1.tile)
  scene.updateMatrixWorld()
  assert.equal(tile1.mesh.matrixWorld.elements[12],100)

  // Evict tile 1, load tile 2, lazily mount a landmark inside localWrapper, and move a lift inside rata.
  tile1.tile.removeFromParent()
  const tile2=makeTile(-300,450)
  buildings.add(tile2.tile)
  freezeStaticSubtree(tile2.tile)
  const landmark=makeTile(773,151)
  localWrapper.add(landmark.tile)
  freezeStaticSubtree(landmark.tile)
  lift.traverse(o=>{o.matrixAutoUpdate=false})
  // Simulate airportLifts un-freezing its lift group after initial freeze.
  lift.traverse(o=>{o.matrixAutoUpdate=true})
  cab.position.y=7.5
  scene.updateMatrixWorld()

  assert.deepEqual([...tile2.mesh.matrixWorld.elements],stockWorld(scene,tile2.mesh))
  assert.deepEqual([...landmark.mesh.matrixWorld.elements],stockWorld(scene,landmark.mesh))
  assert.equal(cab.matrixWorld.elements[13],7.5,'dynamic lift inside rata updates after un-freezing')
})

test('frozen static subtrees skip child recursion until forced or moved by an ancestor',()=>{
  const scene=new T.Scene(),layer=new T.Group(),tile=new T.Group(),child=new T.Mesh(new T.BoxGeometry())
  layer.matrixAutoUpdate=false
  child.position.set(5,0,0)
  tile.add(child)
  layer.add(tile)
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  scene.add(layer)
  freezeStaticSubtree(tile)

  let childVisits=0
  const baseUpdate=T.Object3D.prototype.updateMatrixWorld
  child.updateMatrixWorld=function(force?:boolean){
    childVisits++
    return baseUpdate.call(this,force)
  }

  scene.updateMatrixWorld()
  scene.updateMatrixWorld()
  assert.equal(childVisits,0,'steady frames skip descending into a frozen static subtree')

  // Moving an ancestor or forcing an update propagates through the frozen subtree.
  layer.position.set(12,0,0)
  layer.updateMatrix()
  scene.updateMatrixWorld()
  assert.equal(childVisits,1,'moving an ancestor descends into the frozen subtree')
  assert.equal(child.matrixWorld.elements[12],17)

  // Hidden while ancestor moves -> catches up when shown again.
  tile.visible=false
  layer.position.set(20,0,0)
  layer.updateMatrix()
  scene.updateMatrixWorld()
  assert.equal(childVisits,1,'hidden frozen subtree waits until shown')
  tile.visible=true
  scene.updateMatrixWorld()
  assert.equal(childVisits,2,'shown frozen subtree catches up with moved ancestor')
  assert.equal(child.matrixWorld.elements[12],25)

  // Forced update also descends.
  scene.updateMatrixWorld(true)
  assert.equal(childVisits,3,'forced updateMatrixWorld(true) still visits frozen subtree')
})

test('paused film camera and sun still update world matrices while city tiles stand still',()=>{
  const scene=new T.Scene(),city=new T.Group()
  const tile=new T.Group(),house=new T.Mesh(new T.BoxGeometry())
  house.position.set(50,0,-80)
  tile.add(house)
  tile.updateMatrixWorld(true)
  tile.traverse(o=>{o.matrixAutoUpdate=false})
  city.matrixAutoUpdate=false
  city.add(tile)
  const sun=new T.DirectionalLight()
  sun.position.set(10,20,30)
  const camera=new T.PerspectiveCamera()
  camera.position.set(0,10,0)
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  scene.add(city,sun,sun.target,camera)
  scene.updateMatrixWorld()

  // Bird mode pauses simulation while flying the camera and toggling sunset.
  camera.position.set(45,18,-70)
  camera.rotation.set(-.2,1.1,0,'YXZ')
  sun.position.set(-40,8,20)
  sun.target.position.set(45,0,-70)
  scene.updateMatrixWorld()

  assert.deepEqual([...camera.matrixWorld.elements],stockWorld(scene,camera))
  assert.deepEqual([...sun.matrixWorld.elements],stockWorld(scene,sun))
  assert.deepEqual([...sun.target.matrixWorld.elements],stockWorld(scene,sun.target))
  assert.deepEqual([...house.matrixWorld.elements],stockWorld(scene,house))
})
