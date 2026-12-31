import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,ShapeUtils,Vector2,Vector3} from 'three'
import {createFleet} from '../web/life/traffic/flow/fleet.js'
import {buildingKit} from '../web/town/buildings/index.js'
import {frontLights,type StreetRow} from '../web/town/buildings/shopfronts/model.js'
import {trades} from '../web/render/shop-hours.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {FULL,beamSide} from '../web/render/gpu/beam.js'
import {cabGlow,darkCar,overhead,passBy,passing,Lamplight,WINDOW} from '../web/render/gpu/lamplight.js'
import {easedLamps,mirroredLamps} from '../web/render/lamplight.js'
import {cabBeams,eachLamp,eachShop,lit,poolAt,pooled,window as shopWindow,type Lamp,type LightCity} from '../web/render/optics/lamps.js'
import {lampTint} from '../web/town/streets/lamp-colour.js'

test('the nearest street lamp shines into a saloon and has faded before the next one takes over',()=>{
  const glow=(z:number)=>{
    darkCar()
    for(const pole of [0,30,60])passBy(new Vector3(0,2,z),7,9.5,pole,60)
    return passing.value.toArray()
  }
  const [x,y,z,beside]=glow(28)
  assert.deepEqual([x,y,z],[7,7.5,2])
  const [,,,late]=glow(38),[,,,between]=glow(44.9)
  assert.ok(beside>late&&late>between&&between<beside*.03,[beside,late,between].join())
  darkCar()
  assert.equal(passing.value.w,0)
})

test('only nearby overhead lamps light the cab, fading between poles',()=>{
  const eye=new Vector3(0,2,0),glow=cabGlow.value
  glow.set(0,0,0,0)
  overhead(eye,0,2,1,16,130)
  overhead(eye,0,8,31,16,130)
  assert.equal(glow.w,0)
  overhead(eye,-4,8,0,16,130)
  assert.ok(glow.x<0 && glow.y>0)
  const power=glow.w
  overhead(eye,4,8,0,16,130)
  assert.equal(glow.x,0)
  assert.equal(glow.w,2*power)
  glow.set(0,0,0,0)
  overhead(eye,-4,8,12,16,130)
  assert.ok(glow.w>0 && glow.w<power)
  glow.set(0,0,0,0)
})

// The first part of the picture holds two lamps in each number, 1023 for none.
const listed=(lamps:Lamplight,point:number)=>[...lamps.picture.image.data!.slice(point*4,point*4+4)].flatMap(n=>[n%1024,Math.floor(n/1024)]).filter(id=>id<1023)
const square=(x:number,z:number)=>((Math.floor(z/8)+24)*48+Math.floor(x/8)+24)*2
const direction=(angle:number)=>48*48*2+Math.floor(((angle+2*Math.PI)%(2*Math.PI))/(2*Math.PI)*256)
const eye={x:0,y:2,z:0}

test('a lamp is listed in every square that it reaches and in no other',()=>{
  const lamps=new Lamplight()
  lamps.begin(eye)
  lamps.add(20,8,4,15,120,1,1,1,0)
  assert.equal(lamps.end(),true)
  assert.deepEqual(listed(lamps,square(20,4)),[0])
  assert.deepEqual(listed(lamps,square(33,4)),[0])
  assert.deepEqual(listed(lamps,square(44,4)),[])
  assert.deepEqual(listed(lamps,square(33,17)),[],'the corner of its reach')
  lamps.begin(eye)
  assert.equal(lamps.end(),false,'dark by day')
  assert.equal(lamps.lit.value,false)
})

test('a beam lights the road ahead and not behind',()=>{
  const lamps=new Lamplight()
  lamps.begin(eye)
  lamps.add(0,1,0,45,400,1,1,1,0,0)
  lamps.end()
  assert.deepEqual(listed(lamps,square(1,40)),[0])
  assert.deepEqual(listed(lamps,square(1,-20)),[])
  assert.deepEqual(listed(lamps,square(25,10)),[],'far beside it')
  // Among many lamps the road right before a tram keeps its beam, or the light would end in a line along a square.
  for(let i=0;i<40;i++)lamps.add(1,8,12,15,60,1,1,1,0)
  assert.ok(listed(lamps,square(1,12)).includes(0))
})

test('a beam fades to the sides on bright snow too, where the film shows a little light almost as bright as a lot',()=>{
  const seen=(degrees:number)=>{const light=40*beamSide(Math.cos(degrees*Math.PI/180));return light/(Math.max(light-.3,0)*1.2+light*.8+1)}
  for(let at=0;at<60;at++)assert.ok(seen(at)-seen(at+1)<.05,`${at} degrees: ${seen(at)} to ${seen(at+1)}`)
  assert.ok(seen(0)>.45&&seen(60)===0)
})

