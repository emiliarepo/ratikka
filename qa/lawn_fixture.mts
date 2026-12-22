// Cut the ground around every event lawn out of a built city, so the placement
// test needs no city: node qa/lawn_fixture.mjs CITY
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {openCity} from './landings.mjs'
import {cellKey} from '../web/town/ground/spatial.js'
import {reach} from '../web/life/encounters/clearing.js'
import {lawns} from '../web/life/encounters/popups.js'
import {pedestrianIndex} from '../web/life/walkers/index.js'

const folder=process.argv[2]
if(!folder)throw Error('Usage: node qa/lawn_fixture.mjs CITY')
const half=reach+12,grid=4,cm=(n:number)=>Math.round(n*100)
const {ground,around}=openCity(folder),index=pedestrianIndex()
index.append((JSON.parse(gunzipSync(readFileSync(resolve(folder,'walkers.rc'))).toString()) as {loops:Parameters<typeof index.append>[0]}).loops)
const legend:string[]=[]
const sites=lawns.map(([x,z])=>{
  around(x,z)
  const base=cm(ground.surface(x,z).y),near=(u:number,v:number)=>Math.abs(u-x)<=half&&Math.abs(v-z)<=half
  // Row by row from the north-west: a run length and a letter. Blocked ground is its own kind.
  let kinds='',last=-1,run=0
  const heights:number[]=[]
  for(let k=-half;k<=half;k++)for(let i=-half;i<=half;i++){
    const p=ground.surface(x+i,z+k)
    if(p.missing)throw Error(`No ground at ${x+i} ${z+k}`)
    const kind=p.blocked?'!'+p.kind:p.kind
    let n=legend.indexOf(kind)
    if(n<0)n=legend.push(kind)-1
    if(n!==last){if(run)kinds+=run+String.fromCharCode(97+last);last=n;run=0}
    run++
    if((i+half)%grid===0&&(k+half)%grid===0)heights.push(cm(p.y)-base)
  }
  kinds+=run+String.fromCharCode(97+last)
  const tiles=[...new Set([-half,half].flatMap(i=>[-half,half].map(k=>cellKey(x+i,z+k))))].flatMap(key=>ground.tiles.get(key)??[])
  return {x,z,base,kinds,heights,
    plants:tiles.flatMap(t=>t.plants.filter(p=>p[3]>=.75&&near(p[0],p[2])).map(([u,,v,h])=>[cm(u-x),cm(v-z),cm(h)])),
    props:tiles.flatMap(t=>t.props.filter(p=>near(p[1],p[3])).map(([,u,,v])=>[cm(u-x),cm(v-z)])),
    ways:index.ways(x,z,half).map(([a,b,c,d])=>[cm(a-x),cm(b-z),cm(c-x),cm(d-z)]),
    buildings:tiles.flatMap(t=>t.buildings.flatMap(b=>b.rings.filter(r=>r[0].some(([u,v])=>near(u,v))).map(r=>r[0].map(([u,v])=>[cm(u-x),cm(v-z)]))))}
})
const out='tests/fixtures/lawns.json'
writeFileSync(out,`{"half":${half},"grid":${grid},"legend":${JSON.stringify(legend)},"sites":[\n${sites.map(s=>JSON.stringify(s)).join(',\n')}\n]}\n`)
console.log(out,sites.length)
