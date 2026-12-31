import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Mesh,PerspectiveCamera,Vector3} from 'three'
import {levels,startGraphics} from '../web/render/levels.js'
import type {Sky} from '../web/render/weather.js'

const noop=()=>{},ink=new Map<string,unknown>()
const pen:object=new Proxy({fillText(text:string){ink.set(text,Reflect.get(this,'fillStyle'))}},
  {get:(own,key)=>Reflect.get(own,key)??(/Gradient$/.test(String(key))?()=>({addColorStop:noop}):noop)})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
// Models keep the level they are built with. High and Ultra have a desk of their own, and the other tests of cabs build the default one.
startGraphics(levels.findIndex(level=>level.deep))
const {createValmet}=await import('../web/vehicles/valmet/index.js'),{Cab}=await import('../web/vehicles/desk/parts.js')
const {cinemaUniforms,createCinema}=await import('../web/render/optics/cinema.js'),{skyUniforms}=await import('../web/render/weather.js')

function built(){
  const car=createValmet()
  let cab:InstanceType<typeof Cab>|undefined,draws=0
  car.group.traverse(o=>{
    if(o instanceof Cab)cab??=o
    if(o instanceof Mesh)draws++
  })
  assert.ok(cab&&car.desk)
  return {car,cab,desk:car.desk,draws}
}

test('the old desk has the switches of the real one and the controls of the player',()=>{
  const {car,cab,draws}=built(),{fitted,parts}=cab
  for(const [what,count] of Object.entries({button:2,knob:4,paddle:4,dial:3,lamp:6,screen:1,'film key':30,toggle:2,lock:1,emergency:1,sheet:1,handset:1,radio:1,timetable:1}))
    assert.ok((fitted[what]??0)>=count,`${fitted[what]??0} of ${count} ${what}`)
  for(const action of ['bell','doors','emergency','lever','reverse','wiper'])assert.ok(parts.some(part=>part.action===action),action)
  // Their order from left to right is the one that hands know.
  const across=(['doors','bell','reverse','wiper','emergency'] as const).map(action=>parts.find(part=>part.action===action)?.bounds.getCenter(new Vector3()).x??NaN)
  assert.deepEqual(across,[...across].sort((a,b)=>a-b))
  assert.ok(draws<=38,`${draws} draws`)
  assert.ok(cab.geometry.attributes.position.array.every(Number.isFinite))
  car.dispose()
})

test('its instruments show the speed, the clock, the next stop and what the car does',()=>{
  const {car}=built()
  ink.clear()
  car.update({speed:8,clock:18840,nextStop:'Hakaniemi',traction:.5,night:1})
  for(const text of ['km/h','80','500','05:14','Hakaniemi','LUKKO','AJO','VETO'])assert.ok(ink.has(text),text)
  car.update({speed:0,doors:1,doorSide:1,direction:-1})
  assert.ok(ink.has('OVET')&&ink.has('PER'))
  // A moving needle does not draw the scales again.
  ink.clear()
  car.update({speed:3,doors:1,doorSide:1,direction:-1})
  assert.ok(!ink.has('km/h'))
  car.dispose()
})

test('the blade of the wiper stays upright and on the glass',()=>{
  const {car}=built(),arm=car.group.getObjectByName('Valmet wiper arm'),middles:number[]=[]
  assert.ok(arm?.parent)
  const [blade]=arm.parent.children.slice(arm.parent.children.indexOf(arm)-1),box=new Box3()
  for(let i=0;i<=40;i++){
    car.update({time:i/20,weather:'rain'})
    car.group.updateMatrixWorld(true)
    box.setFromObject(blade)
    middles.push((box.min.x+box.max.x)/2)
    assert.ok(box.max.x-box.min.x<.08&&Math.abs(box.max.y-box.min.y-.6)<.01,'upright')
    assert.ok(box.min.x>-.756&&box.max.x<.756&&box.min.y>1.762&&box.max.y<2.798,`${box.min.toArray()} ${box.max.toArray()}`)
  }
  assert.ok(Math.max(...middles)-Math.min(...middles)>1.2)
  car.dispose()
})

test('the water lies where the blade wipes, however far the glass leans',()=>{
  const {car}=built(),arm=car.group.getObjectByName('Valmet wiper arm'),end=arm?.parent,glass=cinemaUniforms(),at=new Vector3()
  assert.ok(arm&&end)
  const cinema=createCinema({u:skyUniforms()} as Sky,glass),blade=end.children[end.children.indexOf(arm)-1],pane=glass.pane.value
  for(let i=0;i<=20;i++){
    car.update({time:i/10,weather:'rain'})
    car.group.updateMatrixWorld(true)
    cinema.update({time:i/10,night:0,weather:'rain',cabin:{x:0,y:0,z:0,tx:0,tz:1,along:0,front:true,car:car.group}},new PerspectiveCamera(),true,false)
    const before:number[]=[]
    blade.traverse(part=>{
      if(!(part instanceof Mesh))return
      const {position}=part.geometry.attributes
      for(let k=0;k<position.count;k++){
        end.worldToLocal(part.localToWorld(at.fromBufferAttribute(position,k)))
        before.push(pane.x+pane.y*(at.y-.97)-at.z)
      }
    })
    assert.ok(before.length&&Math.abs(Math.min(...before))<.005&&Math.max(...before)<.04,`${Math.min(...before)} to ${Math.max(...before)} m before the glass`)
  }
  car.dispose()
})
