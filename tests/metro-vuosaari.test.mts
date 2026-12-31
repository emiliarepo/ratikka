import {complete} from '../web/core/works.js'
import {room} from '../web/stations/metro/vuosaari/room.js'
import {uploads,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {branchGame} from './fixtures/vuosaari-game.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import type {MetroData} from '../web/travel/metro/data.js'
import {callAt,metroService} from '../web/travel/metro/service.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {stockGeometry} from '../web/vehicles/metro-stock.js'
import {m300Side} from '../web/vehicles/m300/geometry.js'
import {alight,board} from './fixtures/metro-doors.mjs'

const file=process.env.VUOSAARI_FILE
const data:MetroData|undefined=file&&JSON.parse(readFileSync(file,'utf8'))
for(const coarse of [true,false])test(`either side of a Vuosaari sign paints once on first sight (coarse ${coarse})`,{skip:!data},t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'matchMedia')
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:coarse})})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'matchMedia',before)
    else Reflect.deleteProperty(globalThis,'matchMedia')
  })
  const words:string[]=[],upload=uploads()
  withStationCanvas(()=>{
    const {layouts}=branchGame(data!)
    for(const layout of layouts){
      words.length=0
      const {group}=complete(room(layout))
      assert.equal(words.length,0)
      for(const mesh of group.children.slice().reverse())upload(mesh)
      const {fi,sv}=layout.station
      // Both names stand in the band along the walls.
      for(const name of [fi,sv])assert.ok(words.includes(name))
      assert.ok(words.includes('↕  Hissi · Hiss'))
      assert.equal(words.length,new Set(words).size)
      const first=words.slice()
      for(const mesh of group.children)upload(mesh)
      assert.deepEqual(words,first)
    }
  },{fillText(text){words.push(text)}})
})

test('HSL step-free entrances and signed daytime bus transfers',{skip:!data},()=>{
  const {layouts}=branchGame(data!)
  const exits=layouts.map(l=>l.ends.map(e=>{
    assert.ok(e.lifts.length)
    return Object.fromEntries(e.entries.map(d=>[d.label,d.bus??null]))
  }))
  assert.deepEqual(exits,[
    [{B:'H4298 · H4343'},{A:'H4299'}],
    [{A:'1',B:'2 · 4'},{C:null}],
    [{C:null},{A:'11–16',B:null}],
  ])
})
/** Stand inside each open door of a train at this stop. */
function* openDoors(j:MetroJourney,direction:0|1,index:number,stock:string){
  const route=j.service.routes[direction],from=Math.min(index,route.stops.length-2)
  const run=route.runs.find(r=>r.stock===stock&&r.first<=from&&r.last>=index)
  if(!run)return
  for(const [door,z] of stockGeometry(run.stock).doors.entries()){
    j.start({mode:'ride',direction,index:from,time:callAt(run,from).depart-9})
    if(from<index)j.advance(callAt(run,index).arrive-callAt(run,from).depart+22,{})
    assert.equal(j.train?.stop,index)
    j.rider={x:m300Side(route.stops[index].side)*.9,z:-z,bearing:0,pitch:0}
    yield door
  }
}

test('whoever steps off at any train door can walk on',{skip:!data},()=>{
  const {journey:j}=branchGame(data!),seen=new Set<string>()
  for(const direction of [0,1] as const)for(const [index,{fi}] of j.service.routes[direction].stations.entries())
    for(const stock of ['M100','M200','M300'])for(const door of openDoors(j,direction,index,stock)){
      seen.add(fi+direction)
      const foot=j.doorFoot,at=[fi,direction,stock,door].join(' ')
      assert.ok(foot&&j.leaveTrain(foot),at)
      const ways=Array.from({length:16},(_,n)=>n*Math.PI/8).filter(a=>{
        const p={...foot}
        for(let i=0;i<8;i++)if(!j.move(p,.05*Math.sin(a),.05*Math.cos(a)))return false
        return true
      })
      assert.ok(ways.length>=4,at+': '+ways.length+' of 16 ways to walk')
    }
  assert.equal(seen.size,8)
})

test('nobody is put down behind a wall that starts beside the train',{skip:!data},()=>{
  let wall:readonly [number,number]|undefined
  const j=new MetroJourney(metroService(data!),[],(_id,_deck,_at,to)=>!wall||!to||Math.hypot(to[0]-wall[0],to[2]-wall[1])>.1)
  let doors=0
  for(const _ of openDoors(j,0,0,'M300')){
    wall=undefined
    const free=j.doorFoot!
    wall=[free.x,free.z]
    const foot=j.doorFoot
    assert.ok(foot&&Math.hypot(foot.x-free.x,foot.z-free.z)>.1)
    doors++
  }
  assert.ok(doors)
})

