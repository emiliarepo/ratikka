import assert from 'node:assert/strict'
import {test} from 'node:test'
import {night,render,type Site} from '../qa/midnight_sound.mjs'
import {Band} from '../web/audio/engine/dsp.js'
import {Engine} from '../web/audio/engine/engine.js'
import {BURST} from '../web/audio/engine/midnight.js'
import {fires} from '../web/audio/engine/packet.js'
import {Packer} from '../web/audio/pack.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import type {Route} from '../web/core/route.js'
import {harbours} from '../web/scene/ears/midnight.js'
import {Plan,busy,type Rocket} from '../web/scene/midnight/plan.js'

const RATE=48000
const level=(x:Float32Array,a:number,b:number)=>10*Math.log10(x.subarray(a*RATE*2,b*RATE*2).reduce((sum,v)=>sum+v*v,0)/((b-a)*RATE*2)+1e-14)
const peak=(x:Float32Array)=>x.reduce((top,v)=>Math.max(top,Math.abs(v)),0)
/** One rocket so many metres away, which bursts at 2 s after `from`, long after midnight, when nothing else is awake. */
const from=2800
const lone=(far:number,more:Partial<Rocket>={}):Pick<Plan,'launched'>=>{
  const r:Rocket={id:1,at:from+.6,burst:from+2,x:6,z:4-far,dx:0,up:40,dz:0,kind:'salute',salt:'titanium',second:'titanium',size:8,burn:.25,seed:.9,calibre:40,...more}
  return {launched:(a,b)=>r.at>=a&&r.at<b?[r]:[]}
}
/** Only the sky, without the street around it. */
const sky=(site:Site,plan:Pick<Plan,'launched'>,seconds:number)=>{
  const at=night(site,plan)
  return render(seconds,t=>({...at(from+t),placed:[],city:0,wind:0}))
}
const first=(x:Float32Array)=>{const top=peak(x);return x.findIndex(v=>Math.abs(v)>top*.4)/2/RATE}

