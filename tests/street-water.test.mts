import test from 'node:test'
import assert from 'node:assert/strict'
import {CAMBER,LIE_SIDE,LIE_STEP,createLie,drainMouth,kerbOf} from '../web/town/ground/lie.js'
import {linePicture,packLines} from '../web/town/ground/edges/lines.js'
import {dot,float,fract,sin,vec2} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {begins,createOnset,damped,filled,firstDrops,shines} from '../web/render/water/onset.js'
import {Vector4} from 'three'
import {createSeats} from '../web/render/water/field.js'
import {valueOf} from './tsl-value.mjs'
import type {Tile} from '../web/town/ground/spatial.js'

/** A tile with a road from north to south, 9 m wide around x = 96, between pavements with raised kerbs. The heights are whole centimetres on a slope. */
function street(){
  const factor=4,dim=192*factor+2,ground=new Uint8Array(dim*dim).fill(10),h=new Int16Array(193*193),edge=(x:number)=>Math.round(x*factor)+1
  for(let k=0;k<dim;k++)ground.fill(7,k*dim+edge(91.5),k*dim+edge(100.5))
  for(let k=0;k<193;k++)for(let i=0;i<193;i++)h[k*193+i]=1000+Math.round(k*.3)
  const across:number[]=[],down:number[]=[]
  // Each border lies in the middle between its two points.
  for(let i=0;i<dim*dim;i++)if((i+1)%dim&&ground[i]!==ground[i+1])across.push(128)
  for(let i=0;i<dim*dim-dim;i++)if(ground[i]!==ground[i+dim])down.push(128)
  const runs:number[]=[]
  for(let round=0;round<2;round++)for(let left=dim*dim;left>0;left-=256)runs.push(round?255:0,Math.min(256,left)-1)
  const tile={key:'0_0',x:0,z:0,dim,factor,ground,h,blocked:new Uint8Array(193*193),props:[['gully',92,0,96,0,1,'g'],['gully',91.1,0,110,0,1,'h']]} as unknown as Tile
  tile.lines=packLines(linePicture({factor,ground,edges:Uint8Array.from([...across,...down,...runs])}))
  return tile
}
const tiles=new Map([['0_0',street()]]),rails=[{a:{x:96,z:60},b:{x:96,z:130}}]
const lie=createLie(tiles,()=>rails)
lie.follow(96,96)
const at=(x:number,z:number)=>4*((Math.round(z/LIE_STEP)-lie.north)*LIE_SIDE+Math.round(x/LIE_STEP)-lie.west)
/** Height without the slope along the street. */
const high=(x:number,z=96)=>lie.shape[at(x,z)]-10-z*.003

test('a road is highest in its middle and lowest at its kerbs',()=>{
  assert.ok(Math.abs(high(96)-high(92)-CAMBER*4)<.012,`${high(96)-high(92)}`)
  for(let x=92;x<96;x+=.5)assert.ok(high(x+.5)>high(x),`falls at ${x}`)
  assert.ok(high(105)>high(101),'a pavement falls towards the street')
})
test('the way to a kerb is negative on the road and comes from the traced line',()=>{
  for(const [x,off] of [[93,-1.5],[91,.5],[100,-.5],[101,.5]])assert.ok(Math.abs(lie.shape[at(x,96)+1]-off)<.12,`${x}: ${lie.shape[at(x,96)+1]}`)
  assert.ok(lie.shape[at(101,96)+2]>.09,'the kerb stands')
})
test('whole centimetres leave no steps in a slope',()=>{
  const steps=Array.from({length:40},(_,k)=>high(96,86+k*.5)-high(96,85.5+k*.5))
  assert.ok(Math.max(...steps.map(Math.abs))<.0017,`${Math.max(...steps.map(Math.abs))}`)
})
test('what flies over the street knows the height at which it is drawn',()=>{
  for(const x of [92,96,104])assert.ok(Math.abs(lie.shape[at(x,96)]-lie.shape[at(x,96)+3]-10-.288)<.012,`${x}`)
})
test('rails and drains lie where the city has them',()=>{
  assert.ok(Math.abs(lie.holds[at(96.5,96)+1]-.5)<1e-3)
  assert.equal(lie.holds[at(92,96)+2],1)
  assert.equal(lie.holds[at(92,99)+2],0)
})
// Water ran towards the lid on the pavement, across the top of the kerb.
test('a drain with its lid behind the kerb drinks at the foot of the kerb, on the road',()=>{
  const tile=tiles.get('0_0')!,mouth=drainMouth(tile,91.1,110)
  assert.ok(mouth&&Math.abs(mouth.x-91.5)<.05&&mouth.wx<-.99&&Math.abs(mouth.off-.4)<.05)
  assert.equal(drainMouth(tile,92,96),undefined)
  const drinks=(x:number)=>lie.holds[at(x,110)+2]
  assert.ok(drinks(91.5)+drinks(92)>.95&&lie.shape[at(92,110)+1]<0)
  assert.equal(drinks(91),0)
})
test('a lattice follows the eye, and no place changes while it stays in sight',()=>{
  const before=new Map<string,number>()
  for(let z=88;z<104;z+=2)for(let x=86;x<106;x+=2)before.set(`${x} ${z}`,lie.shape[at(x,z)])
  assert.equal(lie.follow(97,97),false)
  let turns=0
  while(!lie.follow(101,101))assert.ok(turns++<200)
  for(const [key,y] of before){const [x,z]=key.split(' ').map(Number);assert.ok(Math.abs(lie.shape[at(x,z)]-y)<1e-5,key)}
})
test('a street that loads late is found',()=>{
  const some=new Map<string,Tile>(),late=createLie(some)
  late.follow(96,96)
  some.set('0_0',street())
  let found=false
  for(let i=0;i<400&&!found;i++)found=late.follow(96,96)
  assert.ok(found)
})
test('a word of the lines says how far the kerb is',()=>{
  const {away,wx}=kerbOf(1022|0<<10|2<<20|1<<22)
  assert.ok(Math.abs(away-.9)<.01&&Math.abs(wx-1)<1e-9)
})
/** A shower on the clock of the street: 120 seconds of full rain soak it. */
function shower(onset:ReturnType<typeof createOnset>,from:number,to:number,rain=1){
  let wet=from
  for(;wet<to;wet+=1/1200)onset.step(.1,rain,wet)
  return wet
}
test('the first rain on a dry street fills it from nothing',()=>{
  const onset=createOnset()
  shower(onset,0,.1)
  assert.equal(begins.value,1)
  assert.equal(filled.value,0)
  assert.ok(onset.film(.1)<.3)
  // The film is whole and the kerb runs before the hollows are full.
  assert.ok(onset.runoff(.33)<1.01,'the kerb runs only once all of the street is dark')
  assert.ok(onset.runoff(.6)>2.5&&onset.film(.6)>.99)
  shower(onset,.1,1)
  for(let i=0;i<40;i++)onset.step(.1,1,1)
  assert.equal(begins.value,0)
  assert.equal(filled.value,1)
  assert.equal(onset.runoff(1),1)
})
test('a street that is seen in the rain, or still wet when more comes, has no first drops',()=>{
  const onset=createOnset()
  onset.clear()
  onset.step(.1,1,1)
  assert.equal(begins.value,0)
  shower(onset,.4,1)
  assert.equal(begins.value,0)
  assert.equal(filled.value,1)
})
test('rain that stops half way lets go of its spots slowly',()=>{
  const onset=createOnset()
  onset.clear()
  shower(onset,0,.2)
  onset.step(1,0,.2)
  assert.ok(begins.value>.9)
  for(let i=0;i<30;i++)onset.step(1,0,.18)
  assert.equal(begins.value,0)
  // And the next shower starts anew once the street has dried.
  onset.step(1,1,.01)
  assert.equal(begins.value,1)
  onset.clear()
})

