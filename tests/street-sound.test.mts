import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Axles} from '../web/audio/axles.js'
import {Engine} from '../web/audio/engine/engine.js'
import {EVENT,EVENT_AT,NOTCH} from '../web/audio/engine/packet.js'
import {BLOCK,Band,Noise,db} from '../web/audio/engine/dsp.js'
import {Hall,cabin,street} from '../web/audio/engine/room.js'
import {Tram,machines} from '../web/audio/engine/tram.js'
import {Water} from '../web/audio/engine/nature.js'
import {Steps,floors} from '../web/audio/engine/people.js'
import {Weather} from '../web/audio/engine/weather.js'
import {Suspension} from '../web/core/suspension.js'
import {carSpec} from '../web/vehicles/springs.js'
import {Trackbed} from '../web/core/trackbed.js'
import {Packer,ownTram} from '../web/audio/pack.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import {createRoofs,shade,Survey} from '../web/scene/ears/survey.js'
import {awayFrom,createTrams} from '../web/scene/ears/trams.js'
import type {Wheels} from '../web/audio/axles.js'
import type {Route} from '../web/core/route.js'

const RATE=48000,HZ=30
/** Runs the engine as a phone does, and gives both ears. */
function hear(seconds:number,at:(t:number)=>SoundFrame){
  const engine=new Engine(RATE,true),packer=new Packer(10),n=Math.floor(seconds*RATE/128),left=new Float32Array(n*128),right=new Float32Array(n*128)
  let steps=0
  for(let b=0;b<n;b++){
    if(b*128/RATE>=steps/HZ){const t=steps++/HZ;engine.take(packer.pack({dt:1/HZ,time:t,...at(t)}))}
    engine.render()
    left.set(engine.left,b*128)
    right.set(engine.right,b*128)
  }
  return {left,right}
}
const level=(x:Float32Array,a=0,b=x.length/RATE)=>10*Math.log10(x.subarray(a*RATE,b*RATE).reduce((sum,v)=>sum+v*v,0)/((b-a)*RATE)+1e-14)
const car=(x:number,z:number,speed:number):Placed=>({id:1,kind:'road',type:'car',x,y:-1.2,z,gain:1,cut:2e4,speed,seed:3})

