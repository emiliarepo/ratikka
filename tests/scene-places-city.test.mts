import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {openCity} from '../qa/landings.mjs'
import {SIZE,cellKey,contains} from '../web/town/ground/spatial.js'
import {clearing,crosses,plot} from '../web/life/encounters/clearing.js'
import {lawns} from '../web/life/encounters/popups.js'
import {pedestrianIndex} from '../web/life/walkers/index.js'
import {sampleTileHabitats} from '../web/life/wildlife/habitat.js'

// Another city folder can stand in for web/city, such as a new build.
const folder=process.env.RATIKKA_CITY??'web/city',city=existsSync(folder+'/paths.rc')
const ways=['asphalt','roadsetts','concrete roadway','cycle','asphalt cycleway','crossing','tracks','ballast','platform']

test('events stand on clear ground in a whole city, and animals keep off roads, rails and buildings',{skip:!city},t=>{
  const {ground,around}=openCity(folder),index=pedestrianIndex()
  index.append((JSON.parse(gunzipSync(readFileSync(folder+'/walkers.rc')).toString()) as {loops:Parameters<typeof index.append>[0]}).loops)
  // People and pigeons also walk under the open entrance canopy of Oodi.
  const indoors=(x:number,z:number)=>!!ground.tiles.get(cellKey(x,z))?.buildings.some(b=>b.id!=='b793735'&&b.rings.some(r=>contains(x,z,r[0])&&!r.slice(1).some(h=>contains(x,z,h))))
  let placed=0,animals=0
  for(const [x,z] of lawns){
    around(x,z)
    const tile=cellKey(x,z)
    if(!ground.tiles.has(tile))continue
    const steps=clearing(ground,index.ways,x,z)
    let step=steps.next()
    for(let n=0;n<200&&!step.done;n++)step=steps.next()
    assert.ok(step.done)
    const spot=step.value
    assert.ok(spot,`${x} ${z} has no clear ground`)
    placed++
    for(let i=-plot.side;i<=plot.side;i++)for(let k=-plot.back;k<=plot.front;k++){
      const p=ground.surface(spot.x+i,spot.z+k)
      assert.ok(p.kind==='meadow'&&!p.blocked&&!indoors(p.x,p.z),`${x} ${z}: ${p.kind}`)
    }
    assert.ok(!index.ways(x,z,60).some(way=>crosses(way,spot.x,spot.z)),`${x} ${z}: walking route`)
    for(const [season,clock] of [['summer',12],['summer',22],['winter',12]] as const)
      for(const a of sampleTileHabitats(ground,Math.floor(x/SIZE),Math.floor(z/SIZE),season,clock*3600)){
        animals++
        const p=ground.surface(a.x,a.z),name=`${a.species} at ${a.x.toFixed(1)} ${a.z.toFixed(1)}`
        assert.ok(!p.missing&&!indoors(a.x,a.z),name+' is indoors')
        assert.equal(a.swimming,p.kind==='water',name)
        assert.ok(a.swimming||!p.blocked&&!ways.includes(p.kind),`${name} is on ${p.kind}`)
      }
  }
  assert.ok(placed>0)
  t.diagnostic(JSON.stringify({placed,animals}))
})