test('wet ground mirrors the nearest lamps in line with the eye',()=>{
  const lamps=new Lamplight()
  lamps.wet.value=1
  lamps.begin(eye)
  for(let i=0;i<10;i++)lamps.add(0,8,100-i*8,15,120,1,1,1,1)
  lamps.add(0,8,-20,15,120,1,1,1,0)
  // A headlight that faces the other way has nothing to mirror.
  lamps.add(-20,1,0,45,400,1,1,1,1,-Math.PI/2)
  lamps.add(20,1,0,45,400,1,1,1,1,-Math.PI/2)
  lamps.end()
  assert.deepEqual(listed(lamps,direction(0)),[9,8,7,6,5,4,3,2])
  assert.deepEqual(listed(lamps,direction(Math.PI)),[],'hidden behind a house')
  assert.deepEqual(listed(lamps,direction(-Math.PI/2)),[])
  assert.deepEqual(listed(lamps,direction(Math.PI/2)),[12])
  lamps.wet.value=0
  lamps.begin(eye)
  lamps.add(0,8,20,15,120,1,1,1,1)
  lamps.end()
  assert.deepEqual(listed(lamps,direction(0)),[],'dry ground')
})

test('houses report how high they stand and what colour their walls are',()=>{
  const ring:[number,number][]=[[-600,-400],[600,-400],[600,400],[-600,400]],tri:number[]=[]
  for(const face of ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[]))for(const v of face)tri.push(ring[v][0],781,ring[v][1])
  ring.forEach(([x,z],i)=>{
    const [a,c]=ring[(i+1)%4]
    tri.push(x,0,z,x,781,z,a,781,c,x,0,z,a,781,c,a,0,c)
  })
  const house={id:'one',kind:'timber',seed:3,floors:2,base:0,top:7.81,tri:new Int16Array(tri)}
  const mesh=buildingKit({}).build({x:-96,z:-96,buildings:[house]},new Set())
  const roofs=mesh?.userData.skyline as Float32Array
  const at=(x:number,z:number)=>roofs[Math.floor((z+96)/4)*48+Math.floor((x+96)/4)]
  assert.ok(Math.abs(at(1,1)-7.81)<.01)
  assert.ok(at(10,1)<0)
  assert.ok(at(1,9)<0)
  // Light that bounces off a wall takes its colour, which is kept as square roots.
  const walls=mesh?.userData.walls as Uint8Array,paint=mesh?.geometry.getAttribute('color')
  const wall=(x:number,z:number)=>[...walls.subarray((Math.floor((z+96)/4)*48+Math.floor((x+96)/4))*4).subarray(0,4)]
  const [r,g,b,known]=wall(1,4)
  assert.equal(known,255)
  const normal=mesh?.geometry.getAttribute('normal'),side=Array.from({length:normal?.count??0},(_,i)=>i).find(i=>Math.abs(normal?.getY(i)??1)<.3)??0
  for(const [seen,own] of [[r,paint?.getX(side)],[g,paint?.getY(side)],[b,paint?.getZ(side)]])assert.ok(Math.abs((seen!/255)**2-own!)<.02)
  assert.equal(wall(1,20)[3],0)
})

test('a full square keeps its brightest lamps, and a window lights nothing behind it',()=>{
  const lamps=new Lamplight()
  lamps.begin(eye)
  for(let i=0;i<16;i++)lamps.add(4,3,4,15,5,1,1,1,0)
  lamps.add(4,8,4,15,120,1,1,1,0)
  lamps.add(4,3,4,15,1,1,1,1,0)
  lamps.end()
  const ids=listed(lamps,square(4,4))
  assert.ok(ids.includes(16),'the street lamp has taken the place of a weak one')
  assert.ok(!ids.includes(17))
  lamps.begin(eye)
  lamps.add(4,3,4,15,60,1,1,1,0,WINDOW)
  lamps.end()
  assert.deepEqual(listed(lamps,square(4,12)),[0])
  assert.deepEqual(listed(lamps,square(4,-4)),[])
})

