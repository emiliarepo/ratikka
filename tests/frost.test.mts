import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,LOD,Mesh,PerspectiveCamera,Vector3} from 'three'
import {float} from 'three/tsl'
import {crackle} from '../web/audio/antics.js'
import {BLOCK,Band,Noise} from '../web/audio/engine/dsp.js'
import {S,VOICE_AT} from '../web/audio/engine/packet.js'
import {Steps,floors} from '../web/audio/engine/people.js'
import {Packer} from '../web/audio/pack.js'
import {createArcs,type Runner} from '../web/life/winter/arcs.js'
import {createPillars} from '../web/render/optics/pillars.js'
import {freeze,frost,iceIn,rime,rimeIn,temperature} from '../web/render/frost.js'
import {SIDE,grow} from '../web/vehicles/saloon/flowers.js'

const winter={season:'winter',weather:'clear'} as const
test('Only a clear and still winter night is cold enough for ice in the air',()=>{
  assert.ok(iceIn({...winter,hour:22})>.8)
  assert.ok(iceIn({...winter,hour:9})>.99)
  assert.ok(iceIn({...winter,hour:14})<.01)
  for(let hour=0;hour<24;hour++){
    for(const weather of ['snow','overcast','rain','clouds','mist'] as const)assert.equal(iceIn({season:'winter',weather,hour}),0,`${weather} ${hour}`)
    for(const season of ['spring','summer','autumn'] as const)assert.equal(rimeIn({season,weather:'clear',hour}),0,`${season} ${hour}`)
    assert.ok(rimeIn({...winter,hour})>=iceIn({...winter,hour}))
  }
})
test('The night gets colder until the sun is up',()=>{
  const at=(hour:number)=>temperature({...winter,hour})
  for(const [early,late] of [[16,19],[19,23],[23,3],[3,8]] as const)assert.ok(at(early)>at(late),`${early} ${late}`)
  assert.ok(at(13)>at(9)+5)
})
test('Nothing freezes in a tunnel',()=>{
  freeze({...winter,hour:3,below:1})
  assert.deepEqual([frost.value,rime.value],[0,0])
})

/** Energy of a pair of steps on snow between the pitches of a squeak, and in all. */
function stepped(cold:number){
  const rate=48000,steps=new Steps(rate,new Noise(5)),band=new Band(rate,1850,1.6)
  let squeak=0,all=0
  for(let foot=0;foot<12;foot++){
    steps.land(floors.indexOf('snow'),0,1,0,cold)
    for(let b=0;b<.5*rate/BLOCK;b++)for(const v of steps.render(floors.indexOf('snow'),1)){
      assert.ok(Number.isFinite(v))
      squeak+=band.run(v)**2
      all+=v*v
    }
  }
  return {squeak,all}
}
test('Snow squeaks under a shoe in hard frost, and crunches when it is mild',()=>{
  const mild=stepped(0),hard=stepped(1)
  assert.ok(hard.squeak>mild.squeak*2,`${hard.squeak/mild.squeak}`)
  assert.ok(hard.all<mild.all*4,'but it is no louder than a shoe can be')
})
test('A far tram carries through still, cold air, and one close by sounds as always',()=>{
  const gain=(z:number,cold:number)=>new Packer(4).pack({view:'walk',cold,placed:[{id:1,kind:'road',type:'car',x:0,y:0,z,gain:1,cut:2e4,speed:9}]})[VOICE_AT+S.gain]
  assert.equal(gain(8,1),1)
  assert.equal(gain(240,0),1)
  assert.ok(gain(240,1)>1.8)
})
test('The crackle of an arc comes later and duller the further away it is',()=>{
  const first=(metres:number)=>crackle(metres,.2,()=>.5).reduce((soon,hit)=>Math.min(soon,hit.delay??0),9),loud=(metres:number)=>crackle(metres,.2,()=>.5).reduce((sum,hit)=>sum+hit.level,0)
  assert.ok(Math.abs(first(331)-1)<.01)
  assert.ok(loud(5)>loud(300)*8)
})

test('A moving tram strikes arcs on a white wire, where its shoe is, and they light the street',()=>{
  const heard:number[]=[],puffs={add(){}} as unknown as Parameters<typeof createArcs>[0]['puffs'],group=new Group(),shoe=new Group()
  shoe.userData.shoe=2
  shoe.userData.height=5.6
  group.add(shoe)
  group.position.set(30,4,0)
  const runner=(speed:number):Runner[]=>[{uid:1,train:{group},speed}],camera=new PerspectiveCamera()
  const ride=(weather:'clear'|'snow',speed:number)=>{
    let lit=0,state=5
    const arcs=createArcs({puffs,crackle:metres=>heard.push(metres)},()=>(state=state*16807%2147483647)/2147483647)
    freeze({season:'winter',weather,hour:3})
    heard.length=0
    for(let n=0;n<6000;n++){
      group.updateMatrixWorld(true)
      arcs.update(n/60,1/60,camera,runner(speed))
      for(const [x,y,z] of arcs.lamps){
        lit++
        assert.ok(Math.hypot(x-30,y-9.3,z-2)<.01)
      }
      assert.equal(arcs.mesh.visible,arcs.mesh.geometry.getAttribute('arc')!==undefined&&(arcs.mesh.geometry as unknown as {instanceCount:number}).instanceCount>0)
    }
    arcs.dispose()
    return lit
  }
  assert.ok(ride('clear',10)>20)
  assert.ok(heard.length>3&&heard.every(metres=>Math.abs(metres-30)<1))
  assert.equal(ride('clear',0),0,'the shoe rests')
  assert.equal(ride('snow',10),0,'milder air keeps the wire clean')
})

