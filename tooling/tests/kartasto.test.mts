import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {assertAtlas,coverage} from '../web/kartta/atlas.js'
import {networkFrom,checkRoutes} from '../web/kartta/data.js'
import {catalogue,rideOptions,search,vehicles} from '../web/finder/model.js'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'
import {Session} from '../web/core/session.js'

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

const city=new URL('../web/city/',import.meta.url)
if(['kartta','network','paths'].every(name=>existsSync(new URL(name+'.rc',city)))){
  const rc=(name: string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',city))).toString())
  test('compiled atlas, service shapes and playable stops share the map contract',()=>{
    assertAtlas(rc('kartta'))
    const paths=rc('paths'),network=networkFrom(rc('network'))
    const routes=dutyRoutes(routesFrom(paths),paths.turns)
    checkRoutes(routes)
    for(const [key,r] of Object.entries(routes))assert.equal(network.routes[key].line,r.line)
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
