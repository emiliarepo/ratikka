import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {Route,type Point} from '../web/core/route.js'
import {Trackbed,type Knock} from '../web/core/trackbed.js'
import {trackbeds} from '../web/travel/trackbeds.js'
import {Suspension} from '../web/core/suspension.js'
import {Springs} from '../web/vehicles/springs.js'
import {Axles} from '../web/audio/axles.js'
import {BLOCK,Band,Noise} from '../web/audio/engine/dsp.js'
import {Tram,machines,type Machine} from '../web/audio/engine/tram.js'
import {createEvents,signs} from '../web/scene/ears/events.js'
import type {Survey} from '../web/scene/ears/survey.js'
import type {Placed} from '../web/audio/index.js'

// With closed eyes one knows the street by what each wheel meets there.
const RATE=48000
const level=(x:Float32Array,a=0,b=x.length/RATE)=>10*Math.log10(x.subarray(a*RATE,b*RATE).reduce((sum,v)=>sum+v*v,0)/((b-a)*RATE)+1e-14)
const band=(x:Float32Array,hz:number,q=4)=>{const one=new Band(RATE,hz,q),two=new Band(RATE,hz,q);return x.map(v=>two.run(one.run(v)))}
interface Way {stock?:Machine;speed?:number;wavy?:number;filled?:number;wet?:number;cab?:boolean;power?:number;knock?:number;part?:number}
function inside({stock='x54',speed=9,wavy=0,filled=0,wet=0,cab=true,power=0,knock=0,part=0}:Way){
  const tram=new Tram(RATE,new Noise(7)),out=new Float32Array(3*RATE)
  Object.assign(tram.motion,{type:machines.indexOf(stock),speed,indoor:true,cab,power,wet,wavy:[wavy,wavy,wavy],filled:[filled,filled,filled]})
  for(let b=0;b*BLOCK<out.length;b++){
    if(knock&&b===Math.floor(2*RATE/BLOCK))tram.impact(0,knock,0)
    tram.render()
    out.set(tram.parts[part],b*BLOCK)
  }
  return out
}
const share=(is:(s:number)=>boolean)=>{let n=0;for(let s=0;s<20000;s++)n+=Number(is(s));return n/20000}

test('worn rails and full grooves have their places, and most of the street has neither',()=>{
  const bed=new Trackbed('12-0'),again=new Trackbed('12-0'),other=new Trackbed('4-0')
  for(let s=0;s<900;s+=37)assert.deepEqual(bed.wear(s),again.wear(s))
  assert.ok(share(s=>bed.wear(s).wavy>.5)>.08&&share(s=>bed.wear(s).wavy>.5)<.4,`${share(s=>bed.wear(s).wavy>.5)}`)
  assert.ok(share(s=>bed.wear(s).filled>.5)>.12&&share(s=>bed.wear(s).filled>.5)<.45,`${share(s=>bed.wear(s).filled>.5)}`)
  assert.ok(share(s=>Math.abs(bed.wear(s).wavy-other.wear(s).wavy)>.3)>.1)
  // Nothing begins in a step: a wheel at 10 m/s comes onto it over a tenth of a second or more.
  for(let s=0;s<20000;s++)assert.ok(Math.abs(bed.wear(s+1).wavy-bed.wear(s).wavy)<.35&&Math.abs(bed.wear(s+1).filled-bed.wear(s).filled)<.35,`${s}`)
})
test('a worn rail roars at the pitch of its waves, which climbs with the speed',()=>{
  for(const speed of [6,10]){
    const hz=speed/.046,rise=(at:number)=>level(band(inside({speed,wavy:1}),at),1)-level(band(inside({speed}),at),1)
    assert.ok(rise(hz)>4,`${speed} ${rise(hz)}`)
    assert.ok(rise(hz)>rise(2500)+3,`${speed} ${rise(2500)}`)
  }
})
test('sand and leaves in the groove crunch while they are dry',()=>{
  const crisp=(way:Way)=>level(band(inside(way),2600,1),1),plain=crisp({})
  assert.ok(crisp({filled:1})>plain+4,`${crisp({filled:1})-plain}`)
  assert.ok(crisp({filled:1,wet:1})<crisp({filled:1})-2)
})
test('in the cab the teeth step back until the motors pull',()=>{
  const teeth=(power:number,cab:boolean)=>level(inside({power,cab,part:3}),1)
  assert.ok(teeth(0,false)-teeth(0,true)>.4,`${teeth(0,false)-teeth(0,true)}`)
  assert.ok(teeth(1,true)-teeth(0,true)>4,`${teeth(1,true)-teeth(0,true)}`)
})