test('every vehicle starts, runs and stops without clipping or a broken number',()=>{
  for(const stock of machines){
    const {left}=hear(9,t=>({stock,view:'exterior',distance:5,speed:Math.max(0,Math.min(12,t*3,(8-t)*6)),traction:t<4?1:0,brake:t>6?.9:0,curvature:t>4&&t<6?.03:0,doors:t>8.2?Math.min(1,(t-8.2)*2):0}))
    let peak=0
    for(const v of left){assert.ok(Number.isFinite(v),stock);peak=Math.max(peak,Math.abs(v))}
    assert.ok(peak<1,`${stock} ${peak}`)
    assert.ok(level(left,4,5)>level(left,0,.3)+8,stock)
  }
})
test('the bell, the doors and the joints together stay below full scale on every step',()=>{
  for(const [i,stock] of machines.entries())for(const view of ['cab','saloon','exterior'] as const){
    const hz=i%2?15:60,light=view!=='saloon',engine=new Engine(RATE,light),packer=new Packer(light?10:16)
    let steps=0,rung=0,peak=0,bent=0
    for(let b=0;b<1.5*RATE/128;b++){
      const now=b*128/RATE
      for(;steps/hz<=now;steps++){
        const frame:SoundFrame={stock,view,distance:1.5,dt:1/hz,time:now,speed:9,traction:1,doors:Math.abs(now%2-1)}
        engine.take(packer.pack({...frame,placed:ownTram(frame).map(part=>({...part,knocks:steps%8?undefined:[.15,0]}))}))
        // Nobody can ring it faster.
        if(now>=rung){engine.take(packer.ring(false));rung=now+.28}
      }
      engine.render()
      for(const ear of [engine.left,engine.right,...light?[]:engine.straight])for(const v of ear){peak=Math.max(peak,Math.abs(v));if(Math.abs(v)>.6)bent++}
    }
    assert.ok(peak<(view==='exterior'?.985:.93),`${stock} ${view} ${peak}`)
    // Above .6 the signal is bent. That is for the first moment of a strike right beside the ears.
    assert.ok(bent<1.5*RATE*2*.01,`${stock} ${view} ${bent}`)
  }
})
test('an ordinary joint has a hard edge in the cab and not only a thud',()=>{
  for(const stock of ['x54','valmet'] as const){
    // Half of the welds of line 12 throw a wheel up harder than this, at 30 km/h. Without the edge the band rises by 6 dB.
    const {left}=hear(9,t=>{const frame:SoundFrame={stock,view:'cab',speed:8.3,traction:.15};return {...frame,placed:ownTram(frame).map((part,i)=>({...part,knocks:i||Math.round(t*HZ)%15?undefined:[.028,0]}))}})
    const band=new Band(RATE,950,1.3),edge=left.map(v=>band.run(v)),mean=(from:number,to:number)=>{let sum=0,n=0;for(let t=2;t<8.4;t+=.5,n++)sum+=level(edge,t+from,t+to);return sum/n}
    const rise=mean(0,.03)-mean(.2,.45)
    assert.ok(rise>7,`${stock} ${rise}`)
  }
})
test('whoever waits on the platform hears the doors over the fans on the roof',()=>{
  for(const stock of machines){
    const doors=(t:number)=>t<3?0:t<4.2?(t-3)/1.2:t<6?1:Math.max(0,1-(t-6)/1.2),{left}=hear(8,t=>({stock,view:'exterior',distance:5,speed:0,brake:.9,doors:doors(t)}))
    // A moment is a twentieth of a second. The loudest of a movement stands out from the loudest while nothing moves.
    const loudest=(a:number,b:number)=>Math.max(...Array.from({length:Math.round((b-a)*20)},(_,i)=>level(left,a+i/20,a+(i+1)/20))),still=loudest(1.5,2.9)
    assert.ok(loudest(3,4.2)>still+4,`${stock} opens ${loudest(3,4.2)-still}`)
    assert.ok(loudest(6,7.4)>still+6,`${stock} closes ${loudest(6,7.4)-still}`)
  }
})
test('a place goes on when a tram in it gives way to a car of the same number',()=>{
  const {left}=hear(2,t=>({view:'walk',placed:t<1?undefined:[car(3,4,9)]}))
  assert.ok(level(left,1.5,2)>-60)
})
test('mute is silence at once',()=>{
  const {left,right}=hear(2,t=>({view:'cab',speed:12,traction:1,muted:t>=1}))
  assert.ok(level(left,.5,1)>-60)
  assert.equal(Math.max(...left.subarray(1.2*RATE),...right.subarray(1.2*RATE)),0)
})
test('a passing car comes from one side and leaves on the other',()=>{
  const {left,right}=hear(8,t=>({view:'walk',placed:[car(-44+11*t,4,11)]}))
  assert.ok(level(left,2,3)>level(right,2,3)+3)
  assert.ok(level(right,5,6)>level(left,5,6)+3)
  assert.ok(level(left,3.6,4.4)>level(left,.5,1.3)+8)
})
test('a passing car stands out from the city behind it, and a tram from the car',()=>{
  const {left}=hear(12,t=>({view:'walk',hour:13,city:.9,wind:.25,placed:t<6?[car((t-3)*11,5,11)]:ownTram({view:'exterior',distance:3,speed:t<8?0:11}).map(part=>({...part,x:part.x+(t<8?-60:(t-10)*11)}))}))
  assert.ok(level(left,2.8,3.2)>level(left,.2,.8)+7.5)
  assert.ok(level(left,9.8,10.2)>level(left,2.8,3.2)+2)
})
const x54={bogies:[12.32,5.63,-5.63,-12.32],axle:.9}
test('a joint is met by one bogie after the other, both ways',()=>{
  const bed={visit(from:number,to:number,meet:(knock:{s:number;bend:number})=>void){if(from<100&&to>=100)meet({s:100,bend:.01})}}
  for(const facing of [1,-1] as const){
    const axles=new Axles(),hits:number[]=[]
    for(let i=0;i<600;i++)for(const row of axles.step(x54,80+i*.1,10,facing,bed))for(let j=0;j<row.length;j+=2){
      assert.ok(Math.abs(row[j]-.1)<1e-9)
      hits.push(80+(i-1)*.1+row[j+1]*10)
    }
    // Four bogies with two wheelsets each. The first is 13.2 m ahead of the middle.
    assert.equal(hits.length,8)
    assert.ok(Math.abs(hits[0]-(100-13.22))<.02)
    assert.ok(Math.abs(hits[1]-hits[0]-1.8)<.02)
  }
})
test('the ears meet the same joints as the springs',()=>{
  const bed=new Trackbed('12-0',[{s:140,kind:'points'},{s:171,kind:'crossing'}]),path={run:()=>({curvature:0,grade:0})}
  const car=new Suspension({...carSpec([28],x54.bogies),...x54}),axles=new Axles(),felt:number[]=[],heard:number[]=[]
  for(let i=0;i<900;i++){
    const s=100+i*.3
    car.advance(path,bed,{s,facing:1,speed:9},1/30)
    felt.push(...car.jolts.map(({force})=>force))
    for(const row of axles.step(x54,s,9,1,bed))for(let j=0;j<row.length;j+=2)heard.push(row[j])
  }
  assert.ok(felt.length>60)
  assert.equal(heard.length,felt.length)
  const order=(a:number,b:number)=>a-b
  felt.sort(order)
  for(const [i,force] of heard.sort(order).entries())assert.ok(Math.abs(force-felt[i])<1e-9)
})
/** Houses 20 m high wherever `solid` says so. */
function town(solid:(x:number,z:number)=>boolean){
  const skyline=new Float32Array(48*48)
  for(let k=0;k<48;k++)for(let i=0;i<48;i++)skyline[k*48+i]=solid(i*4+2,k*4+2)?20:-99
  return createRoofs(new Map([['0_0',{tile:{x:0,z:0},house:{userData:{skyline}}}]]))
}
test('a narrow street rings longer and louder than a square, and a park hardly at all',()=>{
  const eye={x:96,y:1.7,z:96}
  const answer=(solid:(x:number,z:number)=>boolean)=>{const s=new Survey(town(solid));s.look(eye,undefined,1);return {...s.room,walls:[...s.room.walls],closed:s.closed}}
  const lane=answer(x=>Math.abs(x-96)>7),square=answer((x,z)=>Math.max(Math.abs(x-96),Math.abs(z-96))>36),park=answer(()=>false)
  assert.ok(lane.tail>1.2&&lane.tail<3)
  assert.ok(lane.echo>1.1*square.echo)
  assert.ok(square.echo>3*park.echo)
  assert.ok(park.tail<.5)
})
test('a wall close by, a street, a square and a tunnel each answer in their own way',()=>{
  const answer=(solid:((x:number,z:number)=>boolean)|undefined)=>{
    const s=new Survey(town(solid??(()=>false)))
    if(solid)s.look({x:96,y:1.7,z:96},undefined,1)
    else s.enclose('tunnel')
    const {tail,echo,dull,wide}=s.room,hall=new Hall(RATE,street,3),x=new Float32Array(1200*128),click=new Float32Array(128)
    for(let b=0;b<1200;b++){
      // The walls get time to find their places.
      click[0]=b===200?1:0
      hall.to(tail,dull,wide)
      hall.run(click)
      x.set(hall.left,b*128)
    }
    const heard=x.subarray(200*128),when=(share:number)=>{
      const all=heard.reduce((sum,v)=>sum+v*v,0)
      let i=0
      for(let sum=0;sum<all*share;i++)sum+=heard[i]**2
      return i/RATE
    }
    return {echo,half:when(.5),end:when(.99)}
  }
  const wall=answer(x=>x>100),lane=answer(x=>Math.abs(x-96)>7),square=answer((x,z)=>Math.max(Math.abs(x-96),Math.abs(z-96))>40),tunnel=answer(undefined)
  // One wall sends a sound back once, and nothing rings after it.
  assert.ok(wall.echo<.15*lane.echo)
  assert.ok(square.half>1.8*lane.half,`${square.half} ${lane.half}`)
  assert.ok(tunnel.half<.6*square.half&&tunnel.end>1.2*lane.end,`${tunnel.half} ${tunnel.end} ${lane.end}`)
})
test('walls that come closer do not tick or bend the pitch',()=>{
  const hall=new Hall(RATE,street,3),n=3*375,x=new Float32Array(n*128),tone=new Float32Array(128)
  for(let b=0;b<n;b++){
    for(let i=0;i<128;i++)tone[i]=.1*Math.sin(2*Math.PI*440*(b*128+i)/RATE)
    hall.to(1.5,5e3,b<n/2?60:14)
    hall.run(tone)
    x.set(hall.left,b*128)
  }
  const first=new Band(RATE,3000,.7),then=new Band(RATE,3000,.7),y=x.map(v=>then.high(first.high(v)))
  assert.ok(level(y,1.4,2)<level(x,1.4,2)-60,`${level(y,1.4,2)} ${level(x,1.4,2)}`)
})
test('the echo stays at its wall while the head turns',()=>{
  const eye={x:96,y:1.7,z:96},s=new Survey(town(x=>x>104))
  s.look(eye,undefined,1)
  const east={x:1,y:0,z:0},north={x:0,y:0,z:-1}
  s.turn(eye,eye,east,north)
  assert.ok(s.room.walls[0]>.95)
  s.turn(eye,eye,north,{x:-1,y:0,z:0})
  assert.ok(s.room.walls[1]< -.95)
})
test('a house in between takes the high notes away',()=>{
  const out={gain:1,cut:2e4},roofs=town((x)=>x>100&&x<120)
  shade(roofs,{x:90,y:1.7,z:96},150,1,96,out)
  assert.ok(out.gain<.2&&out.cut<1000)
  shade(roofs,{x:90,y:1.7,z:96},90,1,150,out)
  assert.deepEqual(out,{gain:1,cut:2e4})
})
test('a sound keeps its place while others come and go',()=>{
  const packer=new Packer(10),quiet=(id:number):Placed=>({...car(id*3,20,3),id})
  packer.pack({view:'walk',dt:1/30,placed:[quiet(1),quiet(2),quiet(3)]})
  const at=packer.held.findIndex(s=>s?.id===2)
  packer.pack({view:'walk',dt:1/30,placed:[quiet(9),quiet(3),quiet(2)]})
  assert.equal(packer.held.findIndex(s=>s?.id===2),at)
  assert.equal(ownTram({view:'cab'}).length,4)
})
/** Samples that jump twelve times as far as the 5 ms around them usually do. */
function ticks(x:Float32Array){
  let found=0
  for(let a=0;a+240<x.length;a+=240){
    const steps=Float32Array.from({length:239},(_,i)=>Math.abs(x[a+i+1]-x[a+i])).sort()
    if(steps[238]>Math.max(.003,12*steps[215]))found++
  }
  return found
}
test('nothing ticks: rain on a cab, a tram that passes, or a view that changes',()=>{
  const wipes=(t:number)=>({at:t%1.65,sweep:1.52})
  assert.ok(ticks(hear(8,t=>({view:'cab',weather:'rain',fall:.8,speed:11,wiper:wipes(t)})).left)<3)
  assert.ok(ticks(hear(6,t=>({view:'walk',placed:ownTram({view:'exterior',distance:1,speed:9}).map(part=>({...part,x:part.x+(t-3)*9}))})).left)<3)
  assert.ok(ticks(hear(6,t=>({view:t%2<1?'cab':'exterior',distance:9,speed:9})).left)<3)
})
test('no two sweeps of the wiper are alike',()=>{
  const weather=new Weather(RATE,new Noise(3)),left=new Float32Array(128),right=new Float32Array(128),every=.75*RATE/128
  const sweeps=Array.from({length:12},()=>{
    let sum=0
    for(let b=0;b<every;b++){
      left.fill(0)
      weather.sheltered(left,right,{still:1,current:0,rain:0,wind:0,snow:0,city:0,leaves:0,speed:0,inside:2,shut:true,floor:'stone',roof:0,drum:0,tin:0,wiper:b/every,sweep:1})
      sum+=left.reduce((all,v)=>all+v*v,0)
    }
    return 10*Math.log10(sum)
  })
  assert.ok(Math.max(...sweeps)-Math.min(...sweeps)>2)
  assert.ok(Math.max(...sweeps)-Math.min(...sweeps)<12)
})
test('the lever of a train clicks from notch to notch and rests between them, and that of a tram only in its middle and at its ends',()=>{
  for(const [stock,most] of [['sm5',5],['x54',1]] as const){
    const packer=new Packer(10),clicks:number[]=[]
    for(let i=0;i<90;i++){
      // Full power, then a hand that trembles, then the middle.
      const packet=packer.pack({view:'cab',stock,dt:1/30,traction:i<30?1:i<60?.5+.02*Math.sin(i):0})
      for(let j=0;j<packet[EVENT_AT];j++)if(packet[EVENT_AT+1+j*EVENT]===NOTCH)clicks.push(packet[EVENT_AT+2+j*EVENT])
    }
    assert.equal(Math.max(...clicks),most)
    assert.equal(clicks.at(-1),0)
    assert.ok(clicks.length<=11)
  }
})
/** How far single spikes stand out of what is high. Steady noise gives 3, and drops out of silence gave 97 to 530. */
function spiky(x:Float32Array){
  let second=0,fourth=0
  for(let i=2;i<x.length;i++){const d=(x[i]-2*x[i-1]+x[i-2])**2;second+=d;fourth+=d*d}
  return fourth*(x.length-2)/second**2
}
test('rain on a car is a wash with soft drops in it, not the crackle of a loose wire',()=>{
  for(const [view,fall] of [['cab',.8],['cab',.15],['saloon',.8]] as const)
    assert.ok(spiky(hear(4,()=>({view,weather:'rain',fall})).left.subarray(RATE))<6,`${view} ${fall}`)
})
/** What lies above 2 kHz. */
function bright(x:Float32Array){
  const band=new Band(RATE,2000,.7)
  return x.map(v=>band.high(v))
}
test('rain hisses on the windscreen, louder when it rains harder or the tram goes faster',()=>{
  const cab=(fall:number,speed:number)=>hear(3,()=>({view:'cab',weather:'rain',fall,speed})).left.subarray(RATE)
  const top=(fall:number,speed:number)=>level(bright(cab(fall,speed)))
  assert.ok(top(.9,0)>top(.2,0)+2)
  assert.ok(top(.9,11)>top(.9,0)+1)
  assert.ok(top(.9,8)>level(cab(.9,8))-10)
})
test('the wiper is heard when its blade passes, and not where it turns',()=>{
  const every=1.65,x=bright(hear(8,t=>({view:'cab',weather:'rain',fall:.8,wiper:{at:t%every,sweep:1.6}})).left)
  const at=(a:number,b:number)=>{
    let sum=0
    for(let t=every;t+every<8;t+=every)for(let i=Math.floor((t+a*1.6)*RATE);i<(t+b*1.6)*RATE;i++)sum+=x[i]**2
    return 10*Math.log10(sum/(b-a))
  }
  assert.ok(Math.min(at(.2,.3),at(.7,.8))>at(.47,.55)+3)
})
/** Rain on foot, with nothing else around but these echoes. */
const rainy=(seconds:number,fall:number,room:Partial<NonNullable<SoundFrame['room']>>={},more:Partial<SoundFrame>={})=>
  hear(seconds,()=>({view:'walk',placed:[],weather:'rain',fall,hour:22,room:{tail:1.6,echo:.07,dull:5000,wide:16,leaves:.2,walls:[1,0,7,.8,-1,0,8,.8],...room},...more})).left.subarray(RATE)
