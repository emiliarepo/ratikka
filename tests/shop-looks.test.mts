import {Color} from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createFitter} from '../web/town/buildings/residential/units.js'
import {HEAD,fitOut,freeSpot} from '../web/town/buildings/shopfronts/fitout.js'
import {claim} from '../web/town/buildings/shopfronts/index.js'
import {LIGHTS,buildsOf,looksOf} from '../web/town/buildings/shopfronts/looks.js'
import {NIGHTLONG,FIRST,LONE,PLANS,createHours,firstGlow,glowAt,guarded,named,planOf,spills,trades} from '../web/render/shop-hours.js'
import {TRADES,tradeOf} from '../web/town/buildings/shopfronts/room.js'
import {SCRAWLS,scrawlOf} from '../web/town/buildings/shopfronts/atlas.js'
import {traderAt,traders} from '../web/town/buildings/shopfronts/names.js'
import {canWrite} from '../web/town/streets/clutter/letters.js'

const kinds=['cafe','clothes','florist','books','hairdresser','restaurant','optician','bakery','shoes','supermarket','shop']
test('neighbours never share their paint, their light, their letters or what burns after closing time',()=>{
  for(let start=0;start<400;start+=7){
    const shops=Array.from({length:9},(_,i)=>({kind:kinds[(start+i*(1+start%4))%kinds.length],id:'v'+(start*131+i*17)})),looks=looksOf(shops)
    for(let i=1;i<looks.length;i++){
      for(const part of ['paint','light','face'] as const)assert.notEqual(looks[i][part],looks[i-1][part],`${shops[i-1].kind} beside ${shops[i].kind}: ${part}`)
      assert.notEqual(firstGlow(looks[i].plan),firstGlow(looks[i-1].plan),`${shops[i-1].kind} beside ${shops[i].kind}`)
    }
    assert.deepEqual(looksOf(shops.map(s=>({...s}))),looks,'a street looks the same every day')
  }
  const [pub,chemist]=['pub','pharmacy'].map(kind=>Array.from({length:40},(_,i)=>looksOf([{kind,id:'n'+i}])[0]))
  assert.ok(pub.every(l=>l.cool<.5)&&chemist.every(l=>l.cool>.8))
})

test('no invented shop stands twice in the same stretch of street',()=>{
  assert.equal(new Set(traders.map(([,name])=>name)).size,traders.length)
  for(const [x,z] of [[0,0],[-312,-1007],[4123,-6890]])for(let dx=-75;dx<=75;dx+=3)for(let dz=-75;dz<=75;dz+=3)
    if(Math.hypot(dx,dz)<78&&Math.max(Math.abs(dx),Math.abs(dz))>9.9)assert.notEqual(traderAt(x,z),traderAt(x+dx,z+dz),`${dx}, ${dz}`)
  for(let i=0;i<traders.length;i++)assert.notEqual(traders[i][0],traders[(i+1)%traders.length][0],traders[i][1])
})
test('a street at nine, at eleven and at three has other windows lit',()=>{
  assert.equal(LIGHTS.length,6)
  // About as many of each kind as there are in the city.
  const city={restaurant:37,hairdresser:29,beauty:12,fast_food:10,pub:9,convenience:9,cafe:7,clothes:12,florist:2,books:3,pharmacy:3,optician:2,shop:20}
  const plans=Object.entries(city).flatMap(([kind,share])=>Array.from({length:share*7},(_,n)=>planOf(kind,n*13)))
  const share=(hour:number,...glows:readonly string[])=>plans.filter(plan=>glows.includes(glowAt(plan,hour))).length/plans.length
  assert.equal(share(15,'open'),1)
  const [nine,eleven,three]=[21,23,27].map(hour=>({open:share(hour%24,'open'),full:share(hour%24,'full'),dark:share(hour%24,'dark')}))
  assert.ok(nine.open>.35&&nine.open<.6&&nine.full>.08,JSON.stringify(nine))
  assert.ok(eleven.open>.1&&eleven.open<nine.open*.7&&eleven.dark>nine.dark,JSON.stringify(eleven))
  assert.ok(three.open<.06&&three.full>.02&&three.full<eleven.full&&three.dark>.5&&three.dark<.8,JSON.stringify(three))
})

test('no name burns over a black window',()=>{
  for(const kind of [...kinds,'pub','fast_food','bicycle','pharmacy','bank'])for(let n=0;n<16;n++)for(let hour=0;hour<24;hour+=.25){
    const plan=planOf(kind,n)
    assert.ok(!named(plan,hour)||!['dark','lamp'].includes(glowAt(plan,hour)),`${kind} ${n} at ${hour}`)
  }
})

