import test from 'node:test'
import assert from 'node:assert/strict'
import {PATIENCE,type Courteous} from '../web/travel/courtesy.js'
import {touches,vehicle} from '../web/travel/step-aside.js'
import {helpLines,waitLines} from '../web/core/remarks.js'
import {Route,type Point} from '../web/core/route.js'
import {stations} from '../web/travel/city-bikes.js'
import {Session} from '../web/travel/session.js'
import {Timetable} from '../web/travel/service.js'
import {spacing} from '../web/travel/separation.js'

const key='12-0',week='2026-12-07',length=1500
const route=new Route(key,{length,first:60,last:1440,points:Array.from({length:length+1},(_,i):Point=>[i,0,0]),
  speed:Array(length+1).fill(40),stops:[60,700,1440].map(s=>({s,side:1 as const}))})
const routes={[key]:route}
const starts=[100,220,280,700]
const ground=()=>({
  surface:(_x:number,z:number)=>({y:0,blocked:Math.abs(z)>9,kind:'pavement'}),
  move(p:Point3,dx:number,dz:number){
    if(Math.abs(p.z+dz)>9)return false
    p.x+=dx;p.z+=dz
    return true
  },
  spawn:(x:number,z:number)=>({x,y:0,z})
})
type Point3={x:number;y:number;z:number}
interface Seen {clock:number;does:Courteous}
/** Runs trams on a straight line past a player who stands where `at` says. */
function replay(hz:number,seconds:number,at:(clock:number,game:Session)=>{x:number;z:number}|undefined,watch?:(game:Session,hard:number)=>void){
  const table=new Timetable(routes,{week,routes:{[key]:starts.map(t=>({date:week,trip_id:'trip-'+t,arrivals:[t,t+80,t+170],departures:[t+5,t+100,t+170]}))}})
  const game=new Session(routes,table)
  game.ground=ground() as unknown as NonNullable<Session['ground']>
  game.start({mode:'walk',key,index:0,time:98})
  const seen:Seen[]=[],speeds=new Map<string,number>()
  let nudges=0
  game.onCourtesy=does=>seen.push({clock:game.clock,does})
  game.onAside=()=>nudges++
  for(let i=0;i<seconds*hz;i++){
    const place=at(game.clock,game),walker=game.walker
    assert.ok(walker)
    if(place&&!game.aside.active)Object.assign(walker,{...place,y:0})
    game.advance(1/hz)
    let hard=0
    for(const t of game.traffic){
      assert.ok(!touches(walker,vehicle(route,t).blocks(0),.05),`inside a tram at ${game.clock}`)
      const v=t.speed??0
      hard=Math.max(hard,((speeds.get(t.uid)??v)-v)*hz)
      speeds.set(t.uid,v)
    }
    const line=game.traffic.map(t=>t.s).sort((a,b)=>a-b)
    line.slice(1).forEach((s,i)=>assert.ok(s-line[i]>=spacing-.03,`${s-line[i]} m apart at ${game.clock}`))
    watch?.(game,hard)
  }
  return {game,seen,nudges}
}