test('a shop with a name lights the pavement in front, and a pub stays open later than a café',()=>{
  const cafe={x:4,y:10,width:4,kind:'cafe',name:'Kahvila',id:'n23'},row:StreetRow={wall:[0,0,10,0],shops:[cafe],doors:[]}
  const [[x,y,z,,,,,,ahead],plan]=frontLights(row,cafe)[0]
  assert.deepEqual([x,y],[4,11.5])
  assert.ok(z>0&&z<1,'in front of the wall')
  const lamps=new Lamplight()
  lamps.begin(eye)
  lamps.add(x,y,z,8,120,1,1,1,0,ahead)
  lamps.end()
  assert.deepEqual(listed(lamps,square(4,5)),[0])
  assert.deepEqual(listed(lamps,square(4,-9)),[])
  assert.equal(ahead,WINDOW,'it shines out of the house and not into it')
  assert.equal(frontLights(row,{...cafe,width:8}).length,2,'a long front has more lamps')
  assert.ok(!trades(plan,22.5)&&trades(plan,16))
  const pub={...cafe,kind:'pub'}
  assert.ok(trades(frontLights({...row,shops:[pub]},pub)[0][1],23))
})

test('wet streets of a phone mirror six lamps ahead, a tail light among them, and none behind a house',()=>{
  const street=Array.from({length:10},(_,i):Lamp=>[4,9,20+i*12,18,150,1,1,1]),tail:Lamp=[0,1,30,7,4,1,.14,.08]
  const behind:Lamp=[4,9,-20,18,150,1,1,1],away:Lamp=[0,1,25,45,400,1,1,1,0],hidden:Lamp=[-9,9,14,18,150,1,1,1]
  const windows=Array.from({length:6},(_,i):Lamp=>[0,2.6,8+i*4,7.5,6,1,.9,.72])
  const lamps=[...street,...windows,tail,behind,away,hidden]
  const chosen=mirroredLamps(new Vector3(0,2,0),new Vector3(0,0,1),visit=>{for(const lamp of lamps)visit(...lamp)},x=>x<-5?0:1)
  assert.ok(chosen.length<=6)
  assert.ok(chosen.some(([lamp])=>lamp[2]===30&&lamp[6]===.14),'the tail light')
  assert.ok(chosen.some(([lamp])=>lamp[2]===20),'the nearest street lamp')
  assert.ok(chosen.every(([[,,,reach]])=>reach!==7.5),'no windows of a tram')
  assert.ok(chosen.every(([[x,,z,,watt]])=>z>0&&x>-5&&watt<400))
  assert.ok(chosen.every(([,share])=>share>0&&share<=1))
})

test('no lamp jumps in a wet street while a tram passes under them',()=>{
  let last=new Map<Lamp,number>()
  const ease=easedLamps()
  const lamps=Array.from({length:30},(_,i):Lamp=>[i%2?6:-6,9,i*22,18,150,1,1,1])
  for(let z=0;z<300;z+=1/6){
    const best=mirroredLamps(new Vector3(0,2,z),new Vector3(0,0,1),visit=>{for(const lamp of lamps)visit(...lamp)},(_x,_y,w)=>Math.floor(z/9)%3===w%3?0:1)
    assert.ok(best.length<=6)
    const now=new Map(ease(best,.05).map(([lamp,share])=>[lamps.find(l=>l[2]===lamp[2])!,share]))
    if(z)for(const lamp of lamps)assert.ok(Math.abs((now.get(lamp)??0)-(last.get(lamp)??0))<=.0501,`${lamp[2]} at ${z}`)
    last=now
  }
})

test('a passing tram leaves no ghost of its lamps on the road',()=>{
  const ease=easedLamps(),tram=(z:number):[Lamp,number][]=>[[[0,1,z,45,400,1,1,1,Math.PI],1],[[0,1,z+27,7,4,1,.14,.08],1]]
  ease(tram(50),.05)
  assert.deepEqual(ease(tram(49),.05),tram(49))
  assert.deepEqual(ease([],.05),[])
})

test('deck lights stay on in clear daylight, within reach of the approach',()=>{
  const lamp:Lamp=[0,5,0,8,35,1,.95,.84]
  const city:LightCity={layers:{landmarks:{visible:false},objects:{visible:false},buildings:{visible:false}},
    square:[],active:new Map(),eastTrack:{lamps:[lamp]},poles:[lamp]}
  const found:Lamp[]=[]
  for(const x of [0,5000])eachLamp(city,{weather:'clear',night:0,hour:12},new Vector3(x,0,0),true,(...light)=>found.push(light))
  assert.deepEqual(found,[lamp])
})

