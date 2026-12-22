import {test} from 'node:test'
import {existsSync, readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {Raycaster,Vector3,type Intersection} from 'three'
import {linePose,xyz} from '../web/render/mesh.js'
import {Ground, hydrate, localSurface, cellKey} from '../web/town/ground/spatial.js'
import {list,record,finite} from '../web/core/rc.js'
import {section} from '../web/town/bridges/index.js'
import {createSompa} from '../web/town/places/sompa/index.js'

const dir=new URL('../web/city/',import.meta.url)
const rc=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',dir))).toString())
const paths=existsSync(new URL('paths.rc',dir))&&rc('paths')
const skip=!(record(paths)&&record(paths.routes)&&paths.routes['13-0'])
function district(){
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',dir),'utf8')),paths,section)
  for(const name of ['7_-5','7_-6','8_-5','8_-6','9_-6','9_-7','9_-8','9_-9','10_-9']){
    const tile=hydrate(rc('tiles/'+name))
    ground.tiles.set(tile.key,tile)
  }
  return ground
}

test('Aallonhalkoja passage, both landings and Junonkadun silta on foot',{skip},()=>{
  const ground=district()
  for(const [id,x,z,u,v] of [
    [1285960458,1800.421,-1184.458,1789.026,-1197.553],
    [508134710,1860.074,-1418.055,1864.113,-1434.587],
    [637973480,1871.726,-1415.177,1875.699,-1431.721],
    [1136167574,1879.611,-1430.75,1875.649,-1414.195],
  ]){
    for(const fps of [15,60])for(const reverse of [false,true]){
      const p=ground.surface(reverse?u:x,reverse?v:z)
      const n=Math.ceil(Math.hypot(u-x,v-z)*fps/3)
      const step=(reverse?-1:1)/n
      assert.ok(!p.blocked,id+' landing')
      for(let j=0;j<n;j++){
        assert.ok(ground.move(p,(u-x)*step,(v-z)*step),id+' at '+j+'/'+n)
        if(id===1285960458){
          const tile=ground.tiles.get(cellKey(p.x,p.z))
          assert.ok(tile)
          const sample=localSurface(tile,p.x,p.z)
          assert.ok(!sample.blocked&&sample.id===10&&sample.y<7)
        }else assert.ok(p.y>3&&p.y<4)
      }
    }
  }
  assert.equal(ground.surface(1869,-1425,.2).kind,'water')
  assert.ok(ground.surface(1798,-1193).blocked)
})

test('temporary site pieces have solid walls and finite decoration',{skip},()=>{
  const ground=district(),kit=createSompa(),ids=new Set(),shops=new Set()
  let cranes=0
  for(const tile of ground.tiles.values()){
    const mesh=kit.makeTile(tile,0)
    if(mesh){
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
      mesh.userData.dispose()
    }
    const sites=tile.sompa??[]
    assert.ok(list(sites))
    for(const site of sites){
      assert.ok(list(site))
      const [kind,id,x,y,z]=site
      assert.ok(typeof kind==='string'&&typeof id==='string'&&finite(x)&&finite(y)&&finite(z))
      assert.ok(!ids.has(id))
      ids.add(id)
      if(kind==='crane')cranes++
      const p=ground.surface(x,z)
      assert.ok(p.blocked&&Math.abs(p.y-y)<.2,id)
    }
    for(const b of tile.buildings){
      if(b.sompa===undefined)continue
      assert.ok(record(b.sompa)&&list(b.sompa.fronts))
      for(const row of b.sompa.fronts){
        assert.ok(record(row)&&list(row.shops))
        for(const shop of row.shops){
          assert.ok(record(shop)&&typeof shop.id==='string')
          assert.ok(!shops.has(shop.id),shop.id)
          shops.add(shop.id)
        }
      }
    }
  }
  assert.ok(cranes>0)
  assert.ok(shops.has('n13114017401')&&shops.has('n9620810044'))
  kit.dispose()
})

test('Nihti plazas and Aallonhalkoja promenade leave mapped walks open',{skip},()=>{
  const ground=district()
  for(const path of [
    [[1536.291,-966.614],[1609.656,-969.471],[1616.421,-969.736]],
    [[1625.634,-969.543],[1664.866,-970.22],[1688.01,-970.78]],
    [[1810.238,-1098.709],[1828.638,-1176.204],[1842.792,-1239.238],[1860.914,-1319.875],
      [1877.63,-1395.933],[1880.964,-1411.196],[1875.321,-1412.546],[1875.649,-1414.195]],
    [[1852.567,-1403.673],[1854.505,-1409.355],[1857.353,-1414.056],[1860.074,-1418.055]],
    [[1864.113,-1434.587],[1865.835,-1441.283]],
    [[1802.634,-1182.307],[1800.421,-1184.458]],
  ]){
    for(const order of [path,[...path].reverse()]){
      const p=ground.surface(order[0][0],order[0][1])
      assert.ok(!p.blocked)
      for(const [x,z] of order.slice(1)){
        assert.ok(ground.move(p,x-p.x,z-p.z),'walk to '+[x,z])
      }
    }
  }
})

test('Nihti site hut and bin ends have one skin down to the buried skirt',{skip},()=>{
  const ground=district(),kit=createSompa()
  const tile=ground.tiles.get('7_-5')
  assert.ok(tile)
  for(const level of [0,1]){
    const mesh=kit.makeTile(tile,level)
    assert.ok(mesh)
    for(const [x,y] of [[1456,3.54],[1463,3.55]]){
      const p=linePose(x,y,-915,-.02)
      for(const sign of [-1,1]){
        const direction=new Vector3(-sign*p.tx,0,-sign*p.tz)
        for(const height of [-.12,1.13]){
          const origin=new Vector3(...xyz(p,.37,height,sign*3.01))
          const hits:Intersection[]=new Raycaster(origin,direction,0,.011).intersectObject(mesh)
          assert.equal(hits.length,1,[level,x,sign,height].join(','))
          assert.ok(Math.abs(hits[0].distance-.01)<.0001)
        }
      }
    }
    mesh.userData.dispose()
  }
  kit.dispose()
})
