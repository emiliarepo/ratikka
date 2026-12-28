import test from 'node:test'
import assert from 'node:assert/strict'
import {StepAside,cars,refuge,touches,vehicle,type AsideGround,type Vehicle} from '../web/travel/step-aside.js'
import {Remarks,asideLines,byTrain} from '../web/core/remarks.js'
import {Route,type Point} from '../web/core/route.js'
import {Session} from '../web/travel/session.js'
import {Timetable} from '../web/travel/service.js'
import {interior,type Stock,type WorkStock} from '../web/vehicles/stock.js'

type Place={x:number;y:number;z:number}
const length=600
const track=(line:string,z=0,back=false,extra={})=>new Route(line,{length,first:60,last:540,
  points:Array.from({length:length+1},(_,i):Point=>[back?length-i:i,0,z]),speed:Array(length+1).fill(40),
  stops:[{s:60,side:1},{s:540,side:1}],...extra})
/** A street along x, with walls at the given sides and whatever kind of surface lies at each z. */
const street=({low=-9,high=9,kind=(_z:number):string=>'pavement'}={}):AsideGround=>({
  surface:(_x,z)=>({y:0,blocked:z<low||z>high,kind:kind(z)}),
  move(p,dx,dz){
    if(p.z+dz<low||p.z+dz>high)return false
    p.x+=dx;p.z+=dz
    return true
  }
})
interface Runner {route:Route;s:number;speed:number;acceleration?:number;stock?:Stock|WorkStock;top?:number;starts?:number;make?:(t:Runner)=>Vehicle}
const seen=(t:Runner)=>t.make?.(t)??vehicle(t.route,t)
/** Drives everything past a player at x=300, who may walk. Fails when anything runs through them. */
function pass(hz:number,trams:Runner[],{z=0,ground=street(),walk,seconds=12}:{z?:number;ground?:AsideGround;walk?:(t:number)=>{x:number;z:number};seconds?:number}={}){
  const p:Place={x:300,y:0,z},aside=new StepAside(),tracks=trams.map(t=>t.route.points)
  let moves=0,instant=0,fastest=0
  for(let i=0;i<seconds*hz;i++){
    const dt=1/hz,from={...p}
    for(const t of trams){
      t.acceleration=t.top&&i/hz>(t.starts??0)&&t.speed<t.top?1.2:0
      t.s+=t.speed*dt+t.acceleration*dt*dt/2
      t.speed+=t.acceleration*dt
    }
    const pace=aside.active?undefined:walk?.(i/hz)
    if(pace)ground.move(p,pace.x*dt,pace.z*dt)
    const now=trams.map(seen)
    if(aside.update(p,from,dt,now,ground,()=>tracks)){
      moves++
      if(!aside.active)instant++
    }
    fastest=Math.max(fastest,Math.hypot(p.x-from.x,p.z-from.z)*hz)
    for(const v of now)assert.ok(!touches(p,v.blocks(0),.05),`${hz} Hz: inside a vehicle at ${(i/hz).toFixed(2)} s, z=${p.z.toFixed(2)}`)
  }
  const floor=ground.surface(p.x,p.z)
  assert.ok(!floor.blocked,'ends inside a wall')
  return {p,moves,instant,fastest}
}

