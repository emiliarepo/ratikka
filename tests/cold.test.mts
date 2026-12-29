import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Group,InterleavedBuffer,InterleavedBufferAttribute,Mesh} from 'three'
import {chill,chillShapes,glance,isPacked,lend,pack,sizeOf,unpack} from '../web/render/cold.js'
import {complete} from '../web/core/works.js'

let seed=7
const random=()=>(seed=Math.imul(seed,48271)&0x7fffffff)/0x7fffffff

/** Walls of flat quads, as the city has them. */
function walls(quads:number){
  const p:number[]=[],n:number[]=[],i:number[]=[]
  for(let q=0;q<quads;q++){
    const x=Math.round(random()*4e4)/100,z=Math.round(random()*4e4)/100,k=p.length/3
    p.push(x,0,z,x+3,0,z,x+3,2.75,z,x,2.75,z)
    for(let j=0;j<4;j++)n.push(0,-0,1)
    i.push(k,k+1,k+2,k,k+2,k+3)
  }
  return {p,n,i}
}
const bits=(a:ArrayBufferView)=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)

test('packed words come back to the bit',()=>{
  const cases:[string,Uint32Array][]=[
    ['one word',new Uint32Array(5000).fill(0xffffffff)],
    ['a long way back',Uint32Array.from({length:140000},(_,i)=>i%65535*7919)],
    ['too far back',Uint32Array.from({length:140000},(_,i)=>i%65600<300?i%65600:5)],
    ['mostly new',Uint32Array.from({length:9001},(_,i)=>i%3?9:random()*2**32)],
    ['floats',new Uint32Array(new Float32Array(walls(3000).p).buffer)],
  ]
  for(const [name,words] of cases){
    const packed=pack(words)
    assert.ok(packed,name)
    assert.ok(packed.length<words.byteLength*.85,name)
    assert.deepEqual(bits(unpack(packed,words.length)),bits(words),name)
  }
  assert.equal(pack(Uint32Array.from({length:5000},()=>random()*2**32)),undefined,'noise stays as it is')
})

test('every kind of list keeps its numbers',()=>{
  const {p,n,i}=walls(4000)
  const lists=[new Float32Array(p),new Float32Array(n),new Uint32Array(i),Uint16Array.from([...i,1,2,3],v=>v%65536),
    new Int8Array(9999).fill(-3),new Int16Array(8191).fill(-700)]
  for(const array of lists)for(const index of [false,true]){
    const list=new BufferAttribute(array.slice(),1)
    chill(list,index)
    // Corner numbers never repeat, only the steps between them.
    const packs=index||!(array instanceof Uint32Array||array instanceof Uint16Array)
    assert.equal(isPacked(list),packs)
    if(!packs)continue
    assert.equal(sizeOf(list),array.byteLength)
    assert.ok(isPacked(list),'its size does not wake it')
    assert.equal(list.count,array.length)
    assert.equal(list.array.constructor,array.constructor)
    assert.deepEqual(bits(list.array),bits(array))
    assert.ok(!isPacked(list),'a look at the numbers does')
  }
})

test('drawing asks for the kind and borrows the numbers',()=>{
  const array=new Uint16Array(walls(4000).i.map(v=>v%65536)),list=new BufferAttribute(array.slice(),1)
  chill(list,true)
  assert.ok(glance(()=>list.array instanceof Uint16Array)())
  assert.equal(glance(()=>list.array.BYTES_PER_ELEMENT)(),2)
  lend(()=>{
    const lent=list.array
    assert.deepEqual(bits(lent),bits(array))
    // Three does this after it has read a list.
    list.array=lent
  })()
  assert.ok(isPacked(list))
  const other=new BufferAttribute(new Float32Array(walls(4000).p),3)
  chill(other)
  lend(()=>{assert.equal(other.array.buffer,list.array.buffer,'one block serves every upload')})()
  // The kind can be asked for while numbers are lent, and the other way round.
  glance(()=>{lend(()=>{assert.equal(list.array.length,array.length)})();assert.equal(list.array.length,0)})()
  assert.ok(isPacked(list))
  list.setX(5,77)
  assert.equal(list.getX(5),77)
  assert.equal(list.getX(6),array[6])
  assert.ok(!isPacked(list))
})

test('what can change stays as it is',()=>{
  const {p,n,i}=walls(3000),geometry=new BufferGeometry(),group=new Group()
  const still=new BufferAttribute(new Float32Array(p),3),moving=new BufferAttribute(new Float32Array(n),3).setUsage(DynamicDrawUsage)
  const changed=new BufferAttribute(new Float32Array(n),3)
  changed.needsUpdate=true
  const mixed=new InterleavedBuffer(new Int16Array(n.length/3*8),8)
  geometry.setAttribute('position',still).setAttribute('normal',moving).setAttribute('color',changed)
    .setAttribute('tint',new InterleavedBufferAttribute(mixed,3,4,true)).setIndex(new BufferAttribute(new Uint16Array(i),1))
  group.add(new Mesh(geometry))
  complete(chillShapes(group))
  assert.ok(isPacked(still)&&isPacked(geometry.index!)&&isPacked(mixed))
  assert.ok(!isPacked(moving)&&!isPacked(changed))
  assert.ok(geometry.boundingSphere,'the view finds the shape without waking it')
  assert.ok(isPacked(still))
})

test('small static lists wait for the ride and must save enough to pay for the accessor',()=>{
  const geometry=new BufferGeometry(),points=Float32Array.from({length:768},(_,i)=>i%36)
  const position=new BufferAttribute(points.slice(),3)
  const normal=new BufferAttribute(new Float32Array(points.length).fill(1),3)
  const uv=new BufferAttribute(Float32Array.from({length:512},(_,i)=>i<256?i:0),2)
  geometry.setAttribute('position',position).setAttribute('normal',normal).setAttribute('uv',uv)
  const mesh=new Mesh(geometry)
  complete(chillShapes(mesh,true))
  assert.ok(!isPacked(position)&&!isPacked(normal))
  const work=chillShapes(mesh)
  work.next()
  assert.ok(isPacked(position)&&!isPacked(normal))
  complete(work)
  assert.ok(isPacked(normal)&&!isPacked(uv))
  lend(()=>assert.deepEqual(bits(position.array),bits(points)))()
  assert.ok(isPacked(position))
  position.getX(0)
  assert.ok(chillShapes(mesh).next().done,'the next pass skips both the read and the unprofitable list')
  assert.ok(!isPacked(position))
})

test('worked out normals are packed, and what was read again stays open',()=>{
  const {p,i}=walls(3000),geometry=new BufferGeometry(),group=new Group()
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(p),3)).setIndex(new BufferAttribute(new Uint16Array(i),1))
  geometry.computeVertexNormals()
  const {position,normal}=geometry.attributes as Record<string,BufferAttribute>
  assert.equal(normal.version,1)
  group.add(new Mesh(geometry))
  complete(chillShapes(group))
  assert.ok(isPacked(normal))
  position.getX(0)
  complete(chillShapes(group))
  assert.ok(!isPacked(position)&&isPacked(normal))
  complete(chillShapes(group,true))
  assert.ok(isPacked(position),'those who build a place are done with it')
  position.getX(0)
  complete(chillShapes(group))
  assert.ok(!isPacked(position),'the ride still reads this one')
})