test('One hears no arc from afar that is not in the picture',()=>{
  const puffs={add(){}} as unknown as Parameters<typeof createArcs>[0]['puffs'],camera=new PerspectiveCamera(),group=new Group()
  const heard=(z:number)=>{
    let state=5,count=0
    const arcs=createArcs({puffs,crackle(){count++}},()=>(state=state*16807%2147483647)/2147483647)
    group.position.set(0,0,z)
    group.updateMatrixWorld(true)
    for(let n=0;n<6000;n++)arcs.update(n/60,1/60,camera,[{uid:1,train:{group},speed:10}])
    arcs.dispose()
    return count
  }
  freeze({season:'winter',weather:'clear',hour:3})
  assert.ok(heard(-120)>3,'ahead')
  assert.equal(heard(120),0,'behind the back')
  assert.ok(heard(20)>3,'just behind, where its light falls on the street')
  assert.equal(heard(-250),0,'far ahead')
})

test('A sheet of ice flowers has thin needles, a film around them, and no seam',()=>{
  const ice=grow(),at=(x:number,y:number,k:number)=>ice[(y*SIDE+x)*2+k]
  let needles=0,film=0,seam=0,inside=0
  for(let i=0;i<ice.length;i+=2){
    needles+=Number(ice[i]>110)
    film+=Number(ice[i+1]>0)
  }
  const share=1/(SIDE*SIDE)
  assert.ok(needles*share>.08&&needles*share<.4,`${needles*share}`)
  assert.ok(film*share>.6,`${film*share}`)
  for(let y=0;y<SIDE;y++){
    seam+=Math.abs(at(SIDE-1,y,1)-at(0,y,1))
    inside+=Math.abs(at(SIDE/2-1,y,1)-at(SIDE/2,y,1))
  }
  assert.ok(seam<inside*2+SIDE,`${seam} ${inside}`)
})

test('Arcs never flash the street more than once in a second, however many trams there are',()=>{
  const puffs={add(){}} as unknown as Parameters<typeof createArcs>[0]['puffs']
  let state=11
  const arcs=createArcs({puffs,crackle(){}},()=>(state=state*16807%2147483647)/2147483647)
  const trams:Runner[]=Array.from({length:12},(_,uid)=>{
    const group=new Group()
    group.position.set(uid*20,0,10)
    group.updateMatrixWorld(true)
    return {uid,train:{group},speed:12,own:true}
  })
  const camera=new PerspectiveCamera()
  freeze({season:'winter',weather:'clear',hour:3})
  const watts:number[]=[]
  for(let n=0;n<60*60;n++){
    arcs.update(n/60,1/60,camera,trams)
    watts.push(arcs.lamps.reduce((sum,lamp)=>sum+lamp[4],0))
  }
  arcs.dispose()
  // A flash is a rise after a fall.
  const flashes=watts.flatMap((now,n)=>n>1&&now>watts[n-1]!&&watts[n-1]!<=watts[n-2]!?[n]:[])
  assert.ok(flashes.length>20)
  // One is as much as an arc may add to what passes a window on a bridge anyway.
  for(const [k,n] of flashes.entries())assert.ok((flashes[k+1]??Infinity)-n>=60,`two flashes after ${n/60} s`)
})

test('A camera draws every pillar in its picture, and leaves out most of those behind it',()=>{
  const pillars=createPillars(float(0)),ring=pillars.ring(),lamps:Vector3[]=[]
  for(let i=0;i<6000;i++){
    const turn=i*2.399963,far=60+3300*Math.sqrt(i/6000)
    lamps.push(new Vector3(100+Math.sin(turn)*far,8,-200+Math.cos(turn)*far))
  }
  ring.begin(100,-200)
  for(const {x,y,z} of lamps)ring.add(x,y,z,50,1,.8,.6)
  ring.end()
  const fan=pillars.group.children.find(o=>o instanceof LOD)
  assert.ok(fan)
  let shares=0
  const views=[[0,0,52],[1.3,.1,52],[2.9,-.35,70],[-2.2,.5,60],[-.7,0,90]]
  for(const [turn,tilt,fov] of views){
    // The eye has gone on since the lamps were sorted.
    const camera=new PerspectiveCamera(fov,16/9,.1,9000)
    camera.position.set(133,3,-233)
    camera.rotation.set(tilt,turn,.05,'YXZ')
    camera.updateMatrixWorld()
    fan.update(camera)
    const drawn=new Set<string>()
    let count=0
    pillars.group.traverse(o=>{
      if(!(o instanceof Mesh)||!o.visible)return
      const at=o.geometry.getAttribute('lampHead'),n=o.geometry.instanceCount
      count+=n
      for(let i=0;i<n;i++)drawn.add(Math.round(at.getX(i)*8)+','+Math.round(at.getZ(i)*8))
    })
    shares+=count/lamps.length
    for(const lamp of lamps)for(const up of [0,20,100,300,800]){
      const p=lamp.clone().setY(8+up).applyMatrix4(camera.matrixWorldInverse),ahead=p.z<0
      p.applyMatrix4(camera.projectionMatrix)
      if(ahead&&Math.abs(p.x)<=1&&Math.abs(p.y)<=1)assert.ok(drawn.has(Math.round(Math.fround(lamp.x)*8)+','+Math.round(Math.fround(lamp.z)*8)),`the pillar at ${lamp.x.toFixed()}, ${lamp.z.toFixed()} is missing`)
    }
  }
  assert.ok(shares/views.length<.55,`draws ${shares/views.length} of all pillars`)
  pillars.dispose()
})