test('the lamps of a gateway burn all night',()=>{
  for(let hour=0;hour<24;hour+=.25)assert.equal(spills(NIGHTLONG,hour),1,`at ${hour}`)
  assert.equal(spills(NIGHTLONG,2),1)
})

test('each kind of shop keeps its own hours',()=>{
  const all=(kind:string,test:(plan:number)=>boolean)=>Array.from({length:40},(_,n)=>planOf(kind,n)).every(test)
  assert.ok(all('restaurant',p=>trades(p,21)&&!trades(p,3)&&!trades(p,8)))
  assert.ok(all('pub',p=>trades(p,.5)&&!trades(p,5)))
  assert.ok(all('convenience',p=>trades(p,20.5)&&!trades(p,23.5)&&glowAt(p,3)!=='dark'))
  assert.ok(all('hairdresser',p=>trades(p,16)&&!trades(p,20)))
  assert.ok(all('pharmacy',p=>['full','lamp'].includes(glowAt(p,3))))
  // The share of a city of shops without names keeps its rule.
  assert.ok(trades(1,3)&&!trades(.1,23)&&spills(1,3)===1&&spills(.1,23)===.2)
  const ids=Array.from({length:1900},(_,n)=>n),barred=(kind:string)=>ids.filter(n=>guarded(kind,n)).length/ids.length
  assert.ok(barred('jewelry')>.6&&barred('clothes')<.09&&barred('cafe')===0&&barred('hairdresser')===0)
})

test('the shaders get what burns now, and one lamp in each shop to leave on',()=>{
  const hours=createHours()
  hours.set(23,1)
  for(let plan=FIRST;plan<FIRST+50;plan++){
    if(plan>=PLANS)break
    const {x,y,z,w}=hours.rows[plan]
    assert.ok(x>=0&&x<=1&&y<=1&&z<=1&&w>=0&&w<=3)
  }
  assert.deepEqual(hours.rows[1].toArray(),[1,1,1,1])
  const lamp=Array.from({length:8},(_,n)=>planOf('shop',n)).find(p=>glowAt(p,23)==='lamp'&&!named(p,23))
  assert.ok(lamp)
  assert.ok(Math.abs(hours.rows[lamp].w-2.06)<1e-6&&hours.rows[lamp].x>.99===false)
  hours.set(13,0)
  assert.deepEqual(hours.rows[lamp].toArray(),[1,1,1,1])
  for(let seed=0;seed<9;seed++){
    const fitter=createFitter()
    fitOut(fitter,{spot:(u,up=0)=>[u,up,0,1,0],width:7,count:3,trade:1,kind:'clothes',seed,paint:0,timber:false,awning:0,build:{sign:'stone',porch:false},stone:new Color(.3,.3,.3),look:{light:1,plan:lamp},grille:true,chance:.3,depth:()=>true})
    const at=(fitter.units[0].bay[1]%1-.5)*LONE
    assert.equal(fitter.units.filter(u=>u.part==='spot'&&Math.abs(u.bay[3]-at)<.01).length,1)
    assert.ok(fitter.units.every(u=>Math.floor(u.bay[1])===lamp))
    assert.equal(fitter.units.filter(u=>u.part==='grille').length,1)
  }
})

