import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Route} from '../web/core/route.js'
import {Trackbed,type Knock} from '../web/core/trackbed.js'
import {trackbeds} from '../web/travel/trackbeds.js'
import {railwayOf,switches} from '../web/travel/switches.js'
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

/** A straight railway to the north, a siding that leaves it at 100 m, and one that joins it at 300 m from the other side. */
const straight=Array.from({length:501},(_,i):[number,number,number]=>[0,0,-i])
const curve=(from:number,way:1|-1,side:1|-1)=>Array.from({length:40},(_,i)=>[side*(2*i)**2/600,0,-(from+way*2*i)])
const rail=(vehicle?:'sm5')=>new Route('P-0',{vehicle,length:500,first:0,last:500,points:straight,speed:straight.map(()=>60),stops:[]})
const mapped=[{points:straight.filter((_,i)=>i%50===0)},{points:curve(100,1,1)},{points:curve(300,-1,-1).reverse()},{points:straight.map(([,y,z])=>[5,y,z])}]
test('a train runs over every switch of the mapped yard, blades first and then the frog',()=>{
  const at=switches(mapped)(rail()).map(({s})=>s)
  assert.equal(at.length,4)
  for(const [i,s] of [100,129.5,270.5,300].entries())assert.ok(Math.abs(at[i]-s)<4,`${at.join(' ')}`)
  const met=(vehicle?:'sm5')=>{const found:Knock[]=[];trackbeds({'P-0':rail(vehicle)},undefined,mapped)('P-0').visit(0,500,knock=>{if(knock.kind==='points')found.push(knock)});return found.length}
  assert.equal(met('sm5'),4)
  // A tram has nothing to do with the railway beside it.
  assert.equal(met(),0)
})
test('a city without a railway has no switches of one',()=>{
  assert.deepEqual(railwayOf({}),[])
  assert.deepEqual(railwayOf({rata:{lines:[{points:[[0,0,0]]},{points:'none'}]}}),[])
})

test('the far street has somebody in it now and then, by the hour, and never on a clock',()=>{
  const noon={hour:13,season:'summer',wet:false,density:.8}
  assert.ok(signs(noon).ring>0&&signs(noon).kneel>0&&signs(noon).gull>0)
  assert.deepEqual(signs({...noon,hour:3}),{ring:0,kneel:0,gull:0})
  assert.equal(signs({...noon,wet:true}).gull,0)
  assert.ok(signs({...noon,season:'winter'}).ring<signs(noon).ring/3)
  const quiet={spots:[],trees:[]} as unknown as Survey,put=(kind:Placed['kind'],id:number,x:number,y:number,z:number):Placed=>{if(kind==='bird'&&id>7e6+5)gulls.add(id);return {id,kind,x,y,z,gain:1,cut:2e4}}
  const gulls=new Set<number>(),heard:{t:number;what:string}[]=[]
  let t=0
  const step=createEvents(put,quiet,(what,at)=>{heard.push({t,what});assert.ok(Math.hypot(at.x,at.z)>30)})
  for(;t<3600;t+=.1){const n=gulls.size;step({...noon,eye:{x:0,y:2,z:0},dt:.1,watery:0,clock:t});if(gulls.size>n)heard.push({t,what:'gull'})}
  assert.ok(heard.length>50&&heard.length<150,`${heard.length} an hour`)
  const gaps=heard.slice(1).map(({t},i)=>t-heard[i].t),mean=gaps.reduce((a,b)=>a+b,0)/gaps.length
  assert.ok(Math.sqrt(gaps.reduce((sum,g)=>sum+(g-mean)**2,0)/gaps.length)>.3*mean,'they come on a clock')
  for(const [i,{what}] of heard.slice(1).entries())assert.notEqual(what,heard[i].what)
})
