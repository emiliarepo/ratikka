import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {cityResponse} from '../web/town/ground/files.js'
import {gunzipSync,gzipSync} from 'node:zlib'
import {assertAtlas,coverage,streamAtlas} from '../web/ui/map/atlas.js'
import {drawnLines} from '../web/ui/map/network.js'
import {lineRows} from '../web/ui/trip/lines.js'
import {networkFrom,checkRoutes} from '../web/ui/map/data.js'
import {catalogue,rideOptions,search,vehicles} from '../web/ui/trip/catalogue.js'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {Session} from '../web/travel/session.js'

test('installed cells use half-open gameplay bounds at gaps and negative coordinates',()=>{
  const area=coverage(['-1_-1','0_-1','1_0','1_0'])
  assert.deepEqual(area.bounds,[-192,-192,384,192])
  assert.ok(area.contains(-192,-192))
  assert.ok(area.contains(0,-.01))
  assert.ok(!area.contains(0,0))
  assert.ok(area.contains(192,0))
  assert.ok(!area.contains(384,0))
  assert.ok(!area.contains(192,192))
  assert.throws(()=>coverage(['1_2_3']),/Invalid map cell/)
})

const shape=[[0,0],[20,5]]
const route={line:'12',headsign:'Nihti',stops:[['H0870','Nihti',20,5]],shape}
const network=(r: unknown)=>({routes:{east:r}})
const atlas={version:1,bounds:[0,0,10,10],sea:[],names:[],platforms:[],
  layers:{green:[],street:[],main:[],lane:[],rail:[],buildings:[],water:[],bridge:[]},
  relief:{bounds:[0,0,10,10],png:'xyz'}}

test('map requires usable geometry while a search-only direction may omit it',()=>{
  assert.equal(networkFrom(network(route)).routes.east.line,'12')
  for(const invalid of [undefined,[],[[0,0]],[[1,1],[1,1]],[[0,0],[1,Infinity]],Array(2)]){
    assert.throws(()=>networkFrom(network({...route,shape:invalid})),/shape|length/)
  }
  const lookup=(r: unknown)=>catalogue({network:network(r),routes:{},meta:{cells:[]}})
  assert.equal(lookup({...route,shape:undefined})[0].stops[0].name,'Nihti')
  for(const stops of [[],[null],[['H0870','Nihti',NaN,0]],[['H0870',5,0,0]]]){
    assert.throws(()=>lookup({...route,stops}),/service|stop/)
  }
})

test('municipal vegetation IDs are valid only in the green layer',()=>{
  const layer=(key:string,id:string)=>({...atlas,layers:{...atlas.layers,[key]:[[id,shape,null]]}})
  assertAtlas(layer('green','hsy:maanpeite_2024/09121200017528'))
  for(const id of ['hsy:','hsy: ','unknown'])assert.throws(()=>assertAtlas(layer('green',id)),/Invalid way/)
  assert.throws(()=>assertAtlas(layer('street','hsy:123')),/Invalid way/)
})

test('atlas rejects malformed drawing inputs before touching canvas',()=>{
  assertAtlas(atlas)
  for(const patch of [{bounds:[1,0,1,1]},{relief:null},{sea:[shape]},{names:[[1,2,3,4,'suburb']]},
    {layers:{}},{layers:{...atlas.layers,street:[[1,[],null]]}},
    {platforms:[{width:3,points:shape}]},{platforms:[{width:3,points:Array(2)}]}]){
    assert.throws(()=>assertAtlas({...atlas,...patch}),/Invalid|Missing/)
  }
})

test('touch atlas streams plain and gzipped ways across UTF-8 and JSON boundaries',async t=>{
  const label='Hämeentie "A", ] } \\ ['
  const street=Array.from({length:4000},(_,i)=>[i,shape,label])
  const raw={...atlas,layers:{...atlas.layers,street,green:[['hsy:123',shape,null]]}}
  const json=Buffer.from(JSON.stringify(raw,null,1))
  let bytes=json
  t.mock.method(globalThis,'fetch',async()=>new Response(new ReadableStream({
    start(controller){
      for(let i=0;i<bytes.length;i+=113)controller.enqueue(bytes.subarray(i,i+113))
      controller.close()
    }
  })))
  for(bytes of [json,gzipSync(json)]){
    const response=await cityResponse(new URL('https://example.invalid/kartta.rc'))
    assert.ok(response.body)
    const layers:Record<string,unknown[]>=Object.fromEntries(Object.keys(raw.layers).map(key=>[key,[]]))
    const meta=await streamAtlas(response.body,(key,id,points,count,name)=>{
      layers[key].push([id,Array.from({length:count},(_,i)=>[points[i*2],points[i*2+1]]),name])
    })
    assert.deepEqual({...meta,layers},raw)
    assert.deepEqual(meta.layers.street,[])
  }
})

