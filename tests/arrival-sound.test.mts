import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BLOCK,Band} from '../web/audio/engine/dsp.js'
import {Engine} from '../web/audio/engine/engine.js'
import {S,VOICE,VOICE_AT,WALL,WALL_AT} from '../web/audio/engine/packet.js'
import {Voice} from '../web/audio/engine/voice.js'
import {Packer,ownTram} from '../web/audio/pack.js'
import {Echoes} from '../web/scene/ears/echoes.js'
import {createEars,type Hearing} from '../web/scene/ears/index.js'
import {Outlines} from '../web/scene/ears/outlines.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import {measured} from '../qa/arrival.mjs'

const RATE=48000,HZ=30,SOUND=343
type Box=readonly [west:number,north:number,east:number,south:number]
/** Houses 20 m high with these outlines, as a tile of the city has them. */
function town(...boxes:Box[]){
  const buildings=boxes.map(([a,b,c,d],i)=>({id:`h${i}`,base:0,top:20,rings:[[[[a,b],[c,b],[c,d],[a,d]]]],tri:new Int32Array(0)}))
  return new Map([['0_0',{x:0,z:0,buildings,plants:[],props:[]}]]) as unknown as ConstructorParameters<typeof Outlines>[0]
}
const EYE={x:96,y:1.65,z:96}
/** A street to the north with walls 6 m to the left and 9.5 m to the right. A side street opens on the right 20 m ahead. */
const street=town([60,0,90,192],[105.5,86,140,192],[105.5,0,140,76])
function answers(tiles:typeof street,ceiling=Infinity,over:(x:number,z:number)=>number=()=>ceiling){
  const walls=new Outlines(tiles),echoes=new Echoes(walls)
  while(!walls.ready)walls.gather(EYE,5)
  echoes.look(EYE,6)
  while(!echoes.trace(0,480,480,ceiling,over));
  return {walls,echoes,late:10*Math.log10(echoes.late+1e-9)}
}

test('the fronts of a street are where the map has them, to the centimetre, and end where a side street opens',()=>{
  const {echoes:{fronts}}=answers(street),at=(side:number)=>fronts.filter(({x})=>Math.sign(x)===side).sort((a,b)=>a.gap-b.gap)
  assert.ok(Math.abs(at(-1)[0].gap-6)<.01,`${at(-1)[0].gap}`)
  const right=at(1).filter(({gap})=>Math.abs(gap-9.5)<.01)
  assert.equal(right.length,2,'the two houses at the side street are two fronts')
})
test('stone on both sides rings on, one wall answers less, and an open field not at all',()=>{
  const both=answers(street),one=answers(town([60,0,90,192])),none=answers(town())
  assert.ok(both.late>one.late+6,`${both.late} ${one.late}`)
  assert.ok(none.late<-60,`${none.late}`)
  assert.ok(both.echoes.tail>.6&&both.echoes.tail<3,`${both.echoes.tail}`)
})
test('an underpass booms as loudly as its walls, its deck and its open ends say',()=>{
  const wall=town([80,83,88,109],[104,83,112,109]),deck=(x:number,z:number)=>Math.abs(x-96)<8&&Math.abs(z-96)<13?5.2:Infinity
  const under=answers(wall,5.2,deck),open=answers(wall)
  // What is lost: both ends, a tenth of the stone, and the ground.
  const area=2*16*5.2+.1*(2*26*5.2+16*26)+.06*16*26,room=10*Math.log10(16*Math.PI/area)
  assert.ok(Math.abs(under.late-room)<2.5,`${under.late} ${room}`)
  assert.ok(under.late>open.late+6,`${under.late} ${open.late}`)
})
test('an echo comes back after the way to the wall and back, and not where the wall has ended',()=>{
  const back=(gap:number,until:number)=>{
    const voice=new Voice(RATE,.6),now=new Float32Array(WALL_AT+6*WALL),none=()=>new Float32Array(BLOCK),n=100,straight=new Float32Array(n*BLOCK),echo=new Float32Array(n*BLOCK)
    now.set([1,0,gap,.8,-50,until],WALL_AT)
    voice.x=0;voice.y=0;voice.z=4;voice.gain=1
    for(let b=-200;b<n;b++){
      const x=none(),left=none(),right=none()
      if(b===0)x[0]=1
      voice.run(x,none(),none(),left,right,none(),now,1,true,false,14,1)
      if(b<0)continue
      straight.set(voice.straight,b*BLOCK)
      echo.set(left.map((v,i)=>v+right[i]),b*BLOCK)
    }
    const top=(x:Float32Array)=>x.reduce((best,v,i)=>Math.abs(v)>Math.abs(x[best])?i:best,0)
    return {late:(top(echo)-top(straight))/RATE,loud:Math.max(...echo.map(Math.abs))}
  }
  for(const gap of [5,10,30]){
    const {late}=back(gap,50),way=(Math.hypot(2*gap,4)-4)/SOUND
    assert.ok(Math.abs(late-way)<.0004,`${gap} m: ${late} ${way}`)
  }
  assert.ok(back(10,-10).loud<back(10,50).loud*.02)
})
test('what sounds outside an underpass hardly fills it',()=>{
  const sent=(z:number,vault:number)=>{
    const voice=new Voice(RATE,.6),none=()=>new Float32Array(BLOCK),now=new Float32Array(WALL_AT+6*WALL)
    voice.x=0;voice.y=0;voice.z=z;voice.gain=1;voice.vault=vault
    let sum=0
    for(let b=0;b<400;b++){const send=none();voice.run(none().map((_,i)=>Math.sin((b*BLOCK+i)*.06)),none(),none(),none(),none(),send,now,0,true,false,14,1);if(b>200)sum+=send.reduce((all,v)=>all+v*v,0)}
    return 10*Math.log10(sum)
  }
  assert.ok(sent(4,0)-sent(4,1)<2)
  assert.ok(sent(50,0)-sent(50,1)>12)
})