/** Drops that stand 5 dB above the half second around them, every second. */
function drops(x:Float32Array){
  const low=new Band(RATE,900,.7),high=new Band(RATE,6000,.7),band=x.map(v=>high.low(low.high(v))),n=192
  const loud=Array.from({length:Math.floor(x.length/n)},(_,i)=>level(band.subarray(i*n,i*n+n),0,n/RATE))
  let found=0,on=false
  for(let i=60;i<loud.length-60;i++){
    const above=loud[i]>loud.slice(i-60,i+60).sort((a,b)=>a-b)[60]+5
    if(above&&!on)found++
    on=above
  }
  return found/((loud.length-120)*n/RATE)
}
test('rain in the open swells and eases, and single drops fall near',()=>{
  const x=rainy(16,.9),seconds=Array.from({length:14},(_,i)=>level(x,i,i+1))
  assert.ok(Math.max(...seconds)-Math.min(...seconds)>2)
  assert.ok(drops(x)>4,`${drops(x)}`)
})
test('under a roof the bright drops near the ears go, and each roof drums in its own way',()=>{
  const open=rainy(5,.9),share=(x:Float32Array)=>level(bright(x))-level(x)
  const [stone,glass,cloth,metal]=(['stone','glass','cloth','metal'] as const).map(drum=>rainy(5,.9,{roof:1,drum}))
  for(const x of [stone,glass,cloth,metal])assert.ok(level(bright(x))<level(bright(open))-3)
  assert.ok(level(stone)<level(open)-1.5)
  assert.ok(level(glass)>level(stone)+3&&level(cloth)>level(stone)+3&&level(metal)>level(stone)+3)
  assert.ok(share(glass)>share(cloth)+3)
})
test('rain on foot never crackles, light or heavy, in the open or under a roof',()=>{
  for(const [fall,room] of [[.06,{}],[.15,{}],[.9,{}],[.9,{tin:1}],[.15,{roof:1,drum:'cloth'}],[.15,{roof:1,drum:'glass'}],[.15,{roof:1,drum:'metal'}],[.3,{roof:1,drum:'stone'}]] as const){
    const of=spiky(rainy(4,fall,room))
    assert.ok(of<10,`${fall} ${JSON.stringify(room)} ${of}`)
  }
})
test('steps stand above the rain and the street, and more so on wet stone',()=>{
  const step=(t:number)=>Math.floor(t/.55)!==Math.floor((t-1/HZ)/.55)?1:0
  const walk=(weather:'clear'|'rain')=>{
    const x=hear(13,t=>({view:'walk',placed:[],weather,fall:.15,city:.9,hour:13,wind:.2,floor:'stone',footfall:step(t)})).left
    const low=new Band(RATE,1500,.7),high=new Band(RATE,9000,.7),band=x.map(v=>high.low(low.high(v)))
    const around:number[]=[],between:number[]=[]
    for(let k=3;k<22;k++){
      around.push(Math.max(...Array.from({length:8},(_,i)=>level(band,k*.55+i*.02,k*.55+i*.02+.02))))
      between.push(level(band,k*.55+.35,k*.55+.5))
    }
    const mean=(list:number[])=>list.reduce((a,b)=>a+b)/list.length
    return {above:mean(around)-mean(between),step:mean(around)}
  }
  const dry=walk('clear'),wet=walk('rain')
  assert.ok(dry.above>7,`${dry.above}`)
  assert.ok(wet.above>5.5,`${wet.above}`)
  assert.ok(wet.step>dry.step+1,`${wet.step} ${dry.step}`)
})
test('in the heaviest rain most steps stand out where a small speaker plays them, and hardly louder than on dry stone',()=>{
  const n=14*375,every=206,band=(x:Float32Array)=>{const a=new Band(RATE,500,1.4);return x.map(v=>a.run(v))}
  const weather=new Weather(RATE,new Noise(5)),rain=new Float32Array(n*128)
  for(let b=0;b<n;b++){
    weather.open({still:1,current:0,rain:1,wind:.3,snow:0,city:.4,leaves:.2,speed:0,inside:0,shut:false,floor:'stone',roof:0,drum:0,tin:0,wiper:-1,sweep:1})
    rain.set(weather.left,b*128)
  }
  const walk=(wet:number)=>{
    const shoe=new Steps(RATE,new Noise(9)),x=new Float32Array(n*128)
    for(let b=0;b<n;b++){
      if(b%every===0)shoe.land(floors.indexOf('stone'),0,1,wet)
      // Half of it reaches each ear, as in the engine.
      x.set(shoe.render(floors.indexOf('stone'),db(67)),b*128)
    }
    return x
  }
  const wet=walk(1),steps=band(wet),around=level(band(rain),1),tops:number[]=[]
  for(let b=every;b+every<n;b+=every)tops.push(Math.max(...Array.from({length:10},(_,i)=>level(steps,b*128/RATE+i*.02,b*128/RATE+i*.02+.02)))-around)
  const loud=tops.filter(v=>v>5).length
  assert.ok(loud>.7*tops.length,`${loud} of ${tops.length}: ${tops.map(v=>v.toFixed(0)).join(' ')}`)
  const more=level(wet)-level(walk(0))
  assert.ok(more<4,`${more}`)
})
/** How far each pitch from `LOWEST` on, `PITCH` Hz apart, stands above the ones around it, in dB. */
const LOWEST=240,PITCH=4,WINDOW=Float64Array.from({length:8192},(_,i)=>Math.sin(Math.PI*i/8192)**2)
function tones(x:Float32Array){
  const n=WINDOW.length,power=Array.from({length:560},(_,k)=>{
    const c=2*Math.cos(2*Math.PI*(LOWEST+k*PITCH)/RATE)
    let sum=0
    for(let from=0;from+n<=x.length;from+=n){
      let a=0,b=0
      for(let i=0;i<n;i++){const y=x[from+i]*WINDOW[i]+c*a-b;b=a;a=y}
      sum+=a*a+b*b-c*a*b
    }
    return 10*Math.log10(sum+1e-20)
  })
  return power.map((v,k)=>{
    const around=power.slice(Math.max(0,k-25),k+26).sort((a,b)=>a-b)
    return v-around[around.length>>1]
  })
}
test('motors and gears climb with the wheels, and fall with them',()=>{
  const at=(stock:typeof machines[number],speed:number)=>tones(hear(1.7,()=>({stock,view:'cab',speed,traction:.6})).left.subarray(.8*RATE))
  for(const stock of ['x54','x34','valmet','sm5'] as const){
    const slow=at(stock,7),fast=at(stock,10.5)
    // What stands out at one speed is looked for at the other, moved by each ratio in turn.
    let best=0,most=0
    for(let ratio=.8;ratio<1.8;ratio+=.01){
      let sum=0
      for(const [k,v] of slow.entries())sum+=Math.max(0,v-8)*Math.max(0,(fast[Math.round(((LOWEST+k*PITCH)*ratio-LOWEST)/PITCH)]??0)-8)
      if(sum>most){most=sum;best=ratio}
    }
    assert.ok(Math.abs(best-1.5)<.03,`${stock} ${best}`)
  }
})
test('a cabin has no pitch of its own',()=>{
  const hall=new Hall(RATE,cabin),x=new Float32Array(128),out=new Float32Array(8192)
  hall.to(.07,3200)
  x[0]=1
  // It begins in the middle of the window, where nothing of it is lost.
  for(let b=32;b<64;b++){hall.run(x);out.set(hall.left,b*128);x[0]=0}
  const loudest=Math.max(...tones(out))
  assert.ok(loudest<8,`${loudest}`)
})

