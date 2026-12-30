import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BLOCK,Band,Noise,db} from '../web/audio/engine/dsp.js'
import {Driver} from '../web/audio/engine/driver.js'
import {Engine} from '../web/audio/engine/engine.js'
import {Crowd} from '../web/audio/engine/people.js'
import {Road,wheels} from '../web/audio/engine/road.js'
import {Tram,machines} from '../web/audio/engine/tram.js'
import {Packer,ownTram} from '../web/audio/pack.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import {createEars,type Hearing} from '../web/scene/ears/index.js'
import {createRush,type Hull} from '../web/scene/ears/rush.js'
import {bend,createRoofs,Survey,type Bend} from '../web/scene/ears/survey.js'

const RATE=48000,HZ=30
function hear(seconds:number,at:(t:number)=>SoundFrame){
  const engine=new Engine(RATE,true),packer=new Packer(10),n=Math.floor(seconds*RATE/BLOCK),left=new Float32Array(n*BLOCK),right=new Float32Array(n*BLOCK)
  let steps=0
  for(let b=0;b<n;b++){
    if(b*BLOCK/RATE>=steps/HZ){const t=steps++/HZ;engine.take(packer.pack({dt:1/HZ,time:t,...at(t)}))}
    engine.render()
    left.set(engine.left,b*BLOCK)
    right.set(engine.right,b*BLOCK)
  }
  return {left,right}
}
const level=(x:Float32Array,a=0,b=x.length/RATE)=>10*Math.log10(x.subarray(a*RATE,b*RATE).reduce((sum,v)=>sum+v*v,0)/((b-a)*RATE)+1e-14)
const above=(x:Float32Array,hz:number)=>{const band=new Band(RATE,hz,.7);return x.map(v=>band.high(v))}
const below=(x:Float32Array,hz:number)=>{const band=new Band(RATE,hz,.7);return x.map(v=>band.low(v))}
/** What one source says for so many seconds. */
function alone(seconds:number,render:()=>Float32Array){
  const n=Math.floor(seconds*RATE/BLOCK),out=new Float32Array(n*BLOCK)
  for(let b=0;b<n;b++)out.set(render(),b*BLOCK)
  return out
}
/** Samples that jump twelve times as far as the 5 ms around them usually do. */
function ticks(x:Float32Array){
  let found=0
  for(let a=0;a+240<x.length;a+=240){
    const steps=Float32Array.from({length:239},(_,i)=>Math.abs(x[a+i+1]!-x[a+i]!)).sort()
    if(steps[238]!>Math.max(.003,12*steps[215]!))found++
  }
  return found
}

/** Houses 20 m high wherever `solid` says so. */
function town(solid:(x:number,z:number)=>boolean){
  const skyline=new Float32Array(48*48)
  for(let k=0;k<48;k++)for(let i=0;i<48;i++)skyline[k*48+i]=solid(i*4+2,k*4+2)?20:-99
  return new Map([['0_0',{tile:{x:0,z:0},house:{userData:{skyline}}}]]) as unknown as Parameters<typeof createRoofs>[0]
}
/** A street to the north of the ears, and another one that crosses it 40 m ahead. */
const crossing=town((x,z)=>Math.abs(x-96)>8&&Math.abs(z-60)>8)