test('the names of what burns are those of the plan',()=>{
  const seen=new Set(new Plan({water:()=>false,homes:()=>1},1).launched(0,20,0,0,700).map(({kind})=>kind))
  for(const kind of seen)assert.ok(fires.includes(kind),kind)
})
test('the bang comes after the flash at 330 metres a second',()=>{
  for(const far of [100,1000,4000]){
    const heard=first(sky('bridge',lone(far,{calibre:far>3000?200:40}),far/330+3.4))-2,way=Math.hypot(far,40)/330
    assert.ok(Math.abs(heard-way)<.06,`${far} m: ${heard} s and not ${way}`)
  }
})
test('a bang nearby is hard, and from afar only its thud is left',()=>{
  const bright=(far:number)=>{
    const x=sky('bridge',lone(far,{calibre:far>2000?200:40}),far/330+3.4),at=2+Math.hypot(far,40)/330,band=new Band(RATE,2000,.7),mono=new Float32Array(x.length)
    for(let i=0;i<x.length;i+=2)mono[i]=mono[i+1]=band.high(x[i])
    return {top:level(mono,at-.02,at+.3)-level(x,at-.02,at+.3),loud:peak(x)}
  }
  // The last one is a shell of 200 mm, 20 dB stronger than the rocket.
  const [near,middle,distant]=[80,1000,3800].map(bright)
  assert.ok(near.top>middle.top+6&&middle.top>distant.top+3,`${near.top} ${middle.top} ${distant.top}`)
  assert.ok(near.loud>3*middle.loud&&near.loud>1.4*distant.loud,`${near.loud} ${middle.loud} ${distant.loud}`)
})
test('houses throw a bang to and fro, and open ice lets it go',()=>{
  const after=(site:Site)=>{const x=sky(site,lone(60,{up:70}),5),at=2+Math.hypot(60,70)/330;return level(x,at+.15,at+.7)-level(x,at-.01,at+.08)}
  assert.ok(after('street')>after('bridge')+8,`${after('street')} ${after('bridge')}`)
})
test('the loudest second of the night stays below the bell in the cab and never clips',()=>{
  const bell=peak(render(3,t=>({view:'cab',dt:1/30,time:t,speed:11,traction:.3}),[1.5]))
  for(const site of ['street','bridge','cab','open-cab'] as const){
    const at=night(site),x=render(9,t=>at(4+t))
    assert.ok(x.every(Number.isFinite))
    assert.ok(peak(x)<bell,`${site} ${peak(x)} and the bell ${bell}`)
  }
  // Even the largest shell right above the street.
  const x=sky('street',lone(5,{calibre:300,up:30}),4)
  assert.ok(peak(x)<bell&&peak(x)>.1,`${peak(x)} ${bell}`)
})
test('a tram makes all of it softer and duller, and its doors let it in',()=>{
  const hear=(site:Site)=>{const at=night(site);const x=render(6,t=>({...at(20+t),placed:[]})),band=new Band(RATE,1500,.7)
    return {loud:level(x,1,6),top:level(x.map((v,i)=>i%2?0:band.high(v)),1,6)-level(x,1,6)}}
  const out=hear('street'),shut=hear('cab'),open=hear('open-cab')
  assert.ok(Math.min(out.loud,open.loud)>shut.loud+2.5,`${out.loud} ${open.loud} ${shut.loud}`)
  assert.ok(out.top>open.top+1.5,`${out.top} ${open.top}`)
})
test('every bang belongs to one rocket of the plan, once, at any number of steps a second',()=>{
  const count=(hz:number)=>{
    const plan=new Plan({water:()=>false,homes:()=>.7},3),at=night('street',plan,{},hz),heard:string[]=[]
    // Whoever has just come needs a second to hear what burst before.
    for(let i=0;i<5*hz;i++)for(const {what,x,y,z} of at(20+i/hz).rockets!.shots)if(what===BURST&&i>=hz)heard.push([x,y,z].map(v=>v.toFixed(2)).join())
    assert.equal(new Set(heard).size,heard.length)
    const known=new Set(plan.launched(-12,25,6,4,4200).map(r=>[r.x+r.dx-6,r.up,r.z+r.dz-4].map(v=>v.toFixed(2)).join()))
    for(const one of heard)assert.ok(known.has(one),one)
    return heard.length
  }
  const [few,many]=[15,60].map(count)
  assert.ok(many>200,`${many}`)
  assert.ok(Math.abs(few/many-1)<.03,`${few} ${many}`)
})
test('a night without rockets is as silent as before',()=>{
  const plain=():SoundFrame=>({view:'walk',dt:1/30,hour:0,city:.3,wind:.2,placed:[]}),engines=[new Engine(RATE,true),new Engine(RATE,true)],packers=[new Packer(10),new Packer(10)]
  for(let i=0;i<300;i++){
    engines.forEach((engine,k)=>{engine.take(packers[k].pack({...plain(),...k?{rockets:undefined}:{}}));engine.render()})
    assert.deepEqual(engines[0].left,engines[1].left)
  }
  assert.equal(Reflect.get(engines[0],'midnight'),undefined)
})
test('mute takes the whole night away, and it comes back',()=>{
  const at=night('street'),x=render(5,t=>({...at(20+t),muted:t>1.5&&t<3}))
  assert.equal(level(x,2.2,2.9)<-120,true)
  assert.ok(level(x,3.5,5)>-50)
})
const of=(frame:SoundFrame,kind:Placed['kind'])=>(frame.placed??[]).filter(sound=>sound.kind===kind)
test('the cathedral strikes twelve as late as it is far, and whoever comes later hears the rest',()=>{
  const at=night('street')
  let heard=NaN
  for(let t=-.5;t<4;t+=1/30){const [bell]=of(at(t),'church');if(bell){heard=t;assert.equal(bell.amount,12);break}}
  assert.ok(heard>.9&&heard<1.3,`${heard}`)
  assert.equal(of(night('street')(12.5),'church')[0].amount,8)
  assert.equal(of(night('street')(60),'church').length,0)
})
test('ships blow long and in different keys, and none is louder than the bangs',()=>{
  assert.ok(harbours.length>=4)
  const at=night('bridge'),keys=new Set<number>(),blown=new Map<number,number>()
  for(let t=-1;t<100;t+=1/10)for(const horn of of(at(t),'horn')){
    assert.ok(t>0)
    keys.add(horn.speed!)
    assert.ok(138-20*Math.log10(Math.hypot(horn.x,horn.y,horn.z))+20*Math.log10(horn.gain)<66)
    if(horn.amount)blown.set(horn.speed!,(blown.get(horn.speed!)??0)+.1)
  }
  assert.ok(keys.size>=5)
  for(const long of blown.values())assert.ok(long>=7)
})
const line={pose:(s:number)=>({x:s,y:0,z:0,tx:1,tz:0,curvature:0,grade:0})} as unknown as Route
const trams=[60,150,320,900].map((s,i)=>({uid:`t${i}`,key:'1-0',s}))
test('whoever rings is answered by one tram after the other, and only on such a night',()=>{
  const strokes=(begin:number)=>{
    const at=night('street',{launched:()=>[]},{trams,routes:{'1-0':line}}),first=new Map<number,number>()
    for(let i=0;i<360;i++)for(const {id,ring} of of(at(begin+i/30,i<30?undefined:1),'gong'))if(ring&&!first.has(id))first.set(id,i/30-1)
    return [...first.values()]
  }
  const answers=strokes(30)
  assert.equal(answers.length,3)
  assert.ok(answers[0]>.7)
  for(let i=1;i<answers.length;i++)assert.ok(answers[i]-answers[i-1]>.7,answers.join())
  assert.ok(busy(-1500)<.3)
  assert.deepEqual(strokes(-1500),[])
})
test('at midnight every tram near enough rings, and not all at once',()=>{
  const at=night('street',{launched:()=>[]},{trams,routes:{'1-0':line}}),first=new Map<number,number>()
  for(let i=0;i<450;i++)for(const {id,ring} of of(at(-1+i/30),'gong'))if(ring&&!first.has(id))first.set(id,i/30-1)
  const times=[...first.values()].sort((a,b)=>a-b)
  assert.equal(times.length,3)
  assert.ok(times[0]>0&&times[2]-times[0]>.3,times.join())
})
