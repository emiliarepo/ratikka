import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {openCity} from '../qa/landings.mjs'
import {shows,weatherFor} from '../qa/scene_places.mjs'
import {cellKey} from '../web/town/ground/spatial.js'
import {createHetki,scenes} from '../web/life/encounters/index.js'
import {lawns} from '../web/life/encounters/popups.js'
import {setPieceSites} from '../web/life/encounters/setpieces.js'

const folder=process.env.RATIKKA_CITY??fileURLToPath(new URL('../web/city',import.meta.url))
const skip=!existsSync(folder+'/paths.rc')
/** Nobody stands deeper in the ground than their ankles, or higher above it. */
const ANKLE=.2
type Cast=ReturnType<typeof createHetki>['cast']
const heights=(cast:Cast)=>new Map(cast.map(p=>[p.id,p]))

test('everybody in the staged scenes stands as high above the ground as on a flat square',{skip},()=>{
  const {ground,around}=openCity(folder)
  for(const site of setPieceSites){
    if(site.water)continue
    around(site.x,site.z)
    const flat={surface:(x:number,z:number)=>({x,z,y:site.y,kind:'granite',blocked:false,tile:''})}
    const [here,there]=[ground,flat].map(ground=>createHetki({paths:{platforms:[]},routes:{},ground,pieces:[site],visitSeed:0}))
    const {gate}=site,frame={season:gate.seasons?.[0]??'summer',hour:((gate.fromHour??11)+1)%24,weather:weatherFor(gate),wind:1}
    let seen=0
    for(let n=0;n<24;n++){
      const clock=site.timeline.duration*n/24
      here.update({...frame,clock,time:clock},site);there.update({...frame,clock,time:clock},site)
      const plain=heights(there.cast)
      for(const p of here.cast){
        const q=plain.get(p.id),g=ground.surface(p.x,p.z,p.y)
        assert.ok(q,site.id)
        const off=p.y-g.y-(q.y-site.y)
        assert.ok(Math.abs(off)<ANKLE,`${site.id}: somebody stands ${off.toFixed(2)} m off the ground at ${clock.toFixed(1)} s`)
        seen++
      }
    }
    assert.ok(seen,site.id+' has nobody')
    here.dispose();there.dispose()
  }
})

test('the whole audience of every light show stands on the ground',{skip},()=>{
  const {ground,around}=openCity(folder)
  const h=createHetki({paths:{platforms:[]},routes:{},ground,pieces:[],visitSeed:0})
  for(const show of shows){
    around(show.x,show.z)
    h.update({hour:19,time:1,clock:68401,season:'winter'},show)
    const near=h.cast.filter(p=>Math.hypot(p.x-show.x,p.z-show.z)<show.depth+2)
    assert.equal(near.length,3,show.name)
    for(const p of near)assert.ok(Math.abs(p.y-ground.surface(p.x,p.z,p.y).y)<.05,show.name)
  }
  h.dispose()
})

test('everybody at the stops stands on the platform',{skip},()=>{
  const {ground,around,routes,platforms}=openCity(folder)
  for(const scene of scenes){
    const d=platforms.find(p=>p.code===scene.code)
    assert.ok(d&&routes[d.track],scene.code)
    let seen=0
    const middle=d.points[d.points.length>>1],eye={x:middle[0],y:middle[1],z:middle[2]}
    around(eye.x,eye.z)
    const h=createHetki({paths:{platforms:[d]},routes,ground,pieces:[],visitSeed:0})
    const season=scene.season??scene.seasons?.[0]??'summer',weather=scene.weather?.[0]??'clear'
    for(let hour=scene.from+.1;hour<scene.to;hour+=.5){
      h.update({hour,time:hour*3600,clock:hour*3600,season,weather},eye,{key:d.track})
      const near=h.cast.filter(p=>Math.hypot(p.x-eye.x,p.z-eye.z)<60)
      seen+=near.length
      for(const p of near){
        const g=ground.surface(p.x,p.z,p.y),off=p.y-g.y
        assert.ok(off>-.05&&off<.6,`${scene.code} ${scene.cast[0][0]}: somebody stands ${off.toFixed(2)} m off the ${g.kind}`)
      }
    }
    assert.ok(seen,scene.code+' has nobody')
    h.dispose()
  }
})

test('everybody at the events on the lawns stands on the grass or on the stage',{skip},()=>{
  const {ground,around}=openCity(folder)
  let crowds=0
  for(const [x,z] of lawns){
    around(x,z)
    if(!ground.tiles.has(cellKey(x,z)))continue
    const h=createHetki({paths:{platforms:[]},routes:{},ground,pieces:[],visitSeed:0,ways:()=>[]})
    const y=ground.surface(x,z).y
    for(const hour of [12,20])for(let n=0;n<200;n++){
      h.update({hour,time:n,clock:n,season:'summer'},{x,y,z})
      if(!h.cast.length)continue
      crowds++
      // The stage of the disc jockey and the boxes of the circus are the highest.
      for(const p of h.cast){
        const off=p.y-ground.surface(p.x,p.z).y
        assert.ok(off>-.05&&off<1,`the event at ${x}, ${z}: somebody stands ${off.toFixed(2)} m off the ground`)
      }
      break
    }
    h.dispose()
  }
  assert.ok(crowds>8)
})
