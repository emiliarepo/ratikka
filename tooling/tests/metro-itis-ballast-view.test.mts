import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {cellKey,Ground,hydrate,localSurface} from '../web/core/spatial.js'
import {alignment} from '../web/metro/bore/alignment.js'
import {itisAReviewed} from '../web/metro/itakeskus/a-approach-study.js'
import {itisBallastHidesTerrain,itisBallastRenderPlants,itisBallastSourceTiles,itisBallastTerrainFragment,
  itisCentralBallast,localItisBallastPreview} from '../web/metro/itakeskus/ballast-view.js'
import {itisLocal,itisWorld,platformY,streetY} from '../web/metro/itakeskus/layout.js'

const city=process.env.METRO_ITIS_A_CITY
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const f=itisCentralBallast
test('ballast preview requires the sealed local revision, released rail and explicit flag',()=>{
  const q='?qa&itakeskus-station-ballast-proof',r=itisAReviewed
  assert.ok(localItisBallastPreview(r.release,r.metro,'127.0.0.1',q))
  for(const [release,metro,host,query] of [
    [r.release,r.metro,'ratikka.emiliarepo.dev',q],
    [r.release,r.metro,'127.0.0.1','?qa&itakeskus-b-same-world'],
    [r.release,undefined,'127.0.0.1',q],
    [undefined,r.metro,'127.0.0.1',q],
    [r.release,r.metro,'127.0.0.1','?itakeskus-station-ballast-proof'],
  ] as const)assert.equal(localItisBallastPreview(release,metro,host,query),false)
})
test('the renderer cut fits the existing ballast and does not reach a ledge, platform, roof or neighbor',()=>{
  const testPoint=(x:number,y:number,z:number)=>itisBallastHidesTerrain(itisWorld([x,y,z]))
  assert.ok(testPoint(4.54,5.3,13.05))
  for(const y of [4.645,5.61,platformY,9.985,streetY])assert.equal(testPoint(4.54,y,13.05),false)
  for(const [x,z] of [[f.x0-.01,13.05],[f.x1+.01,13.05],[4.54,f.z0-.01],[4.54,f.z1+.01],[-30,5.31],[-30,18.19],[96,1.20]])
    assert.equal(testPoint(x,5.3,z),false)
  for(const [i,k] of [[37,-24],[38,-24]])assert.match(itisBallastTerrainFragment(i*192,k*192,192),/discard;/)
  for(const [i,k] of [[36,-24],[37,-23],[38,-25],[39,-24]])assert.equal(itisBallastTerrainFragment(i*192,k*192,192),'')
})
test('exact released terrain protrusions are removed only visually; all 25 known lower plants and no others leave the draw',{skip:!city},()=>{
  assert.ok(city)
  const read=(n:string)=>readFileSync(join(city,n))
  const index=read('../release.json')
  assert.equal(sha(index),itisAReviewed.release)
  const manifest=JSON.parse(String(index)) as Record<string,string>
  const decode=(n:string)=>{
    const bytes=read(n)
    assert.equal(sha(bytes),manifest[n],n)
    return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
  }
  const tiles=new Map(Object.entries(itisBallastSourceTiles).map(([k,digest])=>{
    const n='tiles/'+k+'.rc'
    assert.equal(manifest[n],digest,k)
    return [k,hydrate(decode(n))] as const
  }))
  const west=tiles.get('37_-24')!,east=tiles.get('38_-24')!
  assert.equal(itisBallastRenderPlants(west),west.plants)
  const view=itisBallastRenderPlants(east)
  const removed=east.plants.flatMap((p,i)=>view.includes(p)?[]:[i])
  assert.deepEqual(removed,[8,9,12,13,18,19,119,123,124,125,127,128,129,130,131,134,135,136,137,138,139,143,147,149,150])
  const higher=east.plants[8].slice() as typeof east.plants[number]
  higher[1]=10.90
  assert.equal(itisBallastRenderPlants({key:east.key,plants:[higher]})[0],higher)
  const different=east.plants[147].slice() as typeof east.plants[number]
  different[5]+=1
  assert.equal(itisBallastRenderPlants({key:east.key,plants:[different]})[0],different)
  const g=new Ground(decode('city.json'),decode('paths.rc'))
  for(const [k,tile] of tiles)g.tiles.set(k,tile)
  const metro=decode('metro.rc'),cases=[0,1] as const
  const count={before:0,hidden:0,west:0,concreteEnd:0}
  for(const dir of cases){
    const d=metro.directions[dir],route=alignment(d,metro.stations)
    const berth=d.stops.find((s:{station:string})=>s.station==='1000111').s
    for(let advance=-90;advance<=90;advance+=.5){
      const p=route.pose(berth+advance)
      const [x]=itisLocal([p.x,p.y,p.z]),key=cellKey(p.x,p.z),tile=tiles.get(key)
      if(!(x>=-45.88&&x<=88.14)||!tile)continue
      const at=localSurface(tile,p.x,p.z)
      const ground=g.surface(p.x,p.z)
      const visible=itisBallastHidesTerrain([p.x,at.y,p.z])
      assert.equal(g.surface(p.x,p.z).y,ground.y)
      if(dir===0&&at.y>p.y+.015){
        count.before++
        if(visible)count.hidden++
        else {assert.ok(x<=f.x0||x>=f.x1);count.concreteEnd++}
      }
      if(dir===1&&visible)count.west++
    }
  }
  assert.deepEqual(count,{before:53,hidden:52,west:0,concreteEnd:1})
  assert.equal(g.tiles.get(east.key),east)
  assert.ok(east.plants.length>view.length)
})
