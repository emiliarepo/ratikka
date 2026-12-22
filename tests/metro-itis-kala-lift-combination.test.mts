import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {createKalasatamaStreetA,kalaGround,kalaMiddle,kalaWorld} from '../web/stations/metro/kalasatama/street-a.js'
import {kalaNorthLift} from '../web/stations/metro/kalasatama/north-lift.js'
import {createRuoholahtiStreet,harbourHallPoint} from '../web/stations/metro/ruoholahti/street.js'
import {harbourLiftDoors} from '../web/stations/metro/ruoholahti/lifts.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'

const root=process.env.RATIKKA_METRO_PRIVATE_PACK

test('the exact private north lift and the original harbour lift controls do not share a mounted owner, clock or save state', {skip:!root},()=>{
  const marker=readFileSync(join(root!,'release.json'))
  const frozen=readFileSync(join(root!,'city','metro.rc'))
  const sha=(v:Buffer)=>createHash('sha256').update(v).digest('hex')
  assert.equal(sha(marker),'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  assert.equal(sha(frozen),'abf4c2ba56e5ff651af7ebf65b68fa2bc95e5d7afa034bb98fe7b467d196fafa')
  const data=JSON.parse(gunzipSync(frozen).toString())
  const station=(id:string)=>data.stations.find((s:Station)=>s.id===id)!
  const north=createKalasatamaStreetA('high',station('1000107'),true)
  const noLift=createKalasatamaStreetA('high',station('1000107'))
  const harbour=createRuoholahtiStreet('high',station('1000101'),true)
  const [n,second]=north.doors,[h]=harbour.doors
  const scene=new Scene()
  try{
    assert(north.lift&&harbour.lifts)
    const doors=new StreetPortals([...north.doors,...harbour.doors],new Set<string>(['1000107','1000101']),new Set(['13-0','12-0']))
    scene.add(...doors.components.map(p=>p.group))
    assert.deepEqual(doors.atStation('1000107').map(x=>x.entrance),['n1110673069','n1721173720'])
    assert.equal(doors.componentsAt('1000107').length,1)
    assert.equal(doors.componentsAt('1000101').length,1)
    assert.equal(n.contact,second.contact)
    assert.notEqual(n.contact,h.contact)
    assert.notEqual(n.group,h.group)
    assert.deepEqual(doors.atStation('1000111'),[], 'Itäkeskus A belongs only to the tested native atlas route')
    const g=kalaWorld([-24.86,kalaGround,kalaNorthLift.v])
    const cabin=kalaWorld([kalaNorthLift.u,kalaGround,kalaNorthLift.v])
    const harbourLobby=harbourHallPoint(harbourLiftDoors[1],3.03) as Point
    const northInitial=north.lift.snapshot(),harbourInitial=harbour.lifts.snapshot()
    assert.equal(n.contact.interaction?.(harbourLobby,true),undefined)
    assert.equal(h.contact.interaction?.(g,true),undefined)
    assert.equal(noLift.doors[0].contact.advanceSupport,undefined)
    assert.equal(noLift.doors[0].terrainCut(0,0,192),'')
    assert.equal(n.terrainCut(0,0,192),'')
    assert.equal(n.contact.interaction?.(kalaWorld([-24.18,kalaMiddle,-20.0]),true),undefined)
    assert(!n.contains(kalaWorld([-24.18,kalaMiddle,-20.0])))
    assert.equal(n.contact.interaction?.(g,true)?.label,'Call lift')
    assert.deepEqual(harbour.lifts.snapshot(),harbourInitial)
    assert.equal(north.lift.snapshot().y,northInitial.y)
    for(let i=0;i<725;i++)assert.equal(n.contact.advanceSupport?.(g,1/60),undefined)
    assert.equal(north.lift.snapshot().level,1)
    assert.equal(n.contact.canSave?.(cabin),false)
    assert.equal(n.contact.canSave?.(g),true)
    const arrived=north.lift.snapshot()
    assert.equal(h.contact.interaction?.(harbourLobby,true)?.label,'Call lift')
    for(let i=0;i<1900;i++)assert.equal(h.contact.advanceSupport?.(harbourLobby,1/60),undefined)
    assert.deepEqual(north.lift.snapshot(),arrived)
    assert.equal(harbour.lifts.snapshot()[1].level,0)
    assert.deepEqual(harbour.lifts.snapshot()[0],harbourInitial[0])
    n.dispose()
    assert.equal(n.group.parent,null)
    assert.equal(h.group.parent,scene)
    assert.equal(harbour.lifts.snapshot()[1].level,0)
  }finally{
    if(n.group.parent)n.dispose()
    h.dispose()
    noLift.doors[0].dispose()
  }
})
