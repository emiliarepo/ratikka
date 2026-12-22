import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHaakon} from '../web/town/places/haakon/index.js'
import {Ground,hydrate,type Tile} from '../web/town/ground/spatial.js'
import {Route} from '../web/core/route.js'

test('Haakoninlahti details are optional, finite and bounded',()=>{
  const kit=createHaakon()
  // Intentionally inject incomplete data at the tile decoder boundary.
  const malformed=(fields: Partial<Tile>)=>kit.makeTile(fields as Tile,0)
  assert.equal(malformed({}),null)
  for(const row of [null,[],['box','x',1,2,3,4,5,6,7],['seat','x',1,NaN,3,4,5,6,7],
    ['stone','x',0,1,2,0,1,2,.6],['base','x',0,1,2,900,1,2,30]]){
    assert.throws(()=>malformed({haakon:[row]}),/Invalid Haakoninlahti/)
  }
  kit.dispose()
})

const city=new URL('../web/city/',import.meta.url)
const read=(name: string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',city))).toString())
const paths=existsSync(new URL('paths.rc',city))?read('paths'):null
test('line 11 street geometry, collision and walks from both islands',{skip:!paths?.routes['11-0']},()=>{
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',city),'utf8')),paths)
  for(const key of ['20_2','21_0','21_1','21_2'])ground.tiles.set(key,hydrate(read('tiles/'+key)))
  const kit=createHaakon(),ids=new Set(),counts=[0,0,0]
  for(const tile of ground.tiles.values()){
    for(const level of [0,1,2] as const){
      const m=kit.makeTile(tile,level)
      if(level===2){assert.equal(m,null);continue}
      assert.ok(m, tile.key)
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
      counts[level]+=m.geometry.index!.count/3
      m.userData.dispose()
    }
    for(const [kind,id,x,y,z,u,v,w] of tile.haakon as [string,string,number,number,number,number,number,number][]){
      assert.ok(!ids.has(id),id)
      ids.add(id)
      if(['base','flats','school'].includes(kind))continue
      const p=ground.surface((x+u)/2,(z+w)/2)
      assert.ok(!p.missing&&p.blocked,id)
    }
  }
  kit.dispose()
  assert.ok(counts[0]<40000&&counts[1]<counts[0]*.6&&counts[1]>0)
  const r=new Route('11-0',paths.routes['11-0'])
  type XZ = [number,number]
  const point=(s: number): XZ=>{const p=r.pose(s,2.1);return [p.x,p.z]}
  const opposite=new Route('11-1',paths.routes['11-1'])
  const back=(s: number): XZ=>{const p=opposite.pose(s,2.1);return [p.x,p.z]}
  const tracks: Record<string,XZ[]>={
    inbound:[back(9005),back(9026),[4011.2,456.3],[4007,450.6]],
    inboundHill:[back(9005),back(8980),[4046.8,420],[4055,414]],
    south:[point(482), point(456), [4017,464], [4024.6,474.2], [4004.8,485.4],
      [4002,488], [4003,492], [3997,503], [3995,510], [3985,512],
      [3986,524]],
    park:[point(482), point(456), [4016.7,463.8], [4007,450.6], [3999,456.3],
      [3987.5,468], [3984.5,466], [3981.9,462], [3979.2,461.5], [3973.5,464.6],
      [3971,464.6], [3968.3,454.2], [3962.8,439.4], [3955.2,424.6], [3950.1,413.9]],
    north:[point(482), point(502), [4057,433.8], [4064.7,443.2], [4067.6,441.1],
      [4084.5,428.6], [4118,403.3], [4124,395], [4131,379], [4131,368],
      [4119,330], [4118,320], [4121,311], [4130,292], [4168,213]],
    west:[point(482), point(502), [4057,433.8], [4046.8,420], [4055,414],
      [4068,404], [4100.7,378], [4104,373.5], [4104,369], [4092,332],
      [4090,319], [4091,314], [4166,162]],
  }
  for(const [name,route] of Object.entries(tracks)){
    const p=ground.surface(...route[0])
    assert.equal(p.kind,'platform')
    for(const [x,z] of route.slice(1)){
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.1)
      const dx=(x-p.x)/n,dz=(z-p.z)/n
      for(let j=0;j<n;j++){
        const y=p.y
        assert.ok(ground.move(p,dx,dz),name+' blocked at '+[p.x,p.z])
        assert.ok(Math.abs(y-p.y)<.04,name+' step at '+[p.x,p.z])
        const surface=ground.surface(p.x,p.z)
        assert.ok(!['meadow','trees','shrub','rock','ground','water','garden'].includes(surface.kind),name)
      }
    }
    assert.ok(!ground.surface(p.x,p.z).blocked)
  }
})