for(const hz of [15,60]){
  test(`${hz} Hz: a tram following a creeping bike gets past without contact`,()=>{
    let moved=false
    const {game,seen}=replay(hz,65,(_,g)=>{
      if(!g.bicycle){
        g.walker!.bearing=Math.PI/2
        g.hire.use({label:'Take a bike',station:{...stations[0]},near:0},g.walker!)
        return {x:300,z:0}
      }
      if(g.aside.active)moved=true
      if(!moved)g.bicycle.speed=.55
    })
    assert.ok(moved)
    assert.equal(game.bicycle!.speed,0)
    assert.ok(game.traffic.some(t=>t.s>game.walker!.x+20))
    assert.ok(!seen.some(e=>e.does==='wait'))
  })
  for(const mode of ['stopped','creeping','pushing'])test(`${hz} Hz: a ${mode} cyclist makes room for a waiting driver`,()=>{
    const station={...stations[0],x:300,z:5}
    const {game}=replay(hz,PATIENCE+3,(_,g)=>{
      if(g.hire.active)return
      g.hire.use({label:'Take a bike',station,near:0},g.walker!)
      if(mode==='pushing')g.hire.use({label:'Get off'},g.walker!)
      if(mode==='creeping')g.bicycle!.speed=1.5
      g.roads={advance(){},room:()=>Infinity,waitingFor:()=>true,clearForBike:p=>p.z>=7}
      return {x:300,z:5}
    })
    assert.ok(game.walker!.z>=7)
  })
  test(`${hz} Hz: a stopped cyclist hears the tram and cannot hold it up for good`,()=>{
    const station={...stations[0],x:300,z:0}
    const {game,seen}=replay(hz,75,(time,g)=>{
      if(g.bicycle)return
      g.hire.use({label:'Take a bike',station,near:0},g.walker!)
      return {x:300,z:0}
    })
    assert.ok(seen.some(event=>event.does==='ring'))
    assert.ok(Math.abs(game.walker!.z)>1.4)
    assert.ok(game.traffic.some(t=>t.s>330))
    assert.ok(game.bicycle)
    assert.equal(game.bicycle.speed,0)
    game.hire.reset()
  })

  test(`${hz} Hz: a tram rings, brakes gently, waits ten seconds and helps`,()=>{
    let hardest=0,closest=Infinity,stood=0
    const {seen,nudges,game}=replay(hz,75,clock=>clock<100?{x:300,z:.2}:undefined,(g,hard)=>{
      hardest=Math.max(hardest,hard)
      const t=g.traffic.find(t=>t.s>60&&t.s<299)
      if(!t||Math.abs(g.walker!.z)>1)return
      closest=Math.min(closest,300-t.s-vehicle(route,t).half)
      if((t.speed??0)<.01)stood+=1/hz
    })
    assert.ok(hardest<1.35,`${hardest} m/s²`)
    assert.ok(closest>2&&closest<3.2,`${closest} m`)
    assert.ok(stood>PATIENCE-.5&&stood<PATIENCE+1.5,`${stood} s`)
    assert.equal(nudges,0)
    assert.equal(seen.filter(e=>e.does==='help').length,1)
    assert.equal(seen.filter(e=>e.does==='wait').length,1)
    assert.ok(seen.filter(e=>e.does==='ring').length>=4)
    assert.ok(Math.abs(game.walker!.z)>1.4)
    assert.ok(game.traffic.some(t=>t.s>330),'the tram goes on')
  })
  test(`${hz} Hz: the tram goes on at once when the player leaves by themselves`,()=>{
    let gone=0
    const {seen,nudges}=replay(hz,60,(clock,g)=>{
      if(!gone&&g.traffic.some(t=>t.s>250&&t.s<300&&(t.speed??0)<.01))gone=clock
      return {x:300,z:gone?4:0}
    })
    assert.ok(gone>0)
    assert.ok(!seen.some(e=>e.does!=='ring'||e.clock>gone+.2))
    assert.equal(nudges,0)
  })
  test(`${hz} Hz: too late to stop, the tram slows and the player steps aside`,()=>{
    let put=false,least=Infinity
    const {nudges,seen}=replay(hz,45,(_c,g)=>{
      const t=g.traffic.find(t=>t.s>200&&t.s<400)
      if(t&&!put){put=true;return {x:t.s+vehicle(route,t).half+(t.speed??0)*2.5,z:.2}}
      return put?undefined:{x:300,z:8}
    },g=>{for(const t of g.traffic)if(put&&t.s>200&&t.s<420)least=Math.min(least,t.speed??0)})
    assert.ok(put)
    assert.equal(nudges,1)
    assert.ok(seen.some(e=>e.does==='ring')&&!seen.some(e=>e.does==='help'))
    assert.ok(least<9.5&&least>2,`${least} m/s`)
  })
  test(`${hz} Hz: a player who keeps coming back cannot hold the line`,()=>{
    const {seen,game}=replay(hz,560,(clock,g)=>clock<330&&Math.abs(g.walker!.z)>1&&!g.traffic.some(t=>Math.abs(t.s-300)<32)?{x:300,z:0}:clock>=330?{x:300,z:8}:undefined)
    const helps=seen.filter(e=>e.does==='help')
    assert.ok(helps.length>=2)
    assert.ok(game.clock>650)
    assert.equal(game.separation.held.size,0,'every tram is back on time')
  })
}
test('someone who waits at the very edge of the platform does not stop the tram',()=>{
  const {seen}=replay(60,60,()=>({x:300,z:1.4}))
  assert.deepEqual(seen,[])
})
test('the drivers have enough to say, and name nobody',()=>{
  for(const lines of [waitLines,helpLines]){
    assert.ok(lines.length>=8)
    assert.equal(new Set(lines).size,lines.length)
    for(const line of lines){
      assert.ok(line.length<=70,line)
      assert.doesNotMatch(line,/HSL|HKL|VR\b|Metropolitan/i)
    }
  }
})

test('starting another walk while stepping aside leaves the walker at the new location',()=>{
  for(const hz of [15,60]){
    let moved=false
    replay(hz,60,clock=>clock<100?{x:300,z:.2}:undefined,g=>{
      if(!moved&&g.aside.active){
        g.start({mode:'walk',key,point:{x:1200,z:6},time:g.clock})
        moved=true
      }
      if(moved)assert.equal(g.walker!.x,1200)
    })
    assert.ok(moved)
  }
})
