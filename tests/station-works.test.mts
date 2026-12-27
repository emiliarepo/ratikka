import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Mesh} from 'three'
import {BEGIN,NEED,Room,Works,complete,type Steps} from '../web/core/works.js'
import {Batch} from '../web/stations/parts/platforms/frame.js'

/** A clock that only moves when a step of work costs time. */
function bench(){
  let now=0
  const works=new Works(()=>now)
  return {works,spend(ms:number){now+=ms},get now(){return now}}
}
function room(b:ReturnType<typeof bench>,parts=20,ms=1){
  const group=new Group(),log={built:0,freed:0,open:0,peak:0}
  let open=0
  const it=new Room(group,function*(){
    open++
    log.peak=Math.max(log.peak,open)
    try{
      for(let i=0;i<parts;i++){group.add(new Mesh());b.spend(ms);yield}
    }finally{open--}
    log.built++
    return {dispose(){log.freed++}}
  },b.works,()=>log.open++)
  return {it,group,log}
}

test('a platform opens before background uploads due at the same time',()=>{
  const b=bench(),{it,log}=room(b,1),order:string[]=[]
  b.works.add(function*(){order.push('uploads')},b.works.secondsTo(400)-1e-10)
  b.works.add(function*(){order.push('earlier')},b.works.secondsTo(370))
  it.visit(400,false)
  b.works.run(10,2)
  assert.deepEqual(order,['earlier'])
  assert.equal(log.open,1)
  b.works.run(10)
  assert.deepEqual(order,['earlier','uploads'])
})

test('a station is built within the time allowed for a frame, and shows only when it is whole',()=>{
  const b=bench(),{it,group,log}=room(b)
  it.visit(BEGIN+1,false)
  assert.ok(b.works.idle)
  let frames=0
  while(!it.live){
    it.visit(BEGIN-1-frames,false)
    const from=b.now
    b.works.run(4)
    assert.ok(b.now-from<=4)
    assert.equal(group.visible,!!it.live)
    assert.ok(++frames<20)
  }
  assert.ok(frames>=5)
  assert.deepEqual([log.built,log.open,group.children.length],[1,1,20])
})

test('one room is built at a time, the nearest first',()=>{
  const b=bench(),far=room(b),near=room(b),order:string[]=[]
  for(let i=0;i<30;i++){
    far.it.visit(BEGIN-10,false);near.it.visit(NEED+10,false)
    b.works.run(4)
    if(far.it.live&&!order.includes('far'))order.push('far')
    if(near.it.live&&!order.includes('near'))order.push('near')
    assert.ok(!(far.group.children.length%20&&near.group.children.length%20),'only one is half built')
  }
  assert.deepEqual(order,['near','far'])
})

test('arriving at a station that is half built finishes it on the spot',()=>{
  const b=bench(),{it,group,log}=room(b)
  it.visit(BEGIN-1,false)
  b.works.run(4)
  assert.ok(group.children.length>0&&!group.visible)
  it.visit(10,true)
  assert.ok(it.live&&group.visible&&b.works.idle)
  assert.deepEqual([group.children.length,log.built],[20,1])
})

test('jumping to a station takes over from the one under construction',()=>{
  const b=bench(),old=room(b),next=room(b)
  old.it.visit(BEGIN-1,false)
  b.works.run(4)
  next.it.visit(0,true)
  assert.ok(next.it.live&&!old.it.live)
  assert.equal(old.group.children.length,0,'no scratch of the first is left behind')
  for(let i=0;!old.it.live&&i<20;i++)b.works.run(4)
  assert.deepEqual([old.log.built,old.group.children.length],[1,20])
})

test('where the loading cover can hide it, a late station waits behind it',async()=>{
  const b=bench(),{it,group}=room(b)
  b.works.covered=true
  it.visit(100,true)
  assert.ok(b.works.late.size===1&&!group.visible)
  let frames=0
  await b.works.settle(()=>{frames++})
  assert.ok(it.live&&group.visible&&!b.works.late.size&&frames>0)
})

test('waiting for pictures under cover does not redraw the city for every upload',async()=>{
  const b=bench(),first=room(b),next=room(b)
  b.works.covered=true
  let frames=0,waits=0
  b.works.prepare=function*(){
    for(let i=0;i<5;i++){waits++;yield 'wait'}
  }
  first.it.visit(100,true)
  await b.works.settle(()=>{
    frames++
    assert.ok(first.it.live)
    if(!next.it.live)next.it.visit(100,true)
  })
  assert.ok(next.it.live)
  assert.equal(waits,10)
  assert.ok(frames<=3)
  assert.ok(b.works.idle&&!b.works.late.size)
})

