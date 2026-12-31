import {test} from 'node:test'
import assert from 'node:assert/strict'
import {startGraphics} from '../web/render/levels.js'
import {ruts,rutDepth,rutSide} from '../web/render/ruts.js'
import {Texture} from 'three'
import type {Heap} from '../web/life/winter/banks.js'
import type {Tile} from '../web/town/ground/spatial.js'

startGraphics(5)
const {createWinterDay,fresh,laden,meltwater,SUNKEN}=await import('../web/render/winter-day.js')
const {blanket}=await import('../web/vehicles/cars/blanket.js'),{coachworks}=await import('../web/vehicles/cars/coachwork.js')
const {skyUniforms}=await import('../web/render/weather.js')
const {wheelTracks}=await import('../web/town/ground/ruts.js')
const {bankSurface,createBanks,layBanks,ploughTile,railMap}=await import('../web/life/winter/banks.js')

type Sky=Parameters<ReturnType<typeof createWinterDay>['step']>[1]
const winter=(hour:number,weather:Sky['weather'],spell?:Sky['spell']):Sky=>({hour,season:'winter',weather,spell})
/** Passes `minutes` of a sky in steps of a frame, and tells how white the street is then. */
function pass(day:ReturnType<typeof createWinterDay>,minutes:number,sky:Sky,hz=15){
  for(let i=0;i<minutes*60*hz;i++)day.step(1/hz,sky)
  return fresh.value
}

test('snow stays on signs and boughs for hours after the street is clear, and some of it all winter',()=>{
  const day=createWinterDay()
  day.step(0,winter(9,'clouds'))
  assert.equal(laden.value,SUNKEN)
  day.step(0,winter(9,'snow'))
  pass(day,5,winter(9,'snow'))
  assert.equal(laden.value,1)
  assert.equal(pass(day,25,winter(10,'clouds')),0)
  assert.ok(laden.value>.8,'half an hour later it still lies there')
  pass(day,240,winter(12,'clouds'),1)
  assert.equal(laden.value,SUNKEN)
  day.step(1,{...winter(12,'clouds'),season:'spring'})
  assert.equal(laden.value,0)
})

test('snowfall buries a street in minutes, and ploughs, wheels and feet need longer to bring the stone back',()=>{
  const day=createWinterDay()
  day.step(0,winter(9,'clouds'))
  assert.equal(fresh.value,0,'a street without snowfall is cleared')
  assert.ok(pass(day,3,winter(9,'snow'))>.5)
  const white=pass(day,4,winter(9,'snow'))
  assert.equal(white,1)
  assert.ok(pass(day,5,winter(9,'clouds'))>.6)
  assert.equal(pass(day,15,winter(9,'clouds')),0)
  day.reset()
  day.step(0,winter(9,'snow'))
  assert.ok(fresh.value>.5,'a ride that starts in snowfall finds snow')
  day.step(1/60,{...winter(9,'snow'),season:'summer'})
  assert.equal(fresh.value,0)
})

test('it is white after the same time at 15 and 60 pictures a second',()=>{
  const at=(hz:number)=>{const day=createWinterDay();day.step(0,winter(9,'clouds'));return pass(day,2,winter(9,'snow'),hz)}
  assert.ok(Math.abs(at(15)-at(60))<.005)
})

test('noon thaws the street and night freezes it again',()=>{
  const wet=(hour:number)=>meltwater({hour,season:'winter',weather:'clouds'})
  assert.ok(wet(13)>wet(4)+.15,`${wet(13)} at noon, ${wet(4)} at night`)
  for(let hour=0;hour<24;hour++)assert.ok(wet(hour)>=0&&wet(hour)<=.9)
})

// A street along z=64 to 76 with pavements on both sides, a crossing at x=60 and a door at x=120.
function street(){
  const dim=196,ground=new Uint8Array(dim*dim)
  for(let k=0;k<192;k++)for(let i=0;i<192;i++)ground[(k+1)*dim+i+1]=k>=64&&k<76?7:k>=58&&k<82?6:0
  return {key:'0_0',x:0,z:0,dim,factor:1,h:new Int16Array(193*193),ground,blocked:new Uint8Array(Math.ceil(193**2/8)),
    props:[['zebra',60,0,70,0,12,1]]} as unknown as Tile
}

test('a ledge of snow lies along both kerbs, broken at the crossing and before a door',()=>{
  const lay=(doors:Parameters<typeof ploughTile>[5])=>{
    const work=ploughTile(street(),railMap({}),undefined,undefined,[],doors)
    for(;;){const step=work.next();if(step.done)return step.value}
  }
  const heaps=lay([{x:120,z:82,nx:0,nz:-1}]),covered=(near:Heap[],x:number)=>near.some(h=>h.next&&h.high+h.next.high>0&&Math.min(h.x,h.next.x)<=x&&Math.max(h.x,h.next.x)>=x)
  for(const far of [false,true]){
    const side=heaps.filter(h=>h.z>70===far)
    let lies=0
    for(let x=4;x<188;x++)if(covered(side,x))lies++
    assert.ok(lies>130,`${lies} of 184 m have a ledge`)
    assert.ok(!covered(side,60),'it blocks the crossing')
    assert.equal(covered(side,120),!far&&covered(lay([]).filter(h=>h.z<70),120),'only the pavement with the door has a gap there')
  }
})