const stocks:(Stock|WorkStock)[]=['x54','x34','valmet','sparakoff','sf50','sm5','ananas','harja']
for(const hz of [15,60]){
  test(`${hz} Hz: every tram, train and work car, in both directions, finds the player beside the track`,()=>{
    for(const stock of stocks)for(const back of [false,true])for(const speed of [2,6,14]){
      const route=track(stock==='sm5'?'I-0':'1-0',0,back,stock==='sm5'?{vehicle:'sm5',line:'I'}:{})
      const {p,moves,instant,fastest}=pass(hz,[{route,s:300-45-speed*2,speed,stock}],{z:.3,seconds:25})
      assert.equal(moves,1,`${stock} at ${speed}`)
      assert.equal(instant,0)
      assert.ok(p.z>1.4&&p.z<3.5,`${stock}: the nearer side, at ${p.z}`)
      assert.ok(fastest<14,`${fastest} m/s`)
    }
  })
  test(`${hz} Hz: a Metro train outdoors`,()=>{
    const route=track('M1-0')
    const make=(t:Runner)=>cars(t.route,t.s,t.speed,[-33,-11,11,33],22,3.2)
    const {p,moves}=pass(hz,[{route,s:200,speed:20,make}])
    assert.equal(moves,1)
    assert.ok(Math.abs(p.z)>1.6)
  })
  test(`${hz} Hz: a stopped tram that starts`,()=>{
    for(const stock of ['x54','valmet','sf50'] as const){
      const route=track('1-0'),half=vehicle(route,{s:100,stock}).half
      const {moves,instant}=pass(hz,[{route,s:300-half-.6,speed:0,top:9,starts:2,stock}])
      assert.equal(moves,1,stock)
      assert.equal(instant,0,stock)
    }
  })
  test(`${hz} Hz: between two trams, and on the island between two tracks`,()=>{
    const pair=(gap:number)=>[{route:track('1-0'),s:240,speed:9},{route:track('1-1',gap,true),s:240,speed:9}]
    for(const gap of [2.9,3.4,5])for(const z of [0,.6,gap/2,gap]){
      const {p}=pass(hz,pair(gap),{z})
      assert.ok(p.z<-1.3||p.z>gap+1.3||Math.abs(p.z-gap/2)<gap/2-1.42,`gap ${gap}, from ${z} to ${p.z}`)
    }
  })
  test(`${hz} Hz: a standing tram on the next track is no refuge`,()=>{
    const {p}=pass(hz,[{route:track('1-0'),s:240,speed:9},{route:track('1-1',2.9,true),s:300,speed:0}],{z:.5})
    assert.ok(p.z<-1.4,`${p.z}`)
  })
  test(`${hz} Hz: a narrow street with walls`,()=>{
    const {p}=pass(hz,[{route:track('1-0'),s:240,speed:9}],{z:.4,ground:street({low:-3,high:1.45})})
    assert.ok(p.z<-1.4,`the far side, since the near one is a wall: ${p.z}`)
    // No room at either side: only the street ahead or a gap in the wall is left.
    const tight=street({low:-1.3,high:1.3}),gap:AsideGround={
      surface:(x,z)=>Math.abs(x-306)<2?{y:0,blocked:Math.abs(z)>5}:tight.surface(x,z),
      move(q,dx,dz){return gap.surface(q.x+dx,q.z+dz).blocked?false:(q.x+=dx,q.z+=dz,true)}
    }
    const {p:q}=pass(hz,[{route:track('1-0'),s:240,speed:9}],{ground:gap})
    assert.ok(Math.abs(q.x-306)<2&&Math.abs(q.z)>1.3,JSON.stringify(q))
  })
  test(`${hz} Hz: nobody walks into a passing tram or steps in front of it`,()=>{
    for(let t=0;t<4;t+=.25){
      const {moves}=pass(hz,[{route:track('1-0'),s:240,speed:12}],{z:-4,walk:now=>({x:0,z:now>t?2:0}),seconds:7})
      assert.ok(moves<=1)
    }
  })
}
test('goes to the pavement rather than the next track, and never onto water or a drop',()=>{
  const route=track('1-0'),v=vehicle(route,{s:270,speed:8}),p={x:300,y:0,z:.2}
  const rails=refuge(p,[v],street({kind:z=>z>0?'track':'pavement'}),[route.points])
  assert.ok(rails&&rails.z<-1.4)
  const road=refuge(p,[v],street({kind:z=>z>0?'asphalt':'pavement'}),[route.points])
  assert.ok(road&&road.z<-1.4)
  const water=refuge(p,[v],street({kind:z=>z>0?'water':'pavement'}),[route.points])
  assert.ok(water&&water.z<-1.4)
  const bridge:AsideGround={...street(),surface:(_x,z)=>({y:z>1?-5:0})}
  const deck=refuge(p,[v],bridge,[route.points])
  assert.ok(deck&&deck.z<-1.4)
  const taken=refuge(p,[v],street(),[route.points],at=>at.z<0)
  assert.ok(taken&&taken.z<-1.4)
})
test('a tram that appears on top of the player leaves them beside it',()=>{
  const route=track('1-0'),v=vehicle(route,{s:300,speed:8}),p={x:300,y:0,z:.2},aside=new StepAside()
  assert.ok(aside.update(p,{...p},1/60,[v],street(),()=>[route.points]))
  assert.ok(!touches(p,v.blocks(0),.1))
})
test('a player beside the track, or one with no tram near, is left alone',()=>{
  const edge=new StepAside(),near={x:300,y:0,z:1.38},t={s:270,speed:9}
  for(let i=0;i<120;i++){
    t.s+=t.speed/60
    edge.update(near,{...near},1/60,[vehicle(track('1-0'),t)],street(),()=>[])
  }
  assert.ok(near.z>1.42&&!edge.far,`one step back is no event: ${near.z}`)
  const {moves,p}=pass(60,[{route:track('1-0'),s:240,speed:9}],{z:2})
  assert.equal(moves,0)
  assert.deepEqual(p,{x:300,y:0,z:2})
  const aside=new StepAside(),q={x:300,y:0,z:0}
  for(let i=0;i<60;i++)assert.equal(aside.update(q,{...q},1/60,[vehicle(track('1-0'),{s:240})],street(),()=>[]),undefined)
  assert.deepEqual(q,{x:300,y:0,z:0})
})
test('the stumble is over within a second',()=>{
  const aside=new StepAside(),route=track('1-0'),p={x:300,y:0,z:.2},t={s:270,speed:9}
  assert.deepEqual(aside.stumble,{lean:0,hop:0})
  let most=0,frames=0
  for(let i=0;i<240;i++){
    t.s+=t.speed/60
    aside.update(p,{...p},1/60,[vehicle(route,t)],street(),()=>[route.points])
    const {lean,hop}=aside.stumble
    most=Math.max(most,lean)
    if(lean>.01||hop>.01)frames++
    assert.ok(lean<=1&&hop<=1&&lean>=0&&hop>=-1e-9)
  }
  assert.ok(most>.6)
  assert.ok(frames<62)
})