test('a cover that has been up too long finishes the station whatever it waits for',async()=>{
  const b=bench(),{it}=room(b)
  b.works.prepare=function*(){for(;;){b.spend(50);yield 'wait'}}
  b.works.covered=true
  it.visit(100,true)
  await b.works.settle(()=>b.spend(16),500)
  assert.ok(it.live&&b.works.idle)
})

test('a station left before it is finished goes away without a trace',()=>{
  const b=bench(),{it,group,log}=room(b)
  it.visit(BEGIN-1,false)
  b.works.run(4)
  it.visit(5000,false)
  assert.ok(b.works.idle&&!it.live&&!group.visible)
  assert.deepEqual([group.children.length,log.built,log.freed],[0,0,0])
  // Coming back starts from the beginning, and leaving a finished one frees it once.
  it.visit(10,true)
  it.visit(5000,false)
  assert.deepEqual([log.built,log.freed,group.children.length],[1,1,0])
})

test('fast time starts earlier and holds no more rooms than walking pace',()=>{
  let now=0
  const works=new Works(()=>now)
  assert.ok(works.end>works.begin)
  for(let i=0;i<60;i++){now+=16;works.follow({x:i*3,z:0})}
  assert.ok(works.begin>BEGIN+100)
  assert.ok(works.end>works.begin&&works.end-works.begin<=60)
  // A jump is not speed.
  const before=works.begin
  now+=16
  works.follow({x:90000,z:0})
  assert.ok(works.begin<=before)
})

test('a mesh made in steps equals the one made at once',()=>{
  function draw(){
    const batch=new Batch(p=>p)
    for(let i=0;i<9000;i++)batch.box(i%50,i%7*.5,Math.floor(i/50),1,1,1,i)
    return batch
  }
  const whole=new Group(),sliced=new Group()
  draw().finish(whole)
  const steps:Steps<()=>void>=draw().finishing(sliced)
  let n=1
  while(!steps.next().done)n++
  assert.ok(n>10)
  const [a,b]=[whole,sliced].map(g=>{
    const mesh=g.children[0]
    assert.ok(mesh instanceof Mesh)
    return mesh.geometry
  })
  for(const key of ['position','color'])assert.deepEqual(b.getAttribute(key).array,a.getAttribute(key).array)
  assert.deepEqual(b.index?.array,a.index?.array)
  assert.equal(complete((function*(){yield;return 3})()),3)
})

test('a listener hears of each complete model once, however it was finished',()=>{
  const b=bench(),slow=room(b),rushed=room(b),heard:[unknown,number][]=[]
  b.works.built.add(group=>{heard.push([group,group.children.length])})
  slow.it.visit(BEGIN-1,false)
  b.works.run(4)
  assert.equal(heard.length,0)
  while(!slow.it.live)b.works.run(4)
  rushed.it.visit(NEED-1,true)
  assert.deepEqual(heard,[[slow.group,20],[rushed.group,20]])
  slow.it.drop()
  slow.it.visit(NEED-1,true)
  assert.equal(heard.length,3)
})

test('longer work on a finished model is done in steps before it shows, also when it is rushed halfway',()=>{
  const b=bench(),slow=room(b),rushed=room(b),done:unknown[]=[]
  b.works.built.add(function*(group){
    for(let i=0;i<20;i++){b.spend(1);yield}
    done.push(group)
  })
  slow.it.visit(BEGIN-1,false)
  while(!slow.log.built)b.works.run(4)
  assert.equal(slow.it.live,undefined)
  while(!slow.it.live){
    const from=b.now
    b.works.run(4)
    assert.ok(b.now-from<=5)
  }
  assert.deepEqual(done,[slow.group])
  rushed.it.visit(BEGIN-1,false)
  while(!rushed.log.built)b.works.run(1)
  b.works.run(4)
  rushed.it.visit(NEED-1,true)
  assert.deepEqual([done.length,done[1]===rushed.group,!!rushed.it.live],[2,true,true])
})

test('settle skips redundant frames while CPU build steps run without waiting',async()=>{
  const b=bench(),slow=room(b,undefined,200)
  slow.it.visit(NEED-1,true,true)
  let frames=0
  await b.works.settle(()=>{frames++})
  assert.equal(slow.log.built,1)
  assert.ok(slow.it.live)
  assert.equal(frames,1)
})