test('both lamp passes dim a closed shop and skip distant or hidden shops',()=>{
  const front:Lamp=[5,2,6,6.5,30,1,.8,.6,WINDOW,[2,1,.4,1]]
  const city:LightCity={layers:{landmarks:{visible:false},objects:{visible:false},buildings:{visible:true}},
    square:[],active:new Map([['near',{tile:{x:0,z:0},house:{userData:{shops:[[front,.25]]}}}]])}
  const lit=(hour:number,x=0)=>{
    const lamps:Lamp[]=[]
    eachShop(city,{weather:'clear',night:1,hour},new Vector3(x,0,0),(...lamp)=>lamps.push(lamp))
    return lamps
  }
  assert.deepEqual(lit(17),[front])
  assert.ok(lit(2)[0][4]<front[4])
  assert.deepEqual(lit(17,140),[])
  city.layers.buildings.visible=false
  assert.deepEqual(lit(17),[])
})

test('headlights follow the leading section through a bend and up a hill',()=>{
  const tram=new Group(),group=new Group()
  tram.add(group)
  tram.position.set(17,4,-3)
  tram.rotation.y=Math.PI/2
  group.position.z=-10
  const body={group,length:8}
  const lamps=cabBeams([body],1,false),[,y,,,,,,,turn]=lamps[0],middle=(row:readonly Lamp[],axis:0|2)=>row.reduce((sum,lamp)=>sum+lamp[axis]/row.length,0)
  assert.ok(Math.abs(middle(lamps,0)-3)<1e-6&&Math.abs(middle(lamps,2)+3)<1e-6)
  assert.ok(Math.abs(Math.hypot(lamps[0][0]-lamps[1][0],lamps[0][2]-lamps[1][2])-1.7)<1e-6&&Math.abs(lamps[0][0]-lamps[1][0])<1e-6,'one on each side of the nose')
  assert.equal(y,5.05)
  assert.ok(Math.abs(turn!+Math.PI/2)<1e-6)
  const far=cabBeams([body],1,false,false,1).at(-1)!
  assert.ok(far[3]>FULL&&Math.hypot(far[0]-3,far[2]+3)<1e-6,'the full beam burns in the middle')
  assert.equal(cabBeams([body],1,true,false,1).length,1,'and not in the light map of a phone')
  pooled(()=>assert.fail('it draws no glow in the air'))(...far)
  const reverse=cabBeams([body,{group:tram,length:12}],1,false,true)
  assert.ok(Math.abs(middle(reverse,0)-23)<1e-6)
  group.rotation.x=Math.asin(.04)
  const direct=cabBeams([body],1,false)[0],pool=cabBeams([body],1,true)[0]
  assert.ok(Math.abs(pool[1]-direct[1]-.63)<1e-6)
})

test('road lights follow the car, brighten under braking and clear before daylight',()=>{
  const fleet=createFleet()
  const car={id:1,x:0,y:0,z:10,yaw:0,d:100,speed:5}
  fleet.reset()
  fleet.add(car,eye,1)
  assert.equal(fleet.pools.length,2,'no red streak underneath an approaching car')
  const [left,right]=fleet.pools
  assert.ok(left[0]*right[0]<0&&left[2]<car.z)
  const behind={...eye,z:20}
  fleet.reset()
  fleet.add(car,behind,1)
  const [,,tail,other]=fleet.pools
  assert.ok(tail[0]*other[0]<0&&tail[2]>car.z)
  fleet.reset()
  fleet.add({...car,yaw:Math.PI/2,braking:true},{...eye,x:10},1)
  assert.ok(fleet.pools[0][0]<car.x&&fleet.pools[2][4]>tail[4])
  fleet.reset()
  fleet.add(car,eye,0)
  assert.equal(fleet.pools.length,0)
})

test('shop and tram windows spill light just outside the pane',()=>{
  const pools:Lamp[]=[]
  const add=pooled((...lamp)=>pools.push(lamp))
  for(const turn of [0,4*Math.PI])add(0,2,0,7,10,1,1,1,WINDOW+Math.PI/2+turn)
  for(const [x,,z,reach,power] of pools){
    assert.ok(Math.abs(x-1)<.001&&Math.abs(z)<.001)
    assert.ok(reach>4&&power>3)
  }
  assert.equal(pools.length,2)
})

test('wet pavement can mirror a facing shop in place of a more distant street lamp',()=>{
  const front=shopWindow(0,1.5,17,0,-1,2.4,0),back=shopWindow(0,1.5,17,0,1,2.4,0)
  const chosen=mirroredLamps(new Vector3(0,2,0),new Vector3(0,0,1),visit=>{
    visit(...front)
    visit(...back)
    for(let i=0;i<6;i++)visit(34+i,8,28,12,270,1,1,1)
    for(let i=0;i<8;i++)visit(3,8,40+i*10,12,120,1,1,1)
  },()=>1)
  assert.equal(chosen.length,6)
  assert(chosen.some(([lamp])=>lamp[8]===front[8]))
  assert(!chosen.some(([lamp])=>lamp[8]===back[8]))
})

