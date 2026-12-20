import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Route,routesFrom,type Point} from '../web/core/route.js'
import {DutyTable,surfaceRoutes} from '../web/core/duties.js'
import {isSessionSave,Session} from '../web/core/session.js'
import {Cab} from '../web/core/drive.js'
import {drive} from '../web/core/separation.js'
import {portals,entrance} from '../web/lahijuna/interior.js'

const key='I-0'
const route=new Route(key,{vehicle:'sm5',line:'I',first:42,last:3042,length:3084,
  points:Array.from({length:1543},(_,i):Point=>[0,0,-2*i]),speed:Array(1543).fill(120),
  stops:[{s:42,side:-1,code:'H0070'},{s:3042,side:1,code:'H0086'}]})
const routes={[key]:route}
const week='2026-12-14'
const table=new DutyTable(routes,{week,routes:{[key]:[
  {date:week,trip_id:'airport',arrivals:[28800,29040],departures:[28800,29040]}]}},{})

test('Sm5 keeps its platform side, cab interlock and passenger position across saves',()=>{
  const game=new Session(routes,table)
  game.start({mode:'drive',key,time:28786})
  assert.equal(game.stock,'sm5')
  assert(game.train instanceof Cab)
  assert.equal(game.train.toggleDoors(),'opening')
  for(let i=0;i<120;i++)game.advance(1/60,{power:1})
  assert.equal(game.train.doors,1)
  assert.equal(game.train.s,42)
  for(const mode of ['drive','ride'] as const){
    if(mode==='ride')game.start({mode,key,time:28786,view:'aisle'})
    const saved=game.save()
    assert(isSessionSave(saved,routes))
    assert(!isSessionSave({...saved,stock:'x54'},routes))
    const restored=new Session(routes,table)
    restored.start(saved)
    assert.equal(restored.stock,'sm5')
    assert.equal(restored.train.doorSide,-1)
    assert.deepEqual(restored.rider,game.rider)
    const doors=portals(route,restored.train)
    assert.equal(doors.length,6)
    for(const door of doors){
      assert.equal(entrance(route,restored.train,{...door.point(2.4),y:.55})?.d.z,door.z)
      assert.equal(entrance(route,restored.train,{...door.point(-2.4),y:.55}),null)
    }
  }
})

test('the Sm5 clears a stopped unit with both rates of driver input',()=>{
  for(const hz of [15,60]){
    const cab=new Cab(route,42,{},'sm5')
    for(let i=0;i<35*hz;i++)drive(cab,1/hz,{power:1},[{key,s:300}],undefined,undefined,'sm5')
    assert(cab.s>200&&cab.s<=220)
  }
})

test('local city resolves both legs of each train without a crossover',t=>{
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync('web/city/'+name+'.rc')).toString())
  if(!existsSync('web/city/paths.rc'))return t.skip('No local city')
  const paths=read('paths')
  assert(paths&&typeof paths==='object'&&'turns' in paths)
  const rails=routesFrom(paths)
  if(!rails[key])return t.skip('No Ring Rail overlay')
  const routes=surfaceRoutes(rails,paths.turns)
  const table=new DutyTable(routes,read('timetable'),paths.turns)
  for(const key of ['I-0','P-0','I-1','P-1']){
    const run=table.next(key,0,28800)[0].run
    assert.equal(run.arrive[1],run.trip.arrivals[1])
    assert.equal(table.turns[key],undefined)
    const session=new Session(routes,table)
    session.start({mode:'ride',key,time:run.start-10})
    assert.equal(session.stock,'sm5')
    assert.equal(session.train.doorSide,routes[key].stops[0].side)
  }
})
