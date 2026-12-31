import {Color} from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createFitter} from '../web/town/buildings/residential/units.js'
import {HEAD,fitOut,freeSpot} from '../web/town/buildings/shopfronts/fitout.js'
import {claim} from '../web/town/buildings/shopfronts/index.js'
import {LIGHTS,NIGHTS,buildsOf,looksOf} from '../web/town/buildings/shopfronts/looks.js'
import {TRADES} from '../web/town/buildings/shopfronts/room.js'
import {SCRAWLS,scrawlOf} from '../web/town/buildings/shopfronts/atlas.js'
import {canWrite} from '../web/town/streets/clutter/letters.js'

const kinds=['cafe','clothes','florist','books','hairdresser','restaurant','optician','bakery','shoes','supermarket','shop']
test('neighbours never share their paint, their light, their letters or what burns after closing time',()=>{
  for(let start=0;start<400;start+=7){
    const shops=Array.from({length:9},(_,i)=>({kind:kinds[(start+i*(1+start%4))%kinds.length],id:'v'+(start*131+i*17)})),looks=looksOf(shops)
    for(let i=1;i<looks.length;i++)for(const part of ['paint','light','face','night'] as const)assert.notEqual(looks[i][part],looks[i-1][part],`${shops[i-1].kind} beside ${shops[i].kind}: ${part}`)
    assert.deepEqual(looksOf(shops.map(s=>({...s}))),looks,'a street looks the same every day')
  }
  const [pub,chemist]=['pub','pharmacy'].map(kind=>Array.from({length:40},(_,i)=>looksOf([{kind,id:'n'+i}])[0]))
  assert.ok(pub.every(l=>l.cool<.5)&&chemist.every(l=>l.cool>.8))
})

test('a closed shop keeps some of its lamps, and never all of them',()=>{
  for(const [window,room] of NIGHTS)assert.ok(window+room>.2&&window<.8&&room<.5)
  assert.equal(LIGHTS.length,6)
})

test('what stands in a shop stays inside, between the stage and the back wall, and leaves the door free',()=>{
  const taken:number[]=[]
  for(let trade=0;trade<TRADES.length;trade++)for(const width of [2.6,4.2,6.6,9])for(let seed=0;seed<8;seed++)for(const side of [-1,1]){
    let end=0
    const fitter=createFitter()
    fitOut(fitter,{spot:(u,up=0)=>[u,up,0,1,0],width,count:3,trade,kind:'shop',seed,paint:0x293f56,timber:false,awning:0,build:{sign:'stone',porch:seed%2===0},stone:new Color(.3,.3,.3),door:{wide:1.1,side},shuts:.5,look:{light:1,night:2},chance:.3,
      depth:(_,to)=>to<4&&(end=to)>0})
    const inside=fitter.units.filter(u=>u.wall),name=`${TRADES[trade]} of ${width} m, ${seed}`
    assert.ok(inside.some(u=>u.part.startsWith('room-')),name)
    assert.ok(inside.length>5&&inside.length<75,`${name}: ${inside.length} parts`)
    taken.push(inside.length)
    for(const {part,matrix:{elements:m},size:[w]} of inside){
      const turned=Math.abs(m[2])>.5,half=turned?.05:w/2
      assert.ok(Math.abs(m[12])+half<width/2+.06,`${name}: ${part} at ${m[12]}`)
      assert.ok(m[14]<.01&&-m[14]<end+.01,`${name}: ${part} ${m[14]}`)
      if(/^(gondola|setting|foldtable|booktable|counter|case|stool|tree)/.test(part))assert.ok(side*m[12]+half<width/2-.1||-m[14]>1.4,`${name}: ${part} blocks the door`)
    }
  }
  const shoes=createFitter()
  fitOut(shoes,{spot:(u,up=0)=>[u,up,0,1,0],width:8,count:3,trade:1,kind:'shoes',seed:2,paint:0,timber:false,awning:0,build:{sign:'stone',porch:false},stone:new Color(.3,.3,.3),shuts:.5,look:{light:1,night:2},chance:.3,depth:()=>true})
  assert.ok(shoes.units.some(u=>u.part==='shelf-shoes')&&!shoes.units.some(u=>u.part==='bust'),'a shoe shop sells shoes')
  assert.ok(new Set(taken).size>12,'the shops differ')
  assert.ok(HEAD>2.5)
})

