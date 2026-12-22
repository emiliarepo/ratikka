import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readMetro} from '../web/travel/metro/data.js'
import {accessPoints} from '../web/stations/parts/entrances/index.js'
import {isHakaniemiNorth} from '../web/stations/metro/hakaniemi/bank.js'
import {passage} from '../web/stations/parts/passage/layout.js'
import type {Station} from '../web/stations/parts/platforms/frame.js'
import {resolveHallCollision} from './fixtures/passage-walk.mjs'

const file=process.env.METRO_FILE??'web/city/metro.rc'
const stages:Record<string,number[]>={'1000105':[1,2],'1000106':[1,1],'1000107':[0,2],'1000108':[0,1]}

function room(station:Station,door:ReturnType<typeof accessPoints>[number],deck:0|1) {
  const {sample,hall,flights}=passage(station,door,deck)
  assert.ok(hall,station.fi+' '+door.entrance+' '+deck)
  assert.ok(hall.end-hall.start>8)
  const before=flights.filter(f=>f.s+f.run<hall.start)
  const after=flights.filter(f=>f.s>hall.end)
  assert.deepEqual([before.length,after.length],stages[station.id])
  assert.equal(flights.length,before.length+after.length,'no belts inside a public hall')
  const h=sample(hall.start)
  assert.ok(!hall.fixtures.some(f=>f.kind==='machine'),'no unrendered ticket machine collision')
  for(const f of hall.fixtures){
    if(f.kind!=='reader'&&f.kind!=='pillar')continue
    const adjusted=resolveHallCollision(hall,f.s,f.offset)
    assert.ok(Math.hypot(adjusted.s-f.s,adjusted.offset-f.offset)>.53,'solid '+f.kind+' in '+station.fi)
  }
  for(const o of hall.obstacles)assert.ok(Math.abs(o.offset)-o.halfOffset>=1.65)
  const columns=hall.fixtures.filter(f=>f.kind==='pillar')
  if(station.id==='1000105'){
    assert.equal(columns.length,2)
    assert.ok(columns[0].offset<0&&columns[1].offset>0,'offset columns, not colonnade')
    assert.ok(hall.end-hall.start>=10)
    if(isHakaniemiNorth(hall)){
      assert.equal(after[0].run,46.5,'preserve the mapped northern bank')
      assert.equal(sample(hall.end+.06).y,2.1)
      assert.ok(sample(hall.end+.06).half>2.65,'both sides of the open apron are walkable')
      assert.ok(sample(after[0].s+.05).half<1.53,'narrow at the moving treads, not the hall door')
    }
  }else if(station.id==='1000107'){
    assert.equal(columns.length,2)
    assert.ok(columns.every(p=>p.offset>0),'posts are along the glazing only')
    assert.ok(hall.fixtures.filter(f=>f.kind==='reader').every(f=>f.s<hall.start+2.2))
    assert.ok(resolveHallCollision(hall,hall.start+2.01,-2.8).s>hall.start+2.3,'rail is solid')
  }else assert.equal(columns.length,0)
  if(station.id==='1000106'){
    assert.ok(hall.end-hall.start>15&&hall.end-hall.start<20,'longitudinal bay before the angled gallery')
    assert.ok(Math.abs(h.x-835.335)<3&&Math.abs(h.z+2004.462)<2,'A/B junction on the westbound aisle')
    assert.ok(Math.abs(sample(hall.end).x-814.233)<2,'west end turns south towards the lower bank')
    assert.ok(Math.sin(h.bearing)<-.999,'A stairs and hall are parallel, not on the SW leg')
    assert.ok(Math.abs(h.y-15.2)<.01)
    assert.ok(after[0].s-hall.end<12,'bank directly through the bend, no extra upper passage')
    assert.ok(after[0].run>44&&after[0].run<52,'keep the bank near the mapped run')
  }else if(station.id==='1000107'||station.id==='1000108')assert.equal(h.y,door.y)
  if(station.id==='1000108'){
    const entry=sample(0),upper=sample(after[0].s+after[0].run)
    assert.ok(Math.sin(entry.bearing)>.97&&Math.cos(entry.bearing)>.14,'eastward vestibule aligns with the island')
    assert.ok(Math.abs(h.bearing-entry.bearing)<1e-8&&Math.abs(upper.bearing-entry.bearing)<1e-8,'bank in sight from the street jamb')
    assert.equal(hall.start,1.15)
    assert.ok(Math.abs(after[0].s-14.54)<.01&&Math.abs(after[0].run-11.104)<.01,'mapped lower hall and bank runs')
    assert.ok(hall.halfWidth>3.5&&hall.halfWidth<3.6,'the hall does not become a generic concourse')
  }

  for(let s=hall.start+.17;s<hall.end;s+=.9)for(const d of [-1.34,.08,1.34]){
    const p=sample(s,d)
    assert.ok(Math.abs(p.y-h.y)<1e-6&&p.carry===0&&Math.abs(p.bearing-h.bearing)<1e-6)
  }
  return [h,sample(hall.end)].flatMap(p=>[p.x,p.y,p.z].map(c=>Math.round(c*100)))
}

test('Eastern ticket halls sit on the right level, with shared gallery axes and clear walking lanes',
  {skip:!existsSync(file)},t=>{
    const {stations}=readMetro(JSON.parse(gunzipSync(readFileSync(file)).toString()))
    const east=stations.filter(station=>station.id in stages)
    if(!east.length)return t.skip('pack ends before Hakaniemi')
    for(const station of east){
      const seen=new Set<string>()
      for(const door of accessPoints([station])){
        const a=room(station,door,0)
        seen.add(a.join(','))
        if(station.platforms)assert.deepEqual(a,room(station,door,1),'same ground approach before deck choice')
      }
      assert.equal(seen.size,station.id==='1000105'||station.id==='1000107'?2:1,station.fi)
    }
  })