test('a dense square evicts the earliest weakest lamp on ties and keeps exact beam and mirror order across frames',()=>{
  const lamps=new Lamplight()
  lamps.wet.value=1
  lamps.begin(eye)
  // Fill one square with 16 identical-strength lamps so tie-breaking must replace slot 0 first, then slot 1, then slot 2.
  for(let i=0;i<16;i++)lamps.add(4,8,4,15,50,1,1,1,1)
  // Equal strength must not replace any existing entry.
  lamps.add(4,8,4,15,50,1,1,1,1)
  // Strictly stronger lamps must replace slots 0, 1, 2 in order.
  lamps.add(4,8,4,15,80,1,1,1,1)
  lamps.add(4,8,4,15,90,1,1,1,1)
  lamps.add(4,8,4,15,100,1,1,1,1)
  // A lamp beyond mirror range (130 m) is skipped from mirrors, while one at 120 m is mirrored.
  lamps.add(0,8,135,15,120,1,1,1,1)
  lamps.add(0,8,120,15,120,1,1,1,1)
  assert.equal(lamps.end(),true)
  const ids=listed(lamps,square(4,4))
  assert.deepEqual(ids.slice(0,5),[17,18,19,3,4])
  assert.ok(!ids.includes(16),'equal strength must not evict')
  const mir=listed(lamps,direction(0))
  assert.ok(mir.includes(21)&&!mir.includes(20),'130 m mirror cutoff preserved')
  // A second frame with fewer lamps must not retain any stale cell from the first frame.
  lamps.begin(eye)
  lamps.add(40,8,40,15,120,1,1,1,0)
  assert.equal(lamps.end(),true)
  assert.deepEqual(listed(lamps,square(4,4)),[])
  assert.deepEqual(listed(lamps,square(40,40)),[0])
})

test('lit windows leave the headlight and the street lamp behind them their lines in the wet road',t=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(levels.findIndex(({passes})=>passes===3))
  t.after(()=>startGraphics(before))
  const lamps=new Lamplight()
  lamps.wet.value=1
  lamps.begin({x:0,y:1.5,z:0})
  for(let i=0;i<12;i++)lamps.add(.4*(i%3-1),2,5+i*.4,8,20,1,.8,.6,1,Math.PI+WINDOW,[2,1,1,1])
  lamps.add(.5,1.05,12,45,20,1,.96,.84,1,Math.PI)
  lamps.add(0,8,30,30,60,1,1,1,1)
  lamps.end()
  // The lists of the 256 directions fill the row before the first lamp, eight numbers to a point.
  const {data}=lamps.picture.image as {data:Float32Array},first=data.findIndex((v,i)=>i%4===0&&Math.abs(v-.4*-1)<1e-6&&data[i+1]===2)/4
  const way=Math.floor((Math.atan2(.5,12)/(2*Math.PI)+1)*256)%256,from=(first-256+way)*4
  const seen=[0,1,2,3].flatMap(i=>[data[from+i]%1024,Math.floor(data[from+i]/1024)])
  assert.ok(seen.includes(12)&&seen.includes(13),seen.join())
})

test('at dusk the pool of a street lamp only begins, wet ground shows its line, and by night all is as before',()=>{
  const before=levels.indexOf(initialLevel)
  try{
    startGraphics(levels.findIndex(({passes})=>passes===3))
    // The sun is 1.3 degrees down at .49 and 8 degrees at .98.
    assert.ok(poolAt(.49,0)>.1&&poolAt(.49,0)<.3)
    assert.equal(poolAt(.49,1),lit(.49))
    assert.ok(poolAt(.98,0)>.99&&poolAt(1,0)===1&&poolAt(0,0)===0)
    for(let n=0;n<1;n+=.01)assert.ok(poolAt(n+.01,0)>=poolAt(n,0)&&poolAt(n+.01,0)-poolAt(n,0)<.04)
    startGraphics(levels.findIndex(({passes})=>passes!==3))
    assert.equal(poolAt(.49,0),.49)
  }finally{startGraphics(before)}
})

test('the lamps of the streets are white all over the city, warm in one part and cold in another',t=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(levels.findIndex(({passes})=>passes===3))
  t.after(()=>startGraphics(before))
  const kinds=new Set<string>()
  for(let x=-6000;x<6000;x+=90)for(let z=-6000;z<6000;z+=90){
    const [r,g,b]=lampTint(x,z)
    assert.ok(Math.max(r,g)<1.3*Math.min(r,g)&&b>.8,`${r} ${g} ${b}`)
    kinds.add([r,g,b].join())
  }
  assert.equal(kinds.size,2)
})