test('a sound behind a house comes round its corner, softer the farther the way round is',()=>{
  const roofs=createRoofs(crossing),eye={x:96,y:1.7,z:100},survey=new Survey(roofs)
  survey.look(eye,undefined,1)
  const way=(x:number,z:number)=>{const out:Bend={gain:.17,cut:720,bent:false,wx:0,wz:0};bend(roofs,eye,survey.gaps,x,1,z,out);return out}
  const near=way(120,60),far=way(170,60)
  for(const out of [near,far]){
    assert.ok(out.bent)
    // The corner is ahead, and the source is to the right.
    assert.ok(out.wz< -.85,`${out.wx} ${out.wz}`)
    assert.ok(out.gain>.17&&out.gain<.7&&out.cut<5200,`${out.gain} ${out.cut}`)
  }
  assert.ok(near.gain>=far.gain&&near.cut>far.cut)
  // Nothing leads into a closed yard.
  const shut=createRoofs(town((x,z)=>Math.abs(x-96)>8&&!(Math.abs(x-140)<6&&Math.abs(z-100)<6)))
  const yard:Bend={gain:.17,cut:720,bent:false,wx:0,wz:0}
  bend(shut,eye,survey.gaps,140,1,100,yard)
  assert.deepEqual(yard,{gain:.17,cut:720,bent:false,wx:0,wz:0})
})
/** The ears at a place in that town, looking north. */
function ears(eye:readonly [number,number,number],active:Parameters<typeof createRoofs>[0]=new Map()){
  const life={roadUsers:[] as object[],people:[] as object[],wildlife:{visible:[]}}
  const {listen}=createEars({city:{active,horizon:null,ground:{tiles:new Map,surface:()=>({kind:'setts',y:0})}},fleet:{visible:[],player:null},life,stops:[],fronts:undefined} as unknown as Parameters<typeof createEars>[0])
  const elements=[1,0,0,0,0,1,0,0,0,0,1,0,...eye,1]
  return {life,hear:(more:Partial<Hearing>={})=>listen({game:{walking:true,clock:43200},camera:{matrixWorld:{elements}},dt:1/HZ,view:'walk',doors:0,hour:12,season:'summer',weather:'clouds',
    fall:0,density:0,watery:0,below:0,hall:false,...more} as unknown as Hearing)}
}
test('a car that comes out of a side street moves from the corner to where one sees it, without a jump',()=>{
  const {life,hear}=ears([96,1.7,100],crossing),car={id:3,kind:'car',type:'car',x:165,y:0,z:60,yaw:0,speed:9}
  life.roadUsers=[car]
  let last:number|undefined,first=0,most=0
  for(let i=0;i<260;i++){
    car.x=165-i*.3
    const sound=hear().placed?.find(({kind})=>kind==='road')
    assert.ok(sound)
    // It keeps its distance, or its pitch would bend.
    assert.ok(Math.abs(Math.hypot(sound.x,sound.z)-Math.hypot(car.x-96,40))<.01)
    const turned=Math.atan2(sound.x,sound.z)
    if(i===20)first=turned
    if(last!==undefined&&i>20)most=Math.max(most,Math.abs(turned-last))
    last=turned
  }
  assert.ok(first<.6,`${first}, and the car is at ${Math.atan2(63,40)}`)
  assert.ok(most<.12,`${most}`)
  assert.ok(Math.abs(last!-Math.atan2(car.x-96,40))<.05)
})
test('many who wait together murmur, few do not, and those who walk past do not count',()=>{
  const group=(n:number,speed:number)=>{
    const {life,hear}=ears([96,1.7,100])
    life.people=Array.from({length:n},(_,i)=>({id:20+i,x:104+i%3,y:0,z:92+Math.floor(i/3),yaw:0,speed,pose:'stand'}))
    let crowd:Placed|undefined
    for(let i=0;i<150;i++){const found=hear().placed?.find(({kind})=>kind==='crowd');crowd=found&&{...found}}
    return crowd
  }
  assert.equal(group(3,0),undefined)
  assert.equal(group(8,1.3),undefined)
  const some=group(5,0),many=group(12,0)
  assert.ok(some&&many&&many.amount!>some.amount!)
  assert.ok(some.x>6&&some.x<11)
})
test('under a bridge the street answers more, and afterwards as before',()=>{
  const survey=new Survey(createRoofs(town(()=>false)))
  survey.look({x:96,y:1.7,z:96},undefined,1)
  const open={...survey.room}
  survey.cover(1)
  assert.ok(survey.room.echo>open.echo*3&&survey.room.tail>open.tail)
  survey.cover(0)
  assert.equal(survey.room.echo,open.echo)
  assert.equal(survey.room.tail,open.tail)
})

const room=(gap:number|undefined,more:Partial<NonNullable<SoundFrame['room']>>={}):SoundFrame['room']=>
  ({tail:gap?1.4:.2,echo:gap?.12:.01,dull:4800,wide:gap?2*gap:60,leaves:0,walls:gap?[1,0,gap,.8,-1,0,gap,.8]:[],...more})
test('from the cab one hears the street: houses close by, a square and a tunnel',()=>{
  const cab=(shape:SoundFrame['room'])=>hear(4,()=>({view:'cab',speed:10,room:shape})).left.subarray(RATE)
  const open=level(cab(room(undefined))),lane=level(cab(room(5))),tunnel=level(cab(room(2.6,{tail:2,echo:.3,dull:2700,wide:5.2})))
  assert.ok(lane>open+.8&&lane<open+4,`lane ${lane-open}`)
  assert.ok(tunnel>lane+1.2&&tunnel<open+9,`tunnel ${tunnel-open}`)
})
test('a wall that passes the window is heard on its own side, and nothing ticks',()=>{
  const {left,right}=hear(6,t=>({view:'cab',speed:11,room:room(undefined,{walls:t%2<1?[]:[1,0,3,.8]})}))
  const side=(a:number)=>level(right,a+.3,a+.9)-level(left,a+.3,a+.9)
  assert.ok(side(3)>side(2)+.4,`${side(3)} ${side(2)}`)
  assert.ok(ticks(right)<3)
})

