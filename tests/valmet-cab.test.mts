import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Vector3} from 'three'
import {levels,startGraphics} from '../web/render/levels.js'

const noop=()=>{},ink=new Map<string,unknown>()
const pen:object=new Proxy({fillText(text:string){ink.set(text,Reflect.get(this,'fillStyle'))}},
  {get:(own,key)=>Reflect.get(own,key)??(/Gradient$/.test(String(key))?()=>({addColorStop:noop}):noop)})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
// Models keep the level they are built with. High and Ultra have a desk of their own, and the other tests of cabs build the default one.
startGraphics(levels.findIndex(level=>level.deep))
const {createValmet}=await import('../web/vehicles/valmet/index.js'),{Cab}=await import('../web/vehicles/desk/parts.js')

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
  for(const [what,count] of Object.entries({button:2,knob:4,paddle:4,dial:3,lamp:6,screen:1,'film key':30,toggle:2,lock:1,emergency:1,sheet:1,handset:1}))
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
