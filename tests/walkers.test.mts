import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readRC} from '../qa/ajot.mjs'
import {decodeWalkers,walkerNetwork} from '../web/scene/scene-data.js'
import {Ground} from '../web/town/ground/spatial.js'
import {createWalkers} from '../web/life/walkers/index.js'

test('walker identity, yielding, density and clock resets match the original simulation',()=>{
  const bundle:Parameters<typeof createWalkers>[0]={version:1,loops:[
    {hot:true,points:[[0,0,31,0,1,1],[63,0,32],[63,66,33],[0,66,34]]},
    {hot:false,points:[[7,-13,41],[7,84,42],[19,84,43],[19,-13,44]]}
  ]}
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:Math.abs(z)*.013,z,blocked:x>58&&z>13,kind:'walk',tile:'fixture'})
  const hash=createHash('sha256')
  const walkers=createWalkers(bundle,ground,{}, {platforms:[]})
  try {
    let count=0
    for(const start of [28800,28805,3600,28800]){
      for(let i=0;i<60;i++){
        const focus={x:22+i*.2,y:0,z:13},forward=i%2?{x:1,z:0}:undefined
        const cars=i>=8&&i<19?[{x:16+i*.9,y:0,z:1,yaw:-Math.PI/2,speed:14,kind:'car'}]:[]
        const walker=i<38?{x:12+i*.2,y:0,z:14}:null
        const people=walkers.update({clock:start+i/30,focus,cars,walker,forward,limit:8})
        assert.ok(people.length<=8)
        count+=people.length
        hash.update(JSON.stringify(people))
      }
    }
    assert.ok(count>400)
    assert.equal(hash.digest('hex'),'c3665cb3223844b1ec91bf651664b67b6bc18c7735bb02a323626f3f9d753c8b')
  } finally {walkers.dispose()}
})

test('a pedestrian keeps a crossing delay across cells and rejoins the clock after leaving view',()=>{
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'walk',tile:'fixture'})
  const make=()=>createWalkers({version:1,loops:[
    {points:[[100,0,1],[145,0,2],[145,5,3],[100,5,4]]}
  ]},ground,{},{platforms:[]})
  const sim=make(),focus={x:127,y:0,z:30}
  const [first]=sim.update({clock:28800,focus})
  assert.ok(first.speed>0)
  const walker={x:first.x+.82,y:0,z:first.z}
  for(const [x,clock] of [[127,28800.5],[128,28801]]){
    const [held]=sim.update({clock,focus:{...focus,x},walker})
    assert.equal(held.id,first.id)
    assert.equal(held.speed,0)
    assert.equal(held.x,first.x)
  }
  const away={clock:28801.5,focus:{...focus,x:800}},fresh=make()
  assert.deepEqual(sim.update(away),[])
  fresh.update(away)
  const frame={clock:28802,focus}
  assert.deepEqual(sim.update(frame),fresh.update(frame))
})

const city=process.env.RATIKKA_WALKER_CITY
if(city)test('packed walker memory and pose digest',()=>{
  function memory(){
    assert.ok(global.gc,'run with --expose-gc')
    global.gc();global.gc()
    return process.memoryUsage()
  }
  function build(dir:string){
    const bundle=readRC(dir,'walkers')
    assert.ok(walkerNetwork(bundle))
    const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
    ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'walk',tile:'fixture'})
    const focus=bundle.loops.filter((_,i)=>i%23===0).map(({points:[[x,z]]})=>({x,y:0,z}))
    return {walkers:createWalkers(bundle,ground,{},{platforms:[]}),focus}
  }
  const before=memory(),{walkers,focus}=build(city),after=memory()
  const hash=createHash('sha256')
  let count=0
  for(const point of focus)for(const hz of [15,60])for(let i=0;i<4;i++){
    const people=walkers.update({clock:30000+i/hz,focus:point})
    count+=people.length
    hash.update(JSON.stringify(people))
  }
  assert.ok(count>0)
  console.log({city,count,digest:hash.digest('hex'),heap:after.heapUsed-before.heapUsed,
    buffers:after.arrayBuffers-before.arrayBuffers})
  walkers.dispose()
})

test('streamed pedestrian batches preserve loop order and reject a malformed tail',async()=>{
  const bundle={version:1,loops:Array.from({length:5000},(_,i)=>({
    hot:i%2===0,points:[[i,0,i],[i,50,i+1],[i+10,50,i+2]]
  }))}
  const json=JSON.stringify(bundle)
  assert.ok(walkerNetwork(bundle))
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'walk',tile:'fixture'})
  const bytes=new TextEncoder().encode(json)
  const gzip=await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  for(const source of [bytes.buffer,gzip]){
    const ordinary=createWalkers(bundle,ground,{},{platforms:[]})
    const streamed=createWalkers(await decodeWalkers(source),ground,{},{platforms:[]})
    for(const x of [0,2100,3050,4999,0]){
      const frame={focus:{x,y:0,z:30},clock:28800}
      const expected=ordinary.update(frame)
      assert.ok(expected.length)
      assert.deepEqual(streamed.update(frame),expected)
    }
    streamed.dispose()
  }
  await assert.rejects(decodeWalkers(bytes.slice(0,-1).buffer))
  await assert.rejects(decodeWalkers(new TextEncoder().encode(json.slice(0,-2)+',{"points":[null]}]}').buffer))
})