function rolls(type:typeof wheels[number],how:Partial<Road['trip']>){
  const road=new Road(RATE,new Noise(11))
  Object.assign(road.trip,{type:wheels.indexOf(type),speed:11,seed:1,...how})
  road.reset()
  return alone(4,()=>road.render()).subarray(RATE)
}
test('a tyre tells a wet road, setts, snow and studs from a dry one',()=>{
  const dry=rolls('car',{}),wet=rolls('car',{wet:1}),snow=rolls('car',{snow:1}),studs=rolls('car',{studs:1}),setts=rolls('car',{setts:.3})
  const high=(x:Float32Array)=>level(above(x,3000)),low=(x:Float32Array)=>level(below(x,900))
  assert.ok(high(wet)>high(dry)+5,`wet ${high(wet)-high(dry)}`)
  assert.ok(high(studs)>high(dry)+4&&high(studs)<high(dry)+14,`studs ${high(studs)-high(dry)}`)
  assert.ok(Math.abs(low(studs)-low(dry))<1.5)
  assert.ok(high(snow)<high(dry)-3,`snow ${high(snow)-high(dry)}`)
  assert.ok(low(setts)>low(dry)+2,`setts ${low(setts)-low(dry)}`)
  // On packed snow studs find nothing to rattle on.
  assert.ok(high(rolls('car',{snow:1,studs:1}))<high(studs)-4)
  for(const x of [wet,snow,studs])assert.ok(ticks(x)<6,`${ticks(x)}`)
})
test('the street stays wet after the rain for tyres, and dry when nobody has told',()=>{
  const packer=new Packer(10),pass=(more:SoundFrame)=>level(above(hear(3,()=>({view:'walk',placed:[{id:1,kind:'road',type:'car',x:2,y:-1,z:4,gain:1,cut:2e4,speed:11,seed:1}],...more})).left,3000),1)
  assert.ok(packer.pack({}).every(Number.isFinite))
  assert.ok(pass({wet:1})>pass({})+4)
})

