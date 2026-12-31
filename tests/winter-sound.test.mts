import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Engine} from '../web/audio/engine/engine.js'
import {BLOCK,Noise} from '../web/audio/engine/dsp.js'
import {Hum} from '../web/audio/engine/hum.js'
import {Packer} from '../web/audio/pack.js'
import type {Placed} from '../web/audio/index.js'
import {SOUND,bedOf,createHushEars,heardAt,humOf,lifeOf,type Around} from '../web/scene/ears/hush.js'
import {HushPlan} from '../web/scene/hush/plan.js'

const RATE=48000,HZ=30,street={x:12,y:1.65,z:-8},roof={x:12,y:700,z:-8},plans=[1,4,9].map(seed=>new HushPlan({x:0,z:0},seed*2.1,seed))
const farFrom=(one:{x:number;z:number},eye:typeof street)=>Math.hypot(one.x-eye.x,one.z-eye.z,Math.max(0,eye.y-45))
/** Ears without a city, and what they place in a step. */
function ears(stops:Parameters<typeof createHushEars>[0]['stops']=[]){
  const placed:Placed[]=[],hush=createHushEars({spots:[],active:new Map(),stops,put:(kind,id,x,y,z)=>{const sound={kind,id,x,y,z,gain:1,cut:2e4} as Placed;placed.push(sound);return sound}})
  return (more:Partial<Around>&{eye:Around['eye']})=>{placed.length=0;const left=hush.listen({dt:1/HZ,hour:23,street:true,...more});return {...left,placed:[...placed]}}
}
test('every blow arrives as late as its way is long, from a street and from above',()=>{
  for(const plan of plans)for(const eye of [street,roof]){
    const listen=ears(),first=new Map<number,{t:number;away:number}>()
    for(let t=0;t<30;t+=1/HZ)for(const {type,id,x,y,z} of listen({eye,hush:{plan,t}}).placed)
      if(type==='drop'&&!first.has(id))first.set(id,{t,away:Math.hypot(x-eye.x,y-eye.y,z-eye.z)})
    assert.equal(first.size,plan.districts.length)
    for(const [i,one] of plan.districts.entries()){
      const {t,away}=first.get(6e8+i)??{t:NaN,away:NaN},due=one.off+Math.max(25,farFrom(one,eye))/SOUND
      assert.ok(Math.abs(heardAt(one.off,one,eye)-due)<1e-9)
      // It comes in a moment early, and the way from where it is put to the ears is part of the delay.
      const heard=t+.055+away/SOUND
      assert.ok(heard>due-1e-6&&heard<due+1.5/HZ,`${heard} for ${due}`)
    }
  }
})
test('what is far away is softer and duller',()=>{
  const [plan]=plans,listen=ears(),heard=new Map<number,{loud:number;cut:number;far:number}>()
  for(let t=0;t<30;t+=1/HZ)for(const {type,id,gain,cut,x,y,z} of listen({eye:street,hush:{plan,t}}).placed)
    if(type==='drop')heard.set(id,{loud:gain/Math.hypot(x-street.x,y-street.y,z-street.z),cut,far:Math.max(25,farFrom(plan.districts[id-6e8],street))})
  const rows=[...heard.values()].sort((a,b)=>a.far-b.far)
  for(const [i,row] of rows.entries())if(i&&row.far>rows[i-1].far+1)assert.ok(row.loud<rows[i-1].loud&&row.cut<rows[i-1].cut)
  assert.ok(rows[0].loud>3*rows[rows.length-1].loud)
})
test('the bed falls 12 dB within half a second in a street, and step by step from above',()=>{
  for(const plan of plans){
    const own=plan.district(street.x,street.z),at=heardAt(own.off,own,street),db=(t:number,eye:typeof street)=>20*Math.log10(bedOf({plan,t},eye))
    assert.equal(bedOf({plan,t:0},street),1)
    assert.ok(db(at+.5,street)<-12,`${db(at+.5,street)}`)
    let last=0,most=0
    for(let t=0;t<30;t+=.5){const now=db(t,roof);most=Math.max(most,last-now);last=now}
    assert.ok(most<9&&last<-16,`${most} ${last}`)
    assert.equal(humOf({plan,t:0},roof),1)
    assert.equal(humOf({plan,t:35},roof),0)
    assert.ok(Math.abs(bedOf({plan,t:plan.end+10},roof)-1)<1e-9)
  }
})
test('somebody is there after three to eight seconds, and not the same every time',()=>{
  const kinds=new Set<string>()
  for(let seed=1;seed<200;seed++){
    const signs=lifeOf(seed),first=signs.filter(({at})=>at<=8)
    assert.ok(first.length>1&&signs.every(({at})=>at>=3))
    assert.ok(signs.filter(({what})=>what==='alarm').length<2)
    kinds.add(first.map(({what})=>what).join())
  }
  assert.ok(kinds.size>12)
})
test('a stop hums at night until its district falls still',()=>{
  const [plan]=plans,own=plan.district(0,0),listen=ears([{d:{points:[[8,0,-4],[14,0,-6],[20,0,-8]]}}]),hums=(t:number)=>listen({eye:street,mains:(x,z)=>plan.mains(t,x,z),hush:{plan,t}}).placed.filter(({kind})=>kind==='hum')
  let on=0
  for(let t=0;t<own.off-.2;t+=.1)on=hums(t).length
  assert.equal(on,1)
  assert.equal(hums(own.off+1)[0].amount,0)
  assert.equal(hums(own.off+10).length,0)
  assert.equal(ears([{d:{points:[[14,0,-6]]}}])({eye:street,hour:14}).placed.length,0)
})
const loud=(x:Float32Array)=>10*Math.log10(x.reduce((sum,v)=>sum+v*v,0)/x.length+1e-12)
test('a hum stops dead, and the fan beside it runs down in a second or two',()=>{
  const run=(type:number,seconds:number,from:number)=>{
    const hum=new Hum(RATE,new Noise(3)),out:number[]=[]
    for(let b=0;b<seconds*RATE/BLOCK;b++)out.push(...hum.render(type,b*BLOCK/RATE<from?1:0,2))
    return Float32Array.from(out)
  }
  const part=(x:Float32Array,a:number,b:number)=>loud(x.subarray(Math.round(a*RATE),Math.round(b*RATE))),stop=run(1,2,1),shop=run(0,4,1)
  assert.ok(part(stop,.5,1)-part(stop,1.04,1.1)>40)
  assert.ok(part(shop,.5,1)-part(shop,1.2,1.4)>1.5)
  assert.ok(part(shop,.5,1)-part(shop,3,3.5)>30)
})
test('the nearest blow is felt and does not clip',()=>{
  for(const compact of [false,true]){
    const engine=new Engine(RATE,compact),packer=new Packer(compact?10:16)
    let most=0,steps=0
    for(let b=0;b<2*RATE/128;b++){
      const t=b*128/RATE
      if(t>=steps/HZ){
        steps++
        const placed=t>.5?[{kind:'thing',type:'drop',id:5,x:4,y:0,z:24,gain:1,cut:9000,pace:1} as Placed]:[]
        engine.take(packer.pack({dt:1/HZ,time:t,placed,view:'walk',weather:'clear',season:'winter',hour:23,volume:1} as unknown as Parameters<Packer['pack']>[0]))
      }
      engine.render()
      for(const v of engine.left)most=Math.max(most,Math.abs(v))
    }
    assert.ok(most>.08&&most<.98,`${most}`)
  }
})