test('touch atlas delivers validated geometry before the response finishes',async()=>{
  const way=[1,shape,'Mannerheimintie']
  const prefix=JSON.stringify(Array(3000).fill(way)).slice(1,-1)
  let delivered=0
  const body=new ReadableStream<Uint8Array>({
    start(controller){
      controller.enqueue(new TextEncoder().encode('{"layers":{"street":['+prefix+','))
    },
    pull(controller){
      assert.ok(delivered>0&&delivered<=3000)
      controller.enqueue(new TextEncoder().encode('[1,[],null]]}}'))
      controller.close()
    }
  },{highWaterMark:0})
  await assert.rejects(streamAtlas(body,()=>{delivered++}),/Invalid way/)
})

test('numbers of the atlas come out as JSON has them',async()=>{
  const lines=['[-0,0.5]','[ 1.25e2 , -3E-2]','[12345.678901234567,-99999.9]','[0.1,100000]'],text=JSON.stringify(atlas)
  const seen:number[]=[]
  await streamAtlas(new Blob([text.replace('"green":[]','"green":[[7,['+lines.join(',\n')+'],"Töölö \\u0041"]]')]).stream(),
    (_key,id,points,count,name)=>{
      assert.deepEqual([id,name],[7,'Töölö A'])
      seen.push(...points.subarray(0,count*2))
    })
  assert.deepEqual(seen,lines.flatMap(line=>JSON.parse(line) as number[]))
  for(const bad of ['[.5,1]','[1.,1]','[-,1]','[1,2,3]','[1]','[100001,0]','[1e999,0]','["1",0]','[1 2]','[null,0]'])
    await assert.rejects(streamAtlas(new Blob([text.replace('"green":[]','"green":[[7,[[0,0],'+bad+'],null]]')]).stream(),()=>{}),bad)
})

test('touch atlas rejects corrupt ways, incomplete metadata and trailing data',async()=>{
  const text=JSON.stringify(atlas)
  for(const broken of [
    text.slice(0,-1),text+'{}',text.replace('"green":[]','"green":[[1,[],null]]'),
    text.replace('"street":[]','"street":[["hsy:1",[[0,0],[1,1]],null]]'),
    text.replace('"main":[]','"main":[[1,[[0,0],[1,1]],null],]'),
    text.replace('"lane":[]','"lane":[],"lane":[]'),text.replace('"rail":[]','"constructor":[]'),
    text.replace('"version":1','"version":2'),text.replace('"png":"xyz"','"png":null'),
    text.replace('"water":[]','"water":["'+'x'.repeat(1100000))
  ]){
    const body=new Blob([broken]).stream()
    await assert.rejects(streamAtlas(body,()=>{}))
    assert.equal(body.locked,false)
  }
})

const city=new URL('../web/city/',import.meta.url)
if(['kartta','network','paths'].every(name=>existsSync(new URL(name+'.rc',city)))){
  const rc=(name: string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',city))).toString())
  test('compiled atlas, service shapes and playable stops share the map contract',()=>{
    assertAtlas(rc('kartta'))
    const paths=rc('paths'),network=networkFrom(rc('network'))
    const routes=dutyRoutes(routesFrom(paths),paths.turns)
    checkRoutes(routes)
    for(const [key,r] of Object.entries(routes))assert.equal(network.routes[key].line,r.line)
    const offered=lineRows(catalogue({network,routes,meta:{cells:[]}})),drawn=drawnLines(offered,network,[])
    assert.deepEqual(drawn.map(d=>d.key),offered.map(d=>d.key))
    for(const [key,r] of Object.entries(routes))assert.ok(drawn.some(d=>d.line===r.line),key)
    const [route]=Object.values(routes)
    route.stops[0].x=NaN
    assert.throws(()=>checkRoutes(routes),/stop/)
  })
  if(existsSync(new URL('timetable.rc',city))&&rc('paths').routes['2-0']){
    test('two-digit Valmet searches keep the live car number, duty and offset on boarding',()=>{
      const paths=rc('paths'),routes=dutyRoutes(routesFrom(paths),paths.turns)
      const g=new Session(routes,new DutyTable(routes,rc('timetable'),paths.turns))
      const dirs=catalogue({network:rc('network'),routes,meta:{cells:[]}})
      g.clock=17*3600+32*60
      g.refresh()
      const cars=vehicles(dirs,g)
      const car=cars.find(c=>c.entry.stock==='valmet'&&c.number<100)
      assert.ok(car)
      for(const query of [String(car.number),'#'+car.number,'tram Valmet '+car.number]){
        const found=search(cars,query,null,car)
        assert.ok(found.includes(car))
        assert.ok(found.every(c=>c.number===car.number))
      }
      assert.ok(!search(cars,'artic',null,car).includes(car))
      const options=rideOptions(g,car)
      assert(options)
      assert.equal(options.stock,'valmet')
      assert.equal(options.number,car.number)
      g.start(options)
      assert.equal(g.number,car.number)
      assert.equal(g.stock,'valmet')
      assert.equal(g.controlled,car.entry.uid)
      assert.equal(g.ride?.run,car.entry.run)
      assert.equal(g.ride?.offset,car.entry.offset)
    })
  }
}
