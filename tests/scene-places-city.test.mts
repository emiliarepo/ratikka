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
import {settle,stepAnimal} from '../web/life/wildlife/motion.js'
import {trackIndex} from '../web/life/wildlife/tracks.js'

// Another city folder can stand in for web/city, such as a new build.
const folder=process.env.RATIKKA_CITY??'web/city',city=existsSync(folder+'/paths.rc')
const roads=['asphalt','roadsetts','concrete roadway','cycle','asphalt cycleway','crossing','tracks','ballast','platform']

const indoors=(ground:ReturnType<typeof openCity>['ground'],x:number,z:number)=>!!ground.tiles.get(cellKey(x,z))?.buildings.some(b=>b.rings.some(r=>contains(x,z,r[0])&&!r.slice(1).some(h=>contains(x,z,h))))

test('events stand on clear ground in a whole city',{skip:!city},t=>{
  const {ground,around}=openCity(folder),index=pedestrianIndex()
  index.append((JSON.parse(gunzipSync(readFileSync(folder+'/walkers.rc')).toString()) as {loops:Parameters<typeof index.append>[0]}).loops)
  let placed=0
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
      assert.ok(p.kind==='meadow'&&!p.blocked&&!indoors(ground,p.x,p.z),`${x} ${z}: ${p.kind}`)
    }
    assert.ok(!index.ways(x,z,60).some(way=>crosses(way,spot.x,spot.z)),`${x} ${z}: walking route`)
  }
  assert.ok(placed>0)
  t.diagnostic(JSON.stringify({placed}))
})

test('animals keep off roads, rails, buildings and the edge of a whole city, also when they flee',{skip:!city},t=>{
  const {ground,around,routes}=openCity(folder),cells=[...ground.keys],keys=new Set(cells)
  // Trams, the railway and the open Metro, as the game lays them.
  const read=(name:string)=>{
    const bytes=readFileSync(folder+'/'+name)
    return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString()) as {rata?:{lines:{points:number[][]}[]};directions?:{points:number[][]}[]}
  }
  const metro=['trunk/metro.rc','mellunmaki.json','vuosaari.json'].filter(name=>existsSync(folder+'/'+name)).flatMap(name=>read(name).directions??[])
  const lines=[...Object.values(routes),...read('paths.rc').rata?.lines??[],...metro].map(line=>[...line.points])
  const land={surface:ground.surface.bind(ground),tiles:ground.tiles,meta:ground.meta,tracks:trackIndex(lines)}
  const rails=new Map<string,[number,number,number][]>()
  for(const line of lines)for(let n=1;n<line.length;n++){
    const [ax,ay,az]=line[n-1].slice(-3),[bx,by,bz]=line[n].slice(-3),parts=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)))
    for(let p=0;p<parts;p++){
      const t=p/parts,x=ax+(bx-ax)*t,z=az+(bz-az)*t,key=cellKey(x,z),list=rails.get(key),at:[number,number,number]=[x,ay+(by-ay)*t,z]
      if(list)list.push(at)
      else rails.set(key,[at])
    }
  }
  const edge=(key:string)=>{
    const [x,z]=key.split('_').map(Number)
    return [[1,0],[-1,0],[0,1],[0,-1]].some(([i,k])=>!keys.has((x+i)+'_'+(z+k)))
  }
  const edges=cells.filter(edge),tracks=cells.filter(key=>rails.has(key))
  // Grass tram tracks on line 12, the open Metro and the railway, and two houses whose blocked cells miss a strip by the wall.
  const known=[cellKey(2591,-712),cellKey(2734,-1817),cellKey(8844,-7566),cellKey(-736,-2601),cellKey(-3251,-5370),cellKey(-3153,-5747)],times=[['summer',12],['summer',22],['winter',12]] as const
  const picks=new Set([...known,...lawns.map(([x,z])=>cellKey(x,z))].filter(key=>keys.has(key)))
  for(const [list,count] of [[cells,30],[edges,15],[tracks,40]] as const)
    for(let i=0;i<count;i++)picks.add(list[Math.floor((i+.5)*list.length/count)])
  let animals=0,checks=0
  const visits=[...picks].sort().flatMap((key,n)=>(known.includes(key)?times:[times[n%3]]).map(time=>({key,time})))
  for(const {key,time:[season,hour]} of visits){
    const [tx,tz]=key.split('_').map(Number)
    around((tx+.5)*SIZE,(tz+.5)*SIZE)
    const herd=sampleTileHabitats(land,tx,tz,season,hour*3600).map(a=>settle(land,a))
    animals+=herd.length
    for(let step=0;step<20*8;step++){
      // Somebody runs at each animal in turn.
      const goal=herd[Math.floor(step/8)%Math.max(1,herd.length)]
      if(step)for(const a of herd)stepAnimal(land,a,1/8,[{x:goal.x+2,z:goal.z+1,speed:4,radius:1}],herd)
      if(step%8===0)for(const a of herd){
        if(a.flight)continue
        checks++
        const p=ground.surface(a.x,a.z),here=cellKey(a.x,a.z),name=`${a.species} at ${a.x.toFixed(1)} ${a.z.toFixed(1)}`
        assert.ok(keys.has(here)&&!p.missing,name+' is outside the city')
        assert.ok(!indoors(ground,a.x,a.z),name+' is indoors')
        assert.equal(a.swimming,p.kind==='water',name)
        assert.ok(a.swimming||!p.blocked&&!roads.includes(p.kind),`${name} is on ${p.kind}`)
        assert.ok(!rails.get(here)?.some(([x,y,z])=>Math.abs(y-a.y)<1.5&&Math.hypot(x-a.x,z-a.z)<1.5),name+' is on the rails')
      }
    }
  }
  assert.ok(animals>500)
  t.diagnostic(JSON.stringify({tiles:picks.size,animals,checks}))
})
