import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,DynamicDrawUsage} from 'three'
import {sendWithoutWaiting,uploadChanges} from '../web/render/gpu/uploads.js'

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

test('a new shape reaches the card without a question that Safari would answer late',()=>{
  const asked:object[]=[],sent:[number,number[]][]=[],given={getMappedRange(){throw Error('this waits')},unmap(){throw Error('nothing is mapped')}}
  const device={createBuffer(wanted:object){asked.push(wanted);return {...given}},
    queue:{writeBuffer(_buffer:unknown,at:number,numbers:ArrayBuffer){sent.push([at,[...new Uint8Array(numbers)]])}}}
  sendWithoutWaiting(device as unknown as Parameters<typeof sendWithoutWaiting>[0])
  const own=device as unknown as GPUDevice
  const buffer=own.createBuffer({label:'shape',size:4,usage:32,mappedAtCreation:true})
  new Uint8Array(buffer.getMappedRange()).set([1,2,3])
  buffer.unmap()
  assert.deepEqual(asked,[{label:'shape',size:4,usage:40}],'it can be copied to')
  assert.deepEqual(sent,[[0,[1,2,3,0]]])
  assert.throws(()=>buffer.getMappedRange(),/sent/,'nothing keeps the numbers once they are sent')
  buffer.unmap()
  assert.equal(sent.length,1)
  own.createBuffer({size:8,usage:1})
  assert.deepEqual(asked[1],{size:8,usage:1},'others stay as they are')
})