test('two shops round a corner never take the same room, and none reaches out of its house',()=>{
  const house=[[[[0,0],[20,0],[20,20],[0,20]],[[9,9],[11,9],[11,11],[9,11]]]] as [number,number][][][],taken:(readonly (readonly [number,number])[])[]=[],free=claim(house,taken)
  assert.ok(free([[1,0.1],[1,4],[8,0.1],[8,4]]))
  assert.ok(!free([[.1,1],[4,1],[.1,8],[4,8]]),'round the corner')
  assert.ok(free([[.1,1],[.9,1],[.1,8],[.9,8]]),'a shallow one fits')
  assert.ok(free([[8.1,.1],[8.1,4],[15,.1],[15,4]]),'the next in the row')
  assert.ok(!free([[1,17],[1,21],[8,17],[8,21]]),'through the back wall')
  assert.ok(!free([[8.5,10],[10,10],[8.5,15],[10,15]]),'into the yard')
  assert.equal(taken.length,3)
})

test('every note on a door can be written by hand',()=>{
  for(const line of SCRAWLS.flat())assert.ok(canWrite(line),line)
  // The number of an address takes 32 bits.
  for(const n of [-1,-7,2**31-1,2**31+5,2**32-1,2**32+9])for(const bakes of [true,false])assert.ok(SCRAWLS[scrawlOf(bakes,n)],String(n))
  for(let i=0;i<40;i++)assert.ok(!SCRAWLS[scrawlOf(false,i)].join().includes('PULLAA'),'no buns at a florist')
})

test('fronts of a street are built in four ways, fewer than half have an awning, and most of those are plain',()=>{
  const count=new Map<unknown,number>(),add=(what:unknown)=>count.set(what,(count.get(what)??0)+1),of=(what:unknown)=>count.get(what)??0
  let all=0
  for(const age of ['jugend','classic','functional','modern','timber'] as const)for(let start=0;start<200;start+=3){
    const shops=Array.from({length:8},(_,i)=>({kind:kinds[(start+i*5)%kinds.length],id:'v'+(start*7919+i*104729)})),looks=looksOf(shops),builds=buildsOf(shops,age)
    for(let i=0;i<8;i++){
      all++
      for(const what of [builds[i].sign,builds[i].porch&&'porch','awning '+looks[i].awning])add(what)
      if(i)assert.notEqual(builds[i].sign,builds[i-1].sign)
      if(i&&looks[i].awning)assert.equal(looks[i-1].awning,0,'never two awnings side by side')
    }
  }
  for(const sign of ['board','slim','sheet','stone'])assert.ok(of(sign)>all*.1,`${sign}: ${of(sign)} of ${all}`)
  assert.ok(of('porch')>all*.12&&of('porch')<all*.5)
  assert.ok(of('awning 1')>of('awning 2')&&of('awning 2')>0&&of('awning 1')+of('awning 2')<all*.45)
})

test('a window shows its goods in groups with space between, and changes with the season',()=>{
  for(let seed=0;seed<12;seed++)for(const kind of ['clothes','cafe','books']){
    const fitter=createFitter()
    fitOut(fitter,{spot:(u,up=0)=>[u,up,0,1,0],width:8,count:3,trade:['cafe','clothes','food','books'].indexOf(kind),kind,seed,paint:0,timber:false,awning:2,build:{sign:'sheet',porch:true},stone:new Color(.3,.3,.3),door:{wide:1.1,side:1},shuts:.5,look:{light:1,night:2},chance:.3,depth:()=>true})
    for(const season of ['spring','summer','autumn','winter'])assert.ok(fitter.units.some(u=>u.season===season),season)
    assert.ok(fitter.units.some(u=>u.part==='lintel'),'a band of stone hides the windows over the glass')
    assert.ok(fitter.units.filter(u=>u.part==='bust').length<=4)
    assert.equal(fitter.units.filter(u=>u.opening).length,fitter.units.filter(u=>/^(bay|porch)/.test(u.part)).length,'one hole in the wall for each pane, and one before the door')
  }
})

test('paper on the glass hangs beside the figures, or nowhere',()=>{
  assert.equal(freeSpot(0,-1.3,1.3,.21,[]),0)
  const spot=freeSpot(0,-1.3,1.3,.21,[[.1,.3],[-.7,.3]])!
  assert.ok(Math.abs(spot-.61)<1e-9,`${spot}`)
  assert.equal(freeSpot(0,-.6,.6,.21,[[0,.3]]),undefined)
  const fitter=createFitter(),front=fitOut(fitter,{spot:(u,up=0)=>[u,up,0,1,0],width:9,count:3,trade:TRADES.indexOf('clothes'),kind:'clothes',seed:3,paint:0,timber:false,awning:0,build:{sign:'stone',porch:false},stone:new Color(.3,.3,.3),shuts:.5,look:{light:1,night:2},chance:.3,depth:()=>true})
  const busts=fitter.units.filter(u=>u.part==='bust').map(u=>u.matrix.elements[12]).sort((a,b)=>a-b)
  assert.ok(busts.length>1)
  assert.deepEqual(front.figures.map(([middle])=>middle).sort((a,b)=>a-b).map(v=>v.toFixed(4)),busts.map(v=>v.toFixed(4)))
})
