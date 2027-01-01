import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,PerspectiveCamera} from 'three'
import {BLOCK,Band,Noise} from '../web/audio/engine/dsp.js'
import {S,VOICE_AT} from '../web/audio/engine/packet.js'
import {Steps,floors} from '../web/audio/engine/people.js'
import {Packer} from '../web/audio/pack.js'
import {Trackbed} from '../web/core/trackbed.js'
import {createArcs,type Runner} from '../web/life/winter/arcs.js'
import {STEAMING,Spells,freeze,frost,iceIn,rime,rimeIn,steamIn,sticky,steaming,temperature} from '../web/render/frost.js'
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
test('A usual winter night has no ice in the air, and one ride in four has a deep frost',()=>{
  for(let hour=0;hour<24;hour++)for(const depth of [0,.1,.2]){
    const air={...winter,hour,spell:{depth}},degrees=temperature(air)
    assert.ok(degrees<-3&&degrees>-13,`${degrees} at ${hour}`)
    assert.ok(iceIn(air)<.01,`${hour} ${depth}`)
    assert.ok(rimeIn(air)<.6)
  }
  let state=3
  const random=()=>(state=state*16807%2147483647)/2147483647,spells=new Spells(random)
  let deep=0
  for(let ride=0;ride<2000;ride++){
    spells.reset()
    const first=spells.now(false)
    assert.equal(spells.now(false),first,'the same for the whole ride')
    deep+=Number(first.depth===1)
  }
  assert.ok(deep>420&&deep<580,String(deep))
})
test('With the real weather the air is as cold as the station reads, until the player chooses another sky',()=>{
  const spells=new Spells(()=>.9)
  let outside:number|undefined
  spells.outside=()=>outside
  assert.equal(spells.now(true).degrees,undefined,'the station has not told yet')
  outside=-21
  assert.equal(spells.now(true).degrees,undefined,'nothing changes on the way')
  spells.reset()
  assert.equal(temperature({...winter,hour:13,spell:spells.now(true)}),-21)
  outside=-4
  assert.equal(spells.now(true).degrees,-21)
  assert.equal(spells.now(false).degrees,undefined)
})
test('A few chimneys steam in a hard frost, fewer in a mild one and none above five degrees of it',()=>{
  const share=(degrees:number)=>steamIn({...winter,hour:9,spell:{depth:1,degrees}})
  for(const mild of [-5,-3,4])assert.equal(share(mild),0)
  assert.ok(share(-12)>.07&&share(-12)<.15,String(share(-12)))
  assert.ok(share(-25)>=.2&&share(-25)<=.25&&share(-25)===STEAMING,String(share(-25)))
  for(let degrees=-30;degrees<0;degrees+=.1){
    const step=share(degrees)-share(degrees+.1)
    assert.ok(step>=0&&step<.003,`${degrees} ${step}`)
  }
  assert.equal(steamIn({...winter,hour:9,weather:'snow',spell:{depth:1,degrees:-25}}),0)
})
test('Nothing freezes in a tunnel',()=>{
  freeze({...winter,hour:3,below:1})
  assert.deepEqual([frost.value,rime.value,steaming.value],[0,0,0])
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

/** A track with a crossing every 40 m, and a tram at the same place in the world that passes them. */
const crossed=new Trackbed('test',Array.from({length:500},(_,i)=>({s:i*40+20,kind:'crossing' as const})))
const plain=new Trackbed('test'),still={add(){}} as unknown as Parameters<typeof createArcs>[0]['puffs']
/** `trams` arcs of ten minutes: what is heard, and the light in each frame. */
function minutes(groups:readonly Group[],{hour=5,speed=10,bed=crossed,minutes=10,alone=false}:{hour?:number;speed?:number;bed?:Trackbed;minutes?:number;/** The same trams all the time, and not others at each crossing. */alone?:boolean}={}){
  let state=5
  const heard:number[]=[],watts:number[]=[],lamps:(readonly [number,number,number])[]=[],camera=new PerspectiveCamera()
  const arcs=createArcs({puffs:still,bed:()=>bed,happen:(_,at)=>heard.push(Math.hypot(at.x,at.z))},()=>(state=state*16807%2147483647)/2147483647)
  for(const group of groups)group.updateMatrixWorld(true)
  for(let n=0;n<minutes*3600;n++){
    arcs.update(n/60,1/60,hour,camera,groups.map((group,i):Runner=>({uid:alone?i:i+'/'+Math.floor(n/60*speed/40),train:{group},key:'test',s:n/60*speed%2e4,speed})))
    watts.push(arcs.lamps.reduce((sum,lamp)=>sum+lamp[4],0))
    lamps.push(...arcs.lamps.map(([x,y,z])=>[x,y,z] as const))
  }
  arcs.dispose()
  return {heard,watts,lamps}
}
/** A flash is a rise after a fall. */
const flashes=(watts:readonly number[])=>watts.flatMap((now,n)=>n>1&&now>watts[n-1]!&&watts[n-1]!<=watts[n-2]!?[n]:[])
const tram=(x:number,z:number)=>{
  const group=new Group()
  group.position.set(x,0,z)
  return group
}

test('An arc needs a crossing under a frosty wire, and lights the street only on the first trams of the morning',()=>{
  const group=tram(30,0),shoe=new Group()
  shoe.userData.shoe=2
  shoe.userData.height=5.6
  group.add(shoe)
  freeze({season:'winter',weather:'clear',hour:5})
  const morning=minutes([group]),evening=minutes([group],{hour:23}),places=6000/40
  assert.ok(morning.lamps.length>20)
  for(const [x,y,z] of morning.lamps)assert.ok(Math.hypot(x-30,y-5.3,z-2)<.01,'where the shoe is')
  assert.ok(morning.heard.length>evening.heard.length*2)
  assert.ok(evening.heard.length>places*.03&&evening.heard.length<places*.12,`${evening.heard.length} of ${places}`)
  assert.equal(evening.lamps.length,0,'a spark in the evening lights nothing')
  assert.equal(minutes([group],{bed:plain}).heard.length,0,'nor does a wire without a crossing')
  assert.equal(minutes([group],{speed:0}).heard.length,0,'the shoe rests')
  // They are rare: at most five for one tram from end to end of the longest line.
  const one=minutes([group],{alone:true,speed:15.5}).heard.length
  assert.ok(one>1&&one<=5,`${one}`)
  freeze({season:'winter',weather:'snow',hour:5})
  assert.equal(minutes([group]).heard.length,0,'milder air keeps the wire clean')
})

test('One hears no arc from afar that is not in the picture',()=>{
  freeze({season:'winter',weather:'clear',hour:5})
  const heard=(z:number)=>minutes([tram(0,z)]).heard.length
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

test('Arcs that light the street stay rare, however many trams there are, and flicker while they burn',()=>{
  freeze({season:'winter',weather:'clear',hour:3})
  const {watts}=minutes(Array.from({length:40},(_,i)=>tram(i*6,10))),found=watts.flatMap((now,n)=>n&&now>0&&!watts[n-1]?[n]:[])
  assert.ok(found.length>20,String(found.length))
  for(const [k,n] of found.entries())assert.ok((found[k+1]??Infinity)-n>=60,`two arcs after ${n/60} s`)
  assert.ok(flashes(watts).length>found.length*2,'their light flickers')
})

test('Falling snow sticks together near zero and comes fine and dry in deep frost',()=>{
  const at=(degrees:number)=>{freeze({season:'winter',weather:'snow',hour:12,spell:{depth:0,degrees}});return sticky.value}
  assert.equal(at(1),1)
  assert.equal(at(-12),0)
  assert(at(-3)>at(-7))
})