const lot=(cell:Node<'vec2'>)=>fract(sin(dot(cell,vec2(127.1,311.7))).mul(43758.5453)),odd=(a:number,b:number)=>{const x=Math.sin(a*12.9+b*78.2)*43758.5;return x-Math.floor(x)}
/** How dark some places are that take up `takes` as much rain as asphalt, after so many seconds of it. */
const spots=(seconds:number,takes=1,places=120)=>Array.from({length:places},(_,i)=>valueOf(firstDrops(vec2(odd(i,1)*3,odd(i,2)*3),float(seconds/120*.9*takes),float(.0015),lot,float(.5+(odd(i,3)+odd(i,4)+odd(i,5)-1.5)*.35)))[0])
const mean=(all:number[])=>all.reduce((a,b)=>a+b)/all.length
// A film speeded up 28 times looked like a street that turned black within two seconds.
test('the first drops can be counted, cover half of a street after a quarter of a minute and all of it before a minute is over',()=>{
  assert.ok(mean(spots(4))<.05)
  const half=mean(spots(15))
  assert.ok(half>.3&&half<.65,`${half}`)
  assert.ok(Math.min(...spots(20))<.05,'some of it is still dry')
  assert.ok(Math.min(...spots(50))>.95)
})
// Slabs turned white between dry and wet: the film mirrored the pale sky while the stone below it was not dark yet.
test('the stone gets dark before it mirrors, and is at no step of the way brighter than when it was dry',()=>{
  const before=begins.value
  begins.value=1
  try{
    for(const takes of [.6,1,1.25]){
      const steps=Array.from({length:25},(_,i)=>({t:i*5,dark:spots(i*5,takes,40)}))
      for(const film of [0,1]){let last=1;for(const {t,dark} of steps){
        const closes=valueOf(shines(float(t/120*.9*takes)))[0],leaves=dark.map(v=>valueOf(damped(float(v),float(closes),float(film)))[0])
        if(closes>.01)assert.ok(Math.min(...dark)>.95,`mirrors after ${t} s and is not dark`)
        assert.ok(leaves.every(v=>v<=1))
        // Seen from above a closed film leaves some half of the light, and adds a little sky.
        const now=film?mean(leaves)*(1-closes)+.7*closes:mean(leaves)
        assert.ok(now<=1)
        if(film)assert.ok(mean(leaves)<=last+1e-6,`paler after ${t} s`)
        last=mean(leaves)
      }}
    }
  }finally{begins.value=before}
})

test('a wheel that takes the seat of another starts anew, until a step has run',()=>{
  const places=[new Vector4(),new Vector4()],shapes=[new Vector4(),new Vector4()],{seat,ran}=createSeats(places,shapes)
  const wheel=(id:string,x:number)=>({id,x,z:0,tx:1,tz:0,half:.1,speed:10,out:1}),fresh=()=>shapes.map(s=>s.w)
  seat([wheel('a',0)])
  seat([wheel('a',.2)])
  assert.deepEqual(fresh(),[1,0],'no step has run yet')
  ran()
  seat([wheel('a',.4)])
  assert.deepEqual(fresh(),[0,0])
  seat([wheel('b',40),wheel('a',.6)])
  assert.deepEqual(fresh(),[0,1])
  ran()
  seat([wheel('b',40.2)])
  ran()
  seat([wheel('b',40.4),wheel('c',80)])
  assert.deepEqual([places[0].x,...fresh()],[80,1,0],'the seat of a wheel that left')
  ran()
  seat([wheel('b',90),wheel('c',80.2)])
  assert.deepEqual(fresh(),[0,1],'one that jumped')
})