function tram(stock:typeof machines[number],how:Partial<Tram['motion']>,seconds=3,drive?:(t:number,m:Tram['motion'])=>void){
  const car=new Tram(RATE,new Noise(5)),all=new Float32Array(BLOCK)
  Object.assign(car.motion,{type:machines.indexOf(stock),...how})
  let t=0
  return alone(seconds,()=>{
    drive?.(t+=BLOCK/RATE,car.motion)
    all.fill(0)
    for(const part of car.render())for(let i=0;i<BLOCK;i++)all[i]!+=part[i]!
    return all
  })
}
test('sand hisses under the front wheels for as long as it falls, and wheels that slip judder',()=>{
  const x=tram('x54',{speed:5,indoor:true},6,(t,m)=>{m.sand=t>2&&t<4?1:0}),high=above(x,3000)
  assert.ok(level(high,2.3,3.8)>level(high,.5,1.8)+5,`${level(high,2.3,3.8)-level(high,.5,1.8)}`)
  assert.ok(level(high,4.8,5.8)<level(high,.5,1.8)+2)
  assert.ok(level(tram('x54',{speed:3,slip:1}),1)>level(tram('x54',{speed:3}),1)+3)
  assert.ok(ticks(x)<3)
})
/** Moments of 5 ms above 2 kHz that stand far out of the half second around them. */
function clicks(x:Float32Array){
  const high=above(x,2000),n=RATE*.005,loud=Array.from({length:Math.floor(high.length/n)},(_,i)=>level(high.subarray(i*n,i*n+n),0,n/RATE))
  let found=0,rest=0
  for(let i=50;i<loud.length-50;i++){
    if(rest-->0||loud[i]!<=loud.slice(i-50,i+50).sort((a,b)=>a-b)[50]!+7)continue
    found++
    rest=40
  }
  return found
}
test('an old tram climbs through its contactors, and a new one does not',()=>{
  const starts=(stock:typeof machines[number])=>{
    const car=new Tram(RATE,new Noise(5))
    Object.assign(car.motion,{type:machines.indexOf(stock),indoor:true,power:1})
    let t=0
    // They hang in the body, behind the driver.
    return clicks(alone(9,()=>{car.motion.speed=Math.max(0,(t+=BLOCK/RATE)-1)*.9;return car.render()[3]!}))
  }
  assert.ok(starts('valmet')>starts('x54')+3,`${starts('valmet')} ${starts('x54')}`)
})
test('who drives moves a sleeve, breathes while the tram stands, and the seat does not creak at every joint',()=>{
  const drive=(seconds:number,speed:number,on?:(t:number,d:Driver)=>void)=>{
    const driver=new Driver(RATE,new Noise(9))
    let t=0
    return alone(seconds,()=>{on?.(t+=BLOCK/RATE,driver);const out=new Float32Array(BLOCK);driver.run(out,speed);return out})
  }
  const breath=drive(7,0),loudest=(x:Float32Array)=>x.reduce((top,v)=>Math.max(top,Math.abs(v)),0),moving=drive(7,10)
  assert.ok(level(breath)>level(moving)+20)
  assert.ok(level(breath)<20*Math.log10(db(56)),`${level(breath)}`)
  let moved=false
  const arm=drive(7,10,(t,d)=>{if(t>3&&!moved){moved=true;d.move()}})
  assert.ok(level(arm,3,3.3)>level(arm,1,2.9)+20)
  // A joint every second for a minute, all alike.
  let next=0
  const joints=drive(60,10,(t,d)=>{if(t>=next){next+=1;d.jolt(.2)}})
  assert.ok(loudest(joints)<db(80),`${loudest(joints)}`)
  let creaks=0
  for(let s=0;s<60;s++)if(level(joints,s,s+1)>20*Math.log10(db(48)))creaks++
  assert.ok(creaks<=8,`${creaks}`)
})
test('a crowd is one murmur, louder when there are more, and never ticks',()=>{
  const murmur=(share:number)=>{const crowd=new Crowd(RATE,new Noise(4));crowd.reset();return alone(12,()=>crowd.render(5,share))}
  const few=murmur(.2),many=murmur(1)
  assert.ok(level(many)>level(few)+1.5,`${level(many)-level(few)}`)
  assert.ok(ticks(many)<4)
})
test('whatever goes through the one entry of the echo is answered by the street, and by a park hardly',()=>{
  const answered=(shape:SoundFrame['room'])=>{
    const engine=new Engine(RATE,true),packer=new Packer(10),bang=new Float32Array(BLOCK).map((_,i)=>.5*Math.sin(Math.PI*i/BLOCK))
    let sum=0
    for(let b=0;b<900;b++){
      if(b%12===0)engine.take(packer.pack({view:'walk',dt:1/HZ,placed:[],room:shape}))
      if(b===500)engine.answer(bang,4)
      engine.render()
      if(b>505)for(const v of engine.left)sum+=v*v
    }
    return 10*Math.log10(sum+1e-14)
  }
  const [street,park]=[room(7),room(undefined)].map(answered)
  assert.ok(street!>park!+6,`${street} ${park}`)
})
test('a full street in every weather stays below full scale on a computer as well',()=>{
  for(const view of ['cab','saloon','walk'] as const){
    const engine=new Engine(RATE,false),packer=new Packer(16)
    let peak=0
    for(let b=0;b<2*RATE/BLOCK;b++){
      if(b%12===0)engine.take(packer.pack({view,dt:1/HZ,weather:'rain',fall:1,wet:1,doors:view==='saloon'?1:0,speed:11,room:room(3),
        placed:[...ownTram({view,speed:11,traction:1,distance:2}).map(part=>({...part,sand:1,slip:1})),
          {id:50,kind:'crowd',x:5,y:0,z:3,gain:1,cut:2e4,amount:1},{id:51,kind:'road',type:'bus',x:-3,y:0,z:4,gain:1,cut:2e4,speed:12,amount:1,setts:.3}]}))
      engine.render()
      for(const ear of [engine.left,engine.right,...engine.straight])for(const v of ear){assert.ok(Number.isFinite(v));peak=Math.max(peak,Math.abs(v))}
    }
    assert.ok(peak<1,`${view} ${peak}`)
  }
})