/** Ears that look north in that street. */
function ears(tiles:typeof street){
  const skyline=new Float32Array(48*48).fill(-99),life={roadUsers:[] as object[],people:[] as object[],wildlife:{visible:[]}},fleet={visible:[] as object[],player:null}
  for(const {rings:[[ring]]} of tiles.get('0_0')!.buildings)for(let k=0;k<48;k++)for(let i=0;i<48;i++)
    if(i*4+2>ring[0][0]&&i*4+2<ring[2][0]&&k*4+2>ring[0][1]&&k*4+2<ring[2][1])skyline[k*48+i]=20
  const active=new Map([['0_0',{tile:{x:0,z:0},house:{userData:{skyline}}}]])
  const {listen}=createEars({city:{active,horizon:null,ground:{tiles,surface:()=>({kind:'setts',y:0})}},fleet,life,stops:[],fronts:undefined} as unknown as Parameters<typeof createEars>[0])
  const elements=[1,0,0,0,0,1,0,0,0,0,1,0,EYE.x,EYE.y,EYE.z,1]
  return {life,fleet,hear:(more:Partial<Hearing>={})=>listen({game:{walking:true,clock:43200},camera:{matrixWorld:{elements}},dt:1/HZ,view:'walk',doors:0,hour:12,season:'summer',weather:'clouds',
    fall:0,density:0,watery:0,below:0,hall:false,...more} as unknown as Hearing)}
}
test('a car opens up as it comes out of a side street, and never in a step',()=>{
  const {life,hear}=ears(street),car={id:3,kind:'car',type:'car',x:139,y:0,z:81,yaw:0,speed:9}
  life.roadUsers=[car]
  let last=NaN,first=0,most=0,quietest=1
  for(let i=0;i<200;i++){
    if(i>60)car.x=Math.max(97,139-(i-60)*.3)
    const {gain}=hear().placed!.find(({kind})=>kind==='road')!
    if(i===60)first=gain
    if(i>60)most=Math.max(most,Math.abs(gain-last))
    last=gain
    quietest=Math.min(quietest,gain)
  }
  assert.ok(first<.75,`${first}`)
  assert.ok(last>.97,`${last}`)
  assert.ok(most<.08,`${most}`)
})
test('a tram rings twice, and once only, for whoever walks in its way, and not for one on the pavement',()=>{
  const rings=(aside:number,speed:number)=>{
    const {life,fleet,hear}=ears(street),entry={uid:'t',s:0,speed,doors:0,flip:false}
    const route={key:'1-0',length:400,pose:(s:number)=>({x:97,y:0,z:180-s,tx:0,tz:-1,curvature:0,yaw:0}),bridgeAt:()=>false}
    fleet.visible=[{entry,stock:'x54',train:{route,springs:{car:{spec:{bogies:[12,0,-12],axle:.9}}},sections:[{length:27}]},dist:900}]
    life.people=[{id:7,x:97+aside,y:0,z:100,yaw:0,speed:1.2,pose:'walk'}]
    let count=0
    for(let i=0;i<240;i++){entry.s=30+Math.min(20,i*speed/HZ);if(hear().placed!.some(({kind,ring})=>kind==='gong'&&ring))count++}
    return count
  }
  assert.equal(rings(0,8),2)
  assert.equal(rings(3.5,8),0)
  assert.equal(rings(0,0),0)
})
test('the bell of another tram is heard over its wheels',()=>{
  const engine=new Engine(RATE,false),packer=new Packer(16),{life,fleet,hear}=ears(street),entry={uid:'t',s:50,speed:4,doors:0,flip:false},n=Math.floor(4*RATE/BLOCK),x=new Float32Array(n*BLOCK),band=new Band(RATE,712,12)
  const route={key:'1-0',length:400,pose:(s:number)=>({x:97,y:0,z:180-s,tx:0,tz:-1,curvature:0,yaw:0}),bridgeAt:()=>false}
  fleet.visible=[{entry,stock:'x54',train:{route,springs:{car:{spec:{bogies:[12,0,-12],axle:.9}}},sections:[{length:27}]},dist:900}]
  let steps=0
  for(let b=0;b<n;b++){
    for(;steps/HZ<=b*BLOCK/RATE;steps++){
      const t=steps/HZ
      entry.s=50+4*t
      life.people=t>2?[{id:7,x:97,y:0,z:130-4*t-22,yaw:0,speed:1.2,pose:'walk'}]:[]
      engine.take(packer.pack({view:'walk',dt:1/HZ,time:t,...hear()}))
    }
    engine.render()
    x.set(engine.straight.reduce((sum,s)=>sum.map((v,i)=>v+s[i]),new Float32Array(BLOCK)),b*BLOCK)
  }
  const y=x.map(v=>band.run(v)),level=(a:number,b:number)=>10*Math.log10(y.subarray(a*RATE,b*RATE).reduce((sum,v)=>sum+v*v,0)/((b-a)*RATE)+1e-14)
  assert.ok(level(2.5,3)>level(1,2)+10,`${level(2.5,3)} ${level(1,2)}`)
})
test('the doors are heard in a cab in the rain, and the bell above them',()=>{
  const engine=new Engine(RATE,false),packer=new Packer(16),n=Math.floor(12*RATE/BLOCK),x=new Float32Array(n*BLOCK),band=new Band(RATE,1120,4)
  let steps=0
  for(let b=0;b<n;b++){
    for(;steps/HZ<=b*BLOCK/RATE;steps++){
      const t=steps/HZ,frame:SoundFrame={view:'cab',stock:'x54',dt:1/HZ,time:t,speed:0,brake:1,doors:Math.max(0,Math.min(1,(t-4)/1.4,1-(t-7)/1.4)),hour:13,city:.5,wind:.1,weather:'rain',fall:.6,wet:1}
      engine.take(packer.pack(frame))
      if(steps===10*HZ)engine.take(packer.ring(false))
    }
    engine.render()
    const row=engine.straight.reduce((sum,s)=>sum.map((v,i)=>v+s[i]),engine.left.map((v,i)=>(v+engine.right[i])/2))
    x.set(row,b*BLOCK)
  }
  const y=x.map(v=>band.run(v)),level=(a:number,b:number)=>10*Math.log10(y.subarray(a*RATE,b*RATE).reduce((sum,v)=>sum+v*v,0)/((b-a)*RATE)+1e-14)
  const bed=level(8.8,9.8),shuts=level(7,7.6)
  assert.ok(shuts>bed+8,`${shuts} ${bed}`)
  assert.ok(level(10,10.3)>bed+8,`${level(10,10.3)} ${bed}`)
})
test('nothing small at a stop is louder than the tram, and the crossing is still heard',()=>{
  const world={Engine,Packer,packet:{S,VOICE,VOICE_AT}} as unknown as Parameters<typeof measured>[0]
  const most=(source:Partial<Placed>&{kind:Placed['kind']},r:number)=>measured(world,source,r,3).most
  const tram=most({kind:'tram',type:'x54',speed:9,power:.1},10)
  for(const [name,source] of [['crossing',{kind:'thing',type:'beeper',pace:1}],['stick',{kind:'thing',type:'stick'}],['steps',{kind:'steps',type:'stone'}],['wings',{kind:'thing',type:'wings',long:1.5,pace:5}]] as const){
    const small=most(source,2)
    assert.ok(small<tram-6,`${name} at 2 m ${small}, a tram at 10 m ${tram}`)
  }
  assert.ok(most({kind:'thing',type:'beeper',pace:1},3)>48)
})
test('a phone hears two echoes and the same tram from its own seat',()=>{
  const engine=new Engine(RATE,true)
  assert.equal(engine['echoes'],2)
  assert.equal(engine['second'],undefined)
  assert.equal(ownTram({view:'cab'}).length,4)
})