for(const hz of [15,60])test(`${hz} Hz: the timetable's trams go round the player in a real session`,()=>{
  const key='12-0',week='2026-12-07',route=track(key),routes={[key]:route}
  const table=new Timetable(routes,{week,routes:{[key]:[100,220,340].map(t=>({date:week,trip_id:'trip-'+t,arrivals:[t,t+90],departures:[t+5,t+90]}))}})
  const game=new Session(routes,table)
  const ground=street()
  game.ground=Object.assign(ground,{spawn:(x:number,z:number)=>({x,y:0,z})}) as typeof game.ground
  game.start({mode:'walk',key,index:0,time:98})
  assert.ok(game.walker)
  const made:Vehicle[]=[]
  game.onAside=v=>made.push(v)
  let met=0
  for(let i=0;i<320*hz;i++){
    // Back onto the rails after every tram.
    if(i%(60*hz)===0)Object.assign(game.walker,{x:300,y:0,z:0})
    game.advance(1/hz)
    for(const t of game.traffic){
      const v=vehicle(route,t)
      if(Math.hypot(v.x-300,v.z)<v.half)met++
      assert.ok(!touches(game.walker,v.blocks(0),.05),`at ${game.clock}`)
    }
  }
  assert.ok(met>0,'no tram came by')
  assert.ok(made.length>=2&&made.every(v=>!v.train),`${made.length} moves`)
})
test('a parked cab of the player is as solid as any tram',()=>{
  const v=vehicle(track('1-0'),{s:300,speed:0,stock:'x34'}),aside=new StepAside(),p={x:300,y:0,z:1.5}
  for(let i=0;i<60;i++){
    const from={...p}
    p.z-=2/60
    aside.update(p,from,1/60,[v],street(),()=>[])
  }
  assert.ok(p.z>interior('x34').halfWidth+.1)
})

test('remarks are many, short and in good company',()=>{
  assert.ok(asideLines.length>=8)
  assert.equal(new Set(asideLines).size,asideLines.length)
  for(const line of asideLines){
    assert.ok(line.length<=70,line)
    assert.doesNotMatch(line,/HSL|HKL|VR\b|Metropolitan/i)
  }
  assert.equal(byTrain('The tram has right of way.'),'The train has right of way.')
})
test('a remark never comes twice in a row or right after another',()=>{
  const remarks=new Remarks(asideLines)
  let now=0,last:string|undefined
  const heard=new Map<string,number>()
  for(let i=0;i<asideLines.length*20;i++){
    const line=remarks.next(now+=30)
    assert.ok(line&&line!==last)
    heard.set(line,(heard.get(line)??0)+1)
    last=line
    assert.equal(remarks.next(now+3),undefined)
  }
  assert.ok([...heard.values()].every(n=>n===20))
})

test('a tram leaves both wheels clear of cars parked beside the track',async()=>{
  const {Solids}=await import('../web/town/ground/solids.js')
  const road=street(),route=track('12-0'),v=vehicle(route,{s:300,speed:5})
  const car={x:300,y:0,z:3,h:2.43,w:.95,tx:1,tz:0}
  const solids=new Solids({...road,tiles:new Map([['1_0',{props:[['parked_car',300,0,3,0,1]]}]])})
  const p={x:300,y:0,z:0},aside=new StepAside()
  assert.ok(aside.help(p,[v],road,()=>[route.points],at=>solids.clearBike(at,0)))
  for(let i=0;i<90;i++)aside.update(p,{...p},1/60,[v],road,()=>[route.points])
  assert.ok(!touches(p,v.blocks(0),.23))
  for(const z of [p.z-.92,p.z+.92])assert.ok(Math.abs(z-car.z)>car.w||Math.abs(p.x-car.x)>car.h)
})
