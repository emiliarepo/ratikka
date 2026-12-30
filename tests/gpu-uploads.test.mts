import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {BufferAttribute,DynamicDrawUsage} from 'three'
import {coalesceUniformUploads,sendChangedLists,uploadChanges,type BindingUploader,type UniformBinding} from '../web/render/gpu/uploads.js'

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

test('coalesceUniformUploads merges nearby UniformsGroup ranges with identical GPU bytes',()=>{
  const run=(coalesce:boolean)=>{
    const calls:number[]=[],gpu=new Float32Array(256)
    const mirror=new Float32Array(256)
    for(let i=0;i<mirror.length;i++)mirror[i]=i*.25+1
    const raw=(binding:UniformBinding)=>{
      const arr=binding.buffer as Float32Array
      for(const {start,count} of binding.updateRanges){
        calls.push(count)
        gpu.set(arr.subarray(start,start+count),start)
      }
    }
    const backend:BindingUploader={
      device:{queue:{writeBuffer(_buf:unknown,bufOff:number,data:Float32Array,dataOff:number,size:number){
        calls.push(size)
        gpu.set(data.subarray(dataOff,dataOff+size),bufOff/4)
      }}} as unknown as GPUDevice,
      get:()=>({buffer:{} as GPUBuffer}),
      bindingUtils:{updateBinding:raw},
    }
    if(coalesce)coalesceUniformUploads(backend)
    // Seed full GPU buffer first, as on initial uniform upload.
    gpu.set(mirror)
    // Update vec3 + vec3 (1-float std140 gap) + mat4 + distant vec3 (gap 12) + far uniform (gap > 96).
    mirror[0]=9;mirror[1]=8;mirror[2]=7
    mirror[4]=6;mirror[5]=5;mirror[6]=4
    for(let i=8;i<24;i++)mirror[i]=100+i
    mirror[36]=3;mirror[37]=2;mirror[38]=1
    mirror[200]=42
    const binding:UniformBinding={
      isUniformsGroup:true,
      buffer:mirror,
      updateRanges:[{start:0,count:3},{start:4,count:3},{start:8,count:16},{start:36,count:3},{start:200,count:1}],
    }
    backend.bindingUtils.updateBinding(binding)
    // Non-UniformsGroup binding must stay untouched.
    const other:UniformBinding={isUniformsGroup:false,buffer:mirror,updateRanges:[{start:0,count:3},{start:4,count:3}]}
    backend.bindingUtils.updateBinding(other)
    return {calls,gpu}
  }
  const plain=run(false),merged=run(true)
  assert.deepEqual(merged.gpu,plain.gpu,'coalesced writes produce bit-identical GPU buffer bytes')
  assert.deepEqual(plain.calls,[3,3,16,3,1,3,3])
  assert.deepEqual(merged.calls,[39,1,3,3],'nearby UniformsGroup ranges merge into one write while large gaps and non-groups stay split')
})

test('a list of a shader is sent when its numbers or its place on the card change',()=>{
  const sent:number[][]=[],numbers=new Float32Array([1,2,3,4])
  let card={} as GPUBuffer
  const backend={get:()=>({buffer:card}),bindingUtils:{updateBinding({buffer}:UniformBinding){sent.push([...buffer as Float32Array])}}}
  sendChangedLists(backend)
  const lamps:UniformBinding={buffer:numbers,updateRanges:[]},draw=()=>{backend.bindingUtils.updateBinding(lamps)}
  for(let i=0;i<3;i++)draw()
  assert.deepEqual(sent,[[1,2,3,4]])
  numbers[3]=5
  for(let i=0;i<3;i++)draw()
  assert.deepEqual(sent,[[1,2,3,4],[1,2,3,5]])
  // Three lets go of what nobody looks at and makes it anew.
  card={} as GPUBuffer
  draw()
  assert.equal(sent.length,3)
  // The values of one shape carry marks of their own.
  const own:UniformBinding={isUniformsGroup:true,buffer:numbers,updateRanges:[]}
  backend.bindingUtils.updateBinding(own)
  backend.bindingUtils.updateBinding(own)
  assert.equal(sent.length,5)
})

test('a list in a shader belongs to the whole picture, so that no draw sends it again',()=>{
  const wrong=(readdirSync('src',{recursive:true}) as string[]).filter(name=>name.endsWith('.ts')).filter(name=>
    readFileSync('src/'+name,'utf8').split('\n').some(line=>/\buniformArray\(|\bbuffer\([^)]*,'\w*vec\d'/.test(line)&&!line.includes('.setGroup(renderGroup)')))
  assert.deepEqual(wrong,[],'add .setGroup(renderGroup), see src/render/gpu/nodes.ts')
})
