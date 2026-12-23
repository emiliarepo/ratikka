import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,DynamicDrawUsage} from 'three'
import {uploadChanges} from '../web/render/gpu/uploads.js'

/** Three's own rule, with a card that counts. */
function setup(){
  const kept=new WeakMap<object,{version?:number}>(),sent:string[]=[]
  const get=(of:object)=>{let own=kept.get(of);if(!own)kept.set(of,own={});return own}
  const books={_attributes:{get,update(list:BufferAttribute,_kind:unknown){
    const own=get(list)
    if(own.version===undefined)sent.push('new '+list.name)
    else if(own.version<list.version||list.usage===DynamicDrawUsage)sent.push(list.name)
    else return
    own.version=list.version
  }}}
  uploadChanges(books)
  const list=(name:string)=>Object.assign(new BufferAttribute(new Float32Array(3),3),{name})
  return {sent,list,update:(a:BufferAttribute)=>books._attributes.update(a,1)}
}

test('a list of numbers is sent when it is new and when it has changed, but not in between',()=>{
  const {sent,list,update}=setup(),people=list('people').setUsage(DynamicDrawUsage),house=list('house')
  for(let picture=0;picture<3;picture++){update(people);update(house)}
  assert.deepEqual(sent,['new people','new house'])
  people.needsUpdate=true
  for(let picture=0;picture<3;picture++){update(people);update(house)}
  assert.deepEqual(sent,['new people','new house','people'])
  house.needsUpdate=true
  update(house)
  assert.deepEqual(sent,['new people','new house','people','house'])
})