test('what stands in a shop stays inside, between the stage and the back wall, and leaves the door free',()=>{
  const taken:number[]=[]
  for(let trade=0;trade<TRADES.length;trade++)for(const width of [2.6,4.2,6.6,9])for(let seed=0;seed<8;seed++)for(const side of [-1,1]){
    let end=0
    const fitter=createFitter()
    fitOut(fitter,{spot:(u,up=0)=>[u,up,0,1,0],width,count:3,trade,kind:'shop',seed,paint:0x293f56,timber:false,awning:0,build:{sign:'stone',porch:seed%2===0},stone:new Color(.3,.3,.3),door:{wide:1.1,side},look:{light:1,plan:2+2},chance:.3,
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
  fitOut(shoes,{spot:(u,up=0)=>[u,up,0,1,0],width:8,count:3,trade:1,kind:'shoes',seed:2,paint:0,timber:false,awning:0,build:{sign:'stone',porch:false},stone:new Color(.3,.3,.3),look:{light:1,plan:2+2},chance:.3,depth:()=>true})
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
    fitOut(fitter,{spot:(u,up=0)=>[u,up,0,1,0],width:8,count:3,trade:['cafe','clothes','food','books'].indexOf(kind),kind,seed,paint:0,timber:false,awning:2,build:{sign:'sheet',porch:true},stone:new Color(.3,.3,.3),door:{wide:1.1,side:1},look:{light:1,plan:2+2},chance:.3,depth:()=>true})
    for(const season of ['spring','summer','autumn','winter'])assert.ok(fitter.units.some(u=>u.season===season),season)
    assert.ok(fitter.units.some(u=>u.part==='lintel'),'a band of stone hides the windows over the glass')
    assert.ok(fitter.units.filter(u=>u.part==='bust').length<=4)
    assert.equal(fitter.units.filter(u=>u.opening).length,fitter.units.filter(u=>/^(bay|porch)/.test(u.part)).length,'one hole in the wall for each pane, and one before the door')
  }
})

test('paper on the glass hangs beside the figures and the prices, or nowhere',()=>{
  assert.equal(freeSpot(0,-1.3,1.3,.21,[]),0)
  const spot=freeSpot(0,-1.3,1.3,.21,[[.1,.3],[-.7,.3]])!
  assert.ok(Math.abs(spot-.61)<1e-9,`${spot}`)
  assert.equal(freeSpot(0,-.6,.6,.21,[[0,.3]]),undefined)
  const fitter=createFitter(),front=fitOut(fitter,{spot:(u,up=0)=>[u,up,0,1,0],width:9,count:3,trade:TRADES.indexOf('clothes'),kind:'clothes',seed:3,paint:0,timber:false,awning:0,build:{sign:'stone',porch:false},stone:new Color(.3,.3,.3),look:{light:1,plan:2+2},chance:.3,depth:()=>true})
  const busts=fitter.units.filter(u=>u.part==='bust'||u.part==='tag').map(u=>u.matrix.elements[12]).sort((a,b)=>a-b)
  assert.ok(busts.length>1)
  assert.deepEqual(front.figures.map(([middle])=>middle).sort((a,b)=>a-b).map(v=>v.toFixed(4)),busts.map(v=>v.toFixed(4)))
})

test('where people eat, wait or buy food the floor runs up to the glass, and a dress still stands on its stage',()=>{
  const front=(kind:string,seed:number,room=true)=>{
    const fitter=createFitter(),made=fitOut(fitter,{spot:(u,up=0)=>[u,up,0,1,0],width:7,count:3,trade:tradeOf(kind,seed),kind,seed,paint:0,timber:false,awning:0,build:{sign:'stone',porch:false},stone:new Color(.3,.3,.3),door:{wide:1.1,side:1},look:{light:1,plan:2+2},chance:.3,depth:()=>room})
    return {...made,parts:new Set(fitter.units.map(u=>u.part)),units:fitter.units}
  }
  const shows={restaurant:['dinner'],pub:['dinner'],fast_food:['ledge'],hairdresser:['waiting','care'],beauty:['waiting','care'],convenience:['crates','baskets']}
  for(const [kind,wanted] of Object.entries(shows))for(let seed=0;seed<6;seed++){
    const {parts,low,units}=front(kind,seed)
    assert.ok([...parts].some(p=>p.startsWith('ground-'))&&![...parts].some(p=>p.startsWith('stage-')||p==='bust'),kind)
    assert.ok(low&&parts.has('bay-low')&&wanted.every(p=>parts.has(p)),`${kind} ${seed}: ${[...parts].join()}`)
    // All of it stands clear of the door at the right end.
    for(const u of units.filter(u=>wanted.includes(u.part)))assert.ok(u.bay[3]>-3.5&&u.bay[3]<2.4,`${u.part} at ${u.bay[3]}`)
    // The same floor behind the door, at the window and in the room.
    const coats=units.filter(u=>/^(ground-|lobby|room-)/.test(u.part)).map(u=>u.coat.getHex())
    assert.equal(new Set(coats).size,1)
  }
  assert.ok(front('clothes',1).parts.has('stage-metal')&&!front('clothes',1).low)
  assert.ok(front('restaurant',1,false).parts.has('stage-metal'),'without a room the window needs its stage')
  assert.ok([0,1,2,3].some(seed=>front('clothes',seed).parts.has('tag')))
})

test('a shop that nobody has rented is dark at noon and in the evening',()=>{
  for(let n=0;n<20;n++)for(const hour of [0,9,13,20])assert.equal(glowAt(planOf('empty',n),hour),'dark')
  assert.ok(!guarded('empty',3))
})