/** Four milliseconds that stand far out of the fifth of a second around them, between 400 and 1800 Hz. Ears take a few in a second for a loose wire. */
function crackles(seconds:number,next:()=>Float32Array){
  const band=new Band(RATE,850,.7),part=RATE*.004,parts:number[]=[]
  let sum=0,count=0
  for(let i=0;i<RATE*seconds;)for(const v of next()){
    sum+=band.run(v)**2
    if(++i%part===0){parts.push(sum);sum=0}
  }
  for(let i=0;i+50<=parts.length;i+=50){
    const around=parts.slice(i,i+50),middle=around.toSorted((a,b)=>a-b)[25]
    count+=around.filter((v,k)=>v>middle*8&&(around[k-1]??0)<=middle*8).length
  }
  return count
}

test('waves wash against a quay without ticking',()=>{
  // Each bubble once began at full strength, some five times a second.
  const water=new Water(RATE,new Noise(5)),n=crackles(20,()=>water.shore(.24))
  assert.ok(n<20,`${n} ticks in 20 seconds`)
})

test('a tram across the street or the bay rolls without ticking',()=>{
  // Chips on the rail crack beside it. From afar nothing covered them, and a quiet evening crackled.
  for(const type of machines.keys())for(const speed of [6,13.5]){
    const tram=new Tram(RATE,new Noise(7)),all=new Float32Array(BLOCK)
    Object.assign(tram.motion,{type,speed,power:.3,far:true})
    const n=crackles(8,()=>{
      tram.render()
      all.fill(0)
      for(const part of tram.parts)for(let i=0;i<BLOCK;i++)all[i]+=part[i]
      return all
    })
    assert.ok(n<8,`${n} ticks in 8 seconds of tram ${type} at ${speed} m/s`)
  }
})

test('the player\'s own tram is far away when the camera is',()=>{
  // It always counted as near, so its rails crackled across the water in a view from afar.
  const pose=()=>({x:0,y:0,z:0,curvature:0,yaw:0}),route={key:'12-0',pose,bridgeAt:()=>false} as unknown as Route
  const hears=(view:SoundFrame['view'],away:number)=>{
    const heard:Placed[]=[],trams=createTrams(undefined,(kind,id,x,y,z)=>{
      const sound={kind,id,x,y,z,gain:1,cut:20000} as Placed
      heard.push(sound)
      return sound
    })
    trams([{uid:'own',stock:'x54',wheels:{} as Wheels,route,s:0,speed:0,doors:0,far:awayFrom({x:away,y:0,z:0},view,route,0)}],view,1/60,{x:away,y:0,z:0})
    return heard.every(({other})=>other)
  }
  assert.equal(hears('exterior',120),true)
  assert.equal(hears('exterior',12),false)
  assert.equal(hears('cab',12),false)
})