for(const hz of [15,60]){
  test('Cab interlocks and braking at '+hz+' Hz',{skip:!data},()=>{
    for(const direction of [0,1] as const){
      for(let index=0;index<3;index++){
        const {journey:j}=branchGame(data!)
        j.start({mode:'drive',index,direction,time:30000})
        const at=j.train!.s
        for(let k=0;k<hz;k++)j.advance(1/hz,{power:1})
        assert.equal(j.train!.s,at)
        assert.ok(j.toggleDoors())
        for(let k=0;k<8*hz;k++)j.advance(1/hz,{power:1})
        assert.equal(j.train!.doors,0)
        assert.ok(j.train!.s>at&&j.train!.speed>0)
        assert.equal(j.toggleDoors(),false)
        for(let k=0;k<12*hz;k++)j.advance(1/hz,{brake:1})
        assert.equal(j.train!.speed,0)
      }
    }
  })
  test('M1 boarding and arrival at '+hz+' Hz',{skip:!data},()=>{
    const service=metroService(data!)
    for(const direction of [0,1] as const){
      const route=service.routes[direction]
      for(let index=0;index<3;index++){
        const {journey:j}=branchGame(data!)
        j.start({mode:'walk',direction,index,time:30000})
        assert.ok(j.wait(direction))
        assert.ok(board(j),route.stations[index].fi)
        const arrival=j.train!.run.calls[index+1].arrive+j.train!.offset
        while(j.clock<arrival+3)j.advance(1/hz,{})
        if(!j.walking)assert.ok(alight(j),route.stations[index+1].fi)
        assert.equal(j.station.id,route.stations[index+1].id)
        assert.ok(j.walking)
      }
    }
  })
  test('Round trips on every stair and lift at '+hz+' Hz',{skip:!data},()=>{
    const service=metroService(data!)
    for(const [index,station] of service.stations.entries()){
      if(!index)continue
      const {journey:j,layouts}=branchGame(data!)
      const model=layouts[index-1]
      for(const e of model.ends){
        function start(z:number){
          j.start({mode:'walk',direction:0,index:index-1,time:30000})
          assert.ok(j.wait(0)&&board(j))
          const arrival=j.train!.run.calls[index].arrive+j.train!.offset
          while(j.clock<arrival+3)j.advance(1/hz,{})
          assert.ok(alight(j))
          const [x]=model.local([j.person.x,j.person.y,j.person.z])
          go(x,2)
          go(e.toe-e.sign,2)
          go(e.toe-e.sign,z)
        }
        function go(x:number,z:number){
          const p=j.person,[a,,b]=model.world([x,0,z])
          const n=Math.ceil(Math.hypot(a-p.x,b-p.z)*hz/1.5)
          for(let k=n;k>0;k--)assert.ok(j.move(p,(a-p.x)/k,(b-p.z)/k),
            station.fi+' '+JSON.stringify(model.local([p.x,p.y,p.z]))+' to '+[x,z])
        }
        const lane=e.lane+.6
        start(lane)
        go(e.top+e.sign*.15,lane)
        assert.ok(Math.abs(j.person.y-model.base-e.rise)<.01,station.fi+' '+[e.top,j.person.y,model.base,e.rise])
        go(e.toe-e.sign,lane)
        assert.ok(Math.abs(j.person.y-model.base)<.01)
        for(const lift of e.lifts){
          start(lift.z)
          go(lift.x,lift.z)
          for(const y of [e.rise,0]){
            assert.ok(j.lift(true)?.handled)
            for(let k=0;k<15*hz;k++)j.advance(1/hz,{})
            assert.ok(Math.abs(j.person.y-model.base-y)<.01)
            go(e.top-e.sign,lift.z)
            if(y){
              for(const d of e.entries){
                const turn=e.top+e.sign*.15
                const clear=e.lifts.at(-1)!.z+1.35
                go(turn,lift.z)
                go(turn,clear)
                const junction=e.top+e.sign*3.4
                go(junction,clear)
                const path=d.side?[[junction,d.z-d.out*.7],[d.x,d.z-d.out*.7],[d.x,d.z+d.out*2]]:
                  [[junction,d.z],[d.x+d.out*2,d.z]]
                for(const [x,z] of path)go(x,z)
                if(e.streetLift&&d.side){
                  const {x,z}=e.streetLift
                  go(d.x,z)
                  go(x,z)
                  for(const y of [d.y,model.base+e.rise]){
                    assert.ok(j.lift(true)?.handled)
                    for(let k=0;k<15*hz;k++)j.advance(1/hz,{})
                    assert.ok(Math.abs(j.person.y-y)<.01)
                    go(d.x,z)
                    if(y===d.y){
                      go(d.x,d.z-5)
                      go(d.x,z)
                      const stairs=e.stairs!
                      go(stairs.to+1,stairs.z)
                      assert.ok(Math.abs(j.person.y-model.base-e.rise)<.01)
                      const upper=e.entries.find(entry=>!entry.side)!
                      go(stairs.to+1,upper.z)
                      go(upper.x-1,upper.z)
                      go(stairs.to+1,upper.z)
                      go(stairs.to+1,stairs.z)
                      go(d.x,z)
                      assert.ok(Math.abs(j.person.y-d.y)<.01)
                      go(x,z)
                    }
                  }
                }else{
                  const reach=d.out*(d.apron![0]-.2)
                  go(d.x+(d.side?0:reach),d.z+(d.side?reach:0))
                  assert.ok(Math.abs(j.person.y-d.y)<.01)
                }
                for(const [x,z] of path.reverse())go(x,z)
                go(junction,clear)
                go(turn,clear)
                go(turn,lift.z)
              }
              go(lift.x,lift.z)
            }
          }
          go(e.toe-e.sign,lift.z)
          go(e.toe-e.sign,-2)
          go(model.length/2,-2)
          assert.ok(j.wait(1)&&board(j),station.fi+' return')
        }
      }
    }
  })
}
