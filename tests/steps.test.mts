import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Raycaster,Vector3} from 'three'
import {list,record} from '../web/core/rc.js'
import {hydrate} from '../web/town/ground/spatial.js'
import {createSteps} from '../web/town/streets/steps/index.js'
import {readFlights,tread} from '../web/town/streets/steps/surface.js'

const row={source:['s1','w2'],axis:[-12,-10,-12,-24,4,3,7.2,25],bed:[[1000,40]],landing:.6}
const decode=(rows:unknown)=>readFlights(rows,new Int16Array(193**2),-1,-1)

test('a negative cell retains source identity, direction and level landings',()=>{
  const flights=decode([row])
  assert.ok(flights)
  assert.deepEqual(flights[0].source,row.source)
  assert.equal(tread(flights,-12,-9.5),3)
  assert.equal(tread(flights,-12,-10.1),3+4.2/25)
  assert.equal(tread(flights,-12,-24.5),7.2)
  assert.equal(tread(flights,-12,-24.7),undefined)
  assert.equal(tread(flights,-14.1,-15),undefined)
})

test('a mapped wall can support an independent stair way',()=>{
  const source=['w1','w2']
  assert.deepEqual(decode([{...row,source}])?.[0].source,source)
  assert.throws(()=>decode([{...row,source:['w2','w2']}]))
})

test('each source and bed sample can be claimed only once',()=>{
  for(const source of [['s1','w3'],['s3','w2'],['s1'],['s','w3']])
    assert.throws(()=>decode([row,{...row,source,bed:[]}]))
  assert.throws(()=>decode([row,{...row,source:['s3','w4']}]))
  assert.throws(()=>decode([{...row,landing:-1}]))
})

const root='web/city/'
test('the rendered top at every packed tread and landing matches walking height',
  {skip:!existsSync(root+'city.json')},t=>{
    const city:unknown=JSON.parse(readFileSync(root+'city.json','utf8'))
    assert.ok(record(city)&&list(city.cells))
    const kit=createSteps()
    let count=0
    for(const key of city.cells){
      assert.ok(typeof key==='string')
      const data=gunzipSync(readFileSync(root+'tiles/'+key+'.rc')).toString()
      if(!data.includes('"steps":'))continue
      const tile=hydrate(JSON.parse(data))
      if(!tile.flights)continue
      const mesh=kit.makeTile(tile,0)
      assert.ok(mesh)
      for(const f of tile.flights){
        const samples=Array.from({length:f.count},(_,i)=>(i+.5)*f.run)
        if(f.landing)samples.push(-f.landing/2,f.count*f.run+f.landing/2)
        for(const s of samples){
          const x=f.x+s*f.tx,z=f.z+s*f.tz
          const ray=new Raycaster(new Vector3(x,f.y+f.rise*f.count+2,z),new Vector3(0,-1,0))
          const hit=ray.intersectObject(mesh)[0]
          const y=tread(tile.flights,x,z)
          assert.ok(hit&&y!==undefined&&Math.abs(hit.point.y-y)<.0001,f.source.join()+' at '+s)
          count++
        }
      }
      mesh.geometry.dispose()
    }
    kit.dispose()
    if(!count)t.skip('No stairs in this city')
    else t.diagnostic(count+' tread and landing centres')
  })
