import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh} from 'three'
import {startGraphics} from '../web/render/levels.js'
import {readModel} from '../web/render/models.js'

const noop=()=>{},brush:object=new Proxy({createLinearGradient:()=>({addColorStop:noop}),measureText:()=>({width:1})},{get:(own,key)=>Reflect.get(own,key)??noop,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>brush})}})
Object.defineProperty(globalThis,'fetch',{configurable:true,value:()=>Promise.reject(Error('No network'))})
startGraphics(5)
const {fineShape,SHUT}=await import('../web/vehicles/desk/fine.js'),{Cab}=await import('../web/vehicles/desk/parts.js')
const {createTram}=await import('../web/vehicles/artic/index.js')

function read(name:string){
  const file=gunzipSync(readFileSync(new URL(`../web/models/${name}.bin`,import.meta.url))),steps=readModel(new Uint8Array(file).buffer)
  for(;;){
    const {done,value}=steps.next()
    if(done)return value
  }
}
test('every material of the desk has a finish, and a corner stays within the number of its own',()=>{
  const model=read('desk-artic')
  for(const posts of ['posts-x54','posts-x34']){
    const shape=fineShape(model,['desk',posts])
    assert.ok(shape)
    const {trim,position}=shape.attributes
    assert.equal(trim.count,position.count)
    for(let i=0;i<trim.count;i++)assert.ok(trim.getX(i)%1<=SHUT+1e-6)
  }
  assert.equal(fineShape(model,['desk','posts-of-another-tram']),undefined)
})
test('only the cab that somebody drives is split for a model, and loses no face',()=>{
  const tram=createTram(),cabs:InstanceType<typeof Cab>[]=[]
  tram.group.traverse(o=>{if(o instanceof Cab)cabs.push(o)})
  const faces=(cab:Mesh)=>cab.geometry.index!.count,[near,far]=cabs,whole=faces(near)
  assert.equal(faces(far),whole)
  near.look(true)
  const shell=near.children.find(o=>o.name==='Cab shell')
  assert.ok(shell instanceof Mesh)
  assert.ok(faces(shell)>0)
  assert.equal(faces(near)+faces(shell),whole)
  assert.equal(faces(far),whole)
  tram.dispose()
})
test('a desk on Ultra has as many small switches as a real one, and all that a hand uses',()=>{
  const tram=createTram(),cabs:InstanceType<typeof Cab>[]=[]
  tram.group.traverse(o=>{if(o instanceof Cab)cabs.push(o)})
  const [{fitted,parts}]=cabs,of=(name:string)=>fitted[name]??0
  assert.ok(of('small key')>=35&&of('toggle')>=8,JSON.stringify(fitted))
  assert.ok(of('small key')+of('toggle')+of('key')+of('button')+of('knob')>=60)
  for(const [action,count] of [['doors',4],['bell',2],['reverse',1],['wiper',1],['emergency',1],['lever',1]] as const)assert.ok(parts.filter(part=>part.action===action).length>=count,action)
  assert.ok(parts.every(part=>!part.grip||part.girth))
  tram.dispose()
})