const straight=Array.from({length:601},(_,i):Point=>[0,0,-i])
const rail=(vehicle?:'sm5')=>new Route('P-0',{vehicle,length:600,first:0,last:600,points:straight,speed:straight.map(()=>60),stops:[]})
/** A track with a switch at 150 m, and another track that runs straight across it at 400 m. */
const yard={lines:[{points:straight.filter((_,i)=>i%25===0)},{points:[[0,0,-150],[2.2,0,-170],[4.4,0,-190]] as Point[]},{points:[[-6,0,-340],[0,0,-400],[6,0,-460]] as Point[]}],points:[[0,0,-150]] as Point[]}
test('a train meets the tracks that cross its own on the level, once on each side',()=>{
  const met=(vehicle?:'sm5')=>{const found:string[]=[];trackbeds({'P-0':rail(vehicle)},undefined,yard)('P-0').visit(0,600,({s,kind})=>{if(kind==='points'||kind==='crossing')found.push(kind+' '+Math.round(s))});return found}
  assert.deepEqual(met('sm5'),['points 133','points 163','crossing 385','crossing 415'])
  // A tram has nothing to do with the railway beside it.
  assert.deepEqual(met(),[])
})
test('in a train the ears and the floor meet a switch under the same axle at the same moment',()=>{
  const bed=trackbeds({'P-0':rail('sm5')},undefined,yard)('P-0'),path={run:()=>({curvature:0,grade:0})},spec=new Springs([20.05,17.55,17.55,20.05].map(length=>({group:new T.Group(),length})),'sm5').car.spec,hz=30,speed=12
  for(const facing of [1,-1] as const){
    const car=new Suspension(spec),axles=new Axles(),felt:[number,number][]=[],heard:[number,number][]=[]
    for(let i=0;i<40*hz;i++){
      const s=60+i*speed/hz
      car.advance(path,bed,{s,facing,speed},1/hz)
      for(const {force,after} of car.jolts)felt.push([(i-1)/hz+after,force])
      for(const row of axles.step(spec,s,speed,facing,bed))for(let j=0;j<row.length;j+=2)heard.push([(i-1)/hz+row[j+1],row[j]])
    }
    const order=([a,b]:[number,number],[c,d]:[number,number])=>a-c||b-d
    felt.sort(order);heard.sort(order)
    assert.ok(felt.length>150,`${felt.length}`)
    assert.equal(heard.length,felt.length)
    for(const [i,[t,force]] of heard.entries())assert.ok(Math.abs(t-felt[i][0])<.01&&Math.abs(force-felt[i][1])<1e-6,`${i} ${t} ${felt[i][0]} ${force} ${felt[i][1]}`)
  }
})

test('the far street has somebody in it now and then, by the hour, and never on a clock',()=>{
  const noon={hour:13,season:'summer',wet:false,density:.8}
  assert.ok(signs(noon).ring>0&&signs(noon).kneel>0)
  assert.deepEqual(signs({...noon,hour:3}),{ring:0,kneel:0})
  assert.ok(signs({...noon,season:'winter'}).ring<signs(noon).ring/3)
  const quiet={spots:[],trees:[]} as unknown as Survey,put=(kind:Placed['kind'],id:number,x:number,y:number,z:number):Placed=>({id,kind,x,y,z,gain:1,cut:2e4})
  const heard:{t:number;what:string}[]=[]
  let t=0
  const step=createEvents(put,quiet,{near:()=>[],pass(){}} as unknown as Parameters<typeof createEvents>[2],(what,at)=>{heard.push({t,what});assert.ok(Math.hypot(at.x,at.z)>30)})
  for(;t<3600;t+=.1)step({...noon,eye:{x:0,y:2,z:0},ahead:{x:0,y:0,z:-1},fixtures:[],wind:0,dt:.1,watery:0,clock:t})
  assert.ok(heard.length>50&&heard.length<150,`${heard.length} an hour`)
  const gaps=heard.slice(1).map(({t},i)=>t-heard[i].t),mean=gaps.reduce((a,b)=>a+b,0)/gaps.length
  assert.ok(Math.sqrt(gaps.reduce((sum,g)=>sum+(g-mean)**2,0)/gaps.length)>.3*mean,'they come on a clock')
  assert.ok(heard.slice(1).filter(({what},i)=>what===heard[i].what).length<heard.length/3)
})