test('the ledge runs on in one piece and hardly changes its height from one step to the next',()=>{
  const runs=layBanks(street(),railMap({})).filter(h=>h.x>4&&h.x<186&&h.next&&h.high>0&&h.next.high>0)
  assert.ok(runs.length>100)
  // Only the tongues at its ends are low.
  assert.ok(runs.filter(h=>h.high<.12).length<runs.length*.12)
  for(const {x,y,high,next} of runs){
    assert.equal(y,0,`it sinks into the pavement at ${x}`)
    assert.ok(high>.02&&Math.abs(high-next!.high)<.2,`${high} m and then ${next!.high} m at ${x}`)
  }
})

/** How hard wheels have pressed the snow of some streets, at a place. */
function tracks(streets:unknown[][]){
  const here={x:90,y:20,z:70}
  const tile={version:1,i:0,k:0,edgePixels:null,buildings:[],plants:[],key:'0_0',x:0,z:0,dim:194,factor:1,h:new Int16Array(193**2).fill(300),ground:new Uint8Array(194**2).fill(7),
    blocked:new Uint8Array(4657),walls:[],rails:[],props:[],streets} as unknown as Tile
  while(!wheelTracks(new Map([['0_0',tile]]),here,true,undefined,undefined,undefined,{whole:true}));
  return {here,mark:(x:number,z:number)=>ruts.image.data![rutDepth*(Math.floor((z-here.z+64)*4)*rutSide+Math.floor((x-here.x+64)*4))]/255}
}

test('few cars keep two bare tracks in a lane of a cleared street, and many roll it bare here and there',()=>{
  const street=(rank:number)=>{
    const {mark}=tracks([[rank,0,2,1,50,0,[9000,2000,320,320,0,10000,0,0],[],[],[]]]),widths:number[]=[]
    let apart=0,before:number[]|undefined
    for(let z=40;z<100;z++){
      const bare:number[]=[],runs:number[][]=[]
      for(let x=84;x<96;x+=.25)if(mark(x,z)>.3)bare.push(x)
      for(const x of bare)if(x-(runs.at(-1)?.at(-1)??-9)>.3)runs.push([x]);else runs.at(-1)!.push(x)
      if(runs.length===4)apart++
      for(const run of runs)if(before&&run.length>3)assert.ok(run.some(x=>before!.some(o=>Math.abs(o-x)<=.5)),`a track begins out of nothing at ${run[0]}, ${z}`)
      before=bare
      widths.push(bare.length/4)
    }
    return {apart,least:Math.min(...widths),most:Math.max(...widths),mean:widths.reduce((a,b)=>a+b)/widths.length}
  }
  const quiet=street(3),busy=street(5)
  assert.ok(quiet.apart>=48,`${quiet.apart} of 60 m have two tracks in each lane of a quiet street`)
  assert.ok(busy.mean>quiet.mean+.7,`${busy.mean} m of a busy street are bare, and ${quiet.mean} m of a quiet one`)
  for(const {least,most} of [quiet,busy])assert.ok(least>=1.5&&most<=6.5&&most-least>=1.5,`between ${least} and ${most} m are bare`)
})

test('tracks run on through a short piece of street whose lanes lie elsewhere at each of its ends',()=>{
  const south=(from:number,to:number,count:number,right:number)=>[5,2,count,count,40,0,[9000,from*100,370,right,0,(to-from)*100,0,0],[],[],[]]
  const {mark}=tracks([south(20,60,2,370),south(60,72,2,700),south(72,120,3,700)])
  let last=NaN
  for(let z=30;z<110;z+=.25){
    let hard=0,where=0
    // The lane on the right is the busiest.
    for(let x=82;x<96;x+=.25)if(mark(x,z)>hard){hard=mark(x,z);where=x}
    const next=[-.25,0,.25].map(d=>mark(last+d,z))
    if(last)assert.ok(Math.max(...next)>.3,`the track at ${last} breaks off at ${z}`)
    last=last?last+[-.25,0,.25][next.indexOf(Math.max(...next))]:where
  }
})

test('a foot on the ledge stands on the snow, and beside it on the ground',()=>{
  const tile=street(),banks=createBanks({...skyUniforms(),grains:{value:new Texture()}},{}),crest=layBanks(tile,railMap({})).find(h=>h.high>.2&&h.next&&h.x>8)!
  banks.update({x:crest.x,z:crest.z},new Map([['0_0',{tile}]]),true,false,0)
  const top=bankSurface(tile,crest.x,crest.y,crest.z)
  assert.ok(top>crest.y+.05&&top<crest.y+crest.high+.05,`${top-crest.y} m on a ledge of ${crest.high} m`)
  assert.equal(bankSurface(tile,crest.x,0,70),0)
  banks.dispose()
})

test('snow lies thick on a parked car, with a round rim, and slides off its steep sides',()=>{
  for(const car of coachworks){
    const {position,lie}=blanket(car).attributes,drawn=new Set(blanket(car).index!.array)
    let thick=0,roof=0
    for(const i of drawn){
      assert.ok(Math.abs(position.getX(i))<=car.w+.08&&Math.abs(position.getZ(i))<=car.l+.08,'it hangs beside the car')
      if(lie.getX(i)>.8){thick++;roof=Math.max(roof,position.getY(i))}
    }
    assert.ok(thick*.075**2>1.5,`${(thick*.075**2).toFixed(1)} m² of thick snow`)
    assert.ok(roof>car.roof-.05&&roof<car.roof+.09,`the roof is at ${car.roof} m and its snow at ${roof} m`)
  }
})