/** What rushes past somebody who drives north along x = 0, for so many metres. */
function drives(speed:number,metres:number,posts:readonly {x:number;z:number;r:number}[],hull?:(t:number)=>Hull){
  const pushes:{strong:number;z:number;long:number;pace:number;side:number}[]=[]
  let z=0
  const rush=createRush(new Map,(_,at,strong,{long=0,pace=0}={})=>pushes.push({strong,z,long,pace,side:Math.sign(at.x)}),()=>posts.map(p=>({...p,y:0,top:4})))
  for(let i=0;z>-metres;i++)rush.step({x:0,y:2.3,z:z-=speed/HZ},0,-1,hull?[hull(i/HZ)]:[],1/HZ)
  return pushes
}
test('each mast pushes once as it passes, a shelter deeper and harder, and what is far or slow not at all',()=>{
  const masts=[{x:2.4,z:-30,r:.15},{x:-2.4,z:-60,r:.15}],shelter={x:3.4,z:-90,r:1.6}
  const [first,second,wide,...rest]=drives(11,120,[...masts,shelter,{x:9,z:-45,r:.15}])
  assert.equal(rest.length,0)
  assert.ok(first&&second&&wide)
  for(const [push,at] of [[first,-30],[second,-60],[wide,-90]] as const)assert.ok(Math.abs(push.z-at)<.5,`${push.z}`)
  assert.equal(first.side,1)
  assert.equal(second.side,-1)
  assert.ok(wide.strong>1.15*first.strong&&wide.pace<.5*first.pace)
  assert.ok(drives(14,40,masts)[0]!.strong>first.strong)
  assert.equal(drives(2,40,masts).length,0)
})
test('an oncoming tram pushes for as long as it needs to pass, and one that waits for less',()=>{
  const tram=(v:number)=>drives(11,150,[],t=>({id:'b',x:-3,y:2,z:-120+v*t,tx:0,tz:1,half:14,wide:1.2,big:1}))
  const [meets]=tram(11),[waits]=tram(0)
  assert.equal(tram(11).length,1)
  assert.ok(meets&&waits&&meets.side===-1||meets&&waits)
  assert.ok(Math.abs(meets!.long-28/22)<.1,`${meets!.long}`)
  assert.ok(meets!.strong>1.5*waits!.strong)
  // Something that crosses ahead is not beside the window.
  assert.equal(drives(11,150,[],()=>({id:'c',x:-3,y:2,z:-60,tx:1,tz:0,half:6,wide:1.2,big:1})).length,0)
})
test('breath and the hush of a night at a red light, and never while the tram drives',()=>{
  const cab=(hour:number,speed:number,doors=0)=>hear(16,()=>({view:'cab',hour,speed,doors,wet:0}))
  const quiet=level(cab(23,0).left,10,16),day=level(cab(13,0).left,10,16)
  assert.ok(quiet<day-2,`${quiet} ${day}`)
  const breath=(speed:number,hush:number)=>{const driver=new Driver(RATE,new Noise(9));return level(alone(9,()=>{const out=new Float32Array(BLOCK);driver.run(out,speed,hush);return out}))}
  assert.ok(breath(0,1)>breath(0,0)+10)
  assert.equal(Math.round(breath(4,1)),Math.round(breath(4,0)))
  assert.ok(breath(4,1)<breath(0,1)-25,`${breath(4,1)} ${breath(0,1)}`)
})
test('a bicycle squeals once as it brakes, a stick taps with every other step, and a suitcase rattles on setts',()=>{
  const {life,hear}=ears([96,1.7,100]),types=(list:readonly Placed[]|undefined)=>(list??[]).map(({id,type})=>type+':'+id)
  const bike={id:3,kind:'cycle',x:100,y:0,z:92,yaw:0,speed:5,braking:false},old={id:40,x:98,y:0,z:97,yaw:0,speed:.9,pose:'walk',aid:'stick'}
  life.roadUsers=[bike]
  life.people=[old]
  const squeals=new Set<string>(),taps=new Set<string>()
  for(let i=0;i<300;i++){
    bike.braking=i>30&&i%40<20
    for(const one of types(hear().placed))if(one.startsWith('brake'))squeals.add(one);else if(one.startsWith('stick'))taps.add(one)
  }
  assert.equal(squeals.size,1)
  // Ten seconds at .9 m/s are twelve steps.
  assert.ok(taps.size>=5&&taps.size<=7,`${taps.size}`)
  assert.ok(level(below(rolls('case',{speed:1.4,setts:.3}),4000))>level(below(rolls('case',{speed:1.4}),4000))+6)
})
