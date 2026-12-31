import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,Mesh,MeshLambertMaterial} from 'three'
import {list,numbers,record} from '../web/core/rc.js'
import {createKarhupuisto} from '../web/town/places/karhupuisto/index.js'
import {Ground,hydrate,localSurface} from '../web/town/ground/spatial.js'
import {occupied} from '../web/town/buildings/walls.js'
import {routesFrom} from '../web/core/route.js'

test('Karhupuisto is optional, bounded and rejects broken features',()=>{
  const kit=createKarhupuisto()
  const empty=hydrate({version:1,i:1,k:-9,factor:1,props:[],plants:[],buildings:[],
    h:Buffer.alloc(193**2*2).toString('base64'),ground:Buffer.alloc(194**2).toString('base64'),
    blocked:Buffer.alloc(Math.ceil(193**2/8)).toString('base64')})
  assert.equal(kit.makeTile(empty,0),null)
  assert.equal(kit.makeTile({...empty,karhupuisto:'invalid'},2),null)
  for(const row of [null,[],['petal','x',[[350,-1575]]],['bench','x',[[355,-1574]]],
    ['post','x',[[355,NaN]]],['edge','x',[[354,-1557],[355,2]]],['grass','x',[]],
    ['bear','',[[344,-1575]]],['bloom','x',Array(1025).fill([360,-1570])]]){
    assert.throws(()=>kit.makeTile({...empty,karhupuisto:[row]},0),/Invalid Karhupuisto/)
  }
  kit.dispose()
})

const city=new URL('../web/city/',import.meta.url)
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',city))).toString())
const tile=existsSync(new URL('tiles/1_-9.rc',city))?read('tiles/1_-9'):undefined
const real=record(tile)&&tile.karhupuisto

test('Karhupuisto ground, silhouettes, seasons and both walking directions',{skip:!real},()=>{
  const paths=read('paths')
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',city),'utf8')),paths)
  for(const key of ['1_-9','1_-8','2_-9','2_-8'])ground.tiles.set(key,hydrate(read('tiles/'+key)))
  const kit=createKarhupuisto(),totals=[0,0],count:Record<string,number>={},trees=new Set<string|undefined>(),joins=new Map<string,number[]>(),wallIds=new Set<string>()
  for(const t of ground.tiles.values()){
    for(const level of [0,1,2]){
      const root=kit.makeTile(t,level)
      if(level===2){assert.equal(root,null);continue}
      assert.ok(root)
      // Only tufts in the lawns are left to it. The beds of the city grow the flowers and the bushes.
      const [solid,plants]=root.children.map(part)
      kit.update({season:'winter'})
      assert.ok(solid.material.visible&&!plants?.material.visible)
      kit.update({season:'summer'})
      assert.ok(plants?.material.visible??true)
      const parts=root.children.length
      let disposed=0
      for(const {geometry} of root.children.map(part)){
        assert.ok(geometry.index && geometry.boundingSphere)
        const {position}=geometry.attributes
        assert.ok(position instanceof BufferAttribute && position.array.every(Number.isFinite))
        assert.ok(geometry.index.array.every(i=>i<position.count))
        assert.ok(geometry.boundingSphere.radius<70)
        totals[level]+=geometry.index.count/3
        geometry.addEventListener('dispose',()=>disposed++)
      }
      root.userData.dispose()
      assert.equal(disposed,parts)
    }
    for(const [x,,z,h,,,id] of t.plants)if(x>=324&&x<392&&z>=-1592&&z<-1524&&h>=10)trees.add(id)
    for(const [id] of (t.walls??[]))if(id.startsWith('karhupuisto/'))wallIds.add(id)
    assert.ok(list(t.karhupuisto))
    for(const raw of t.karhupuisto){
      assert.ok(list(raw))
      const [kind,id,pts]=raw
      assert.ok(typeof kind==='string' && typeof id==='string' && list(pts) && pts.every(point))
      count[kind]=(count[kind]??0)+(['bloom','grass','shrub'].includes(kind)?pts.length:1)
      if(['bloom','grass','shrub','edge'].includes(kind))continue
      if(['wall','fence'].includes(kind)){
        for(const [x,z] of pts){
          assert.ok(occupied(t,x,z),id+' missing solid '+[x,z])
          if(x===384||z===-1536){
            const key=[x,z].join(',')
            const ys=joins.get(key)??[]
            ys.push(localSurface(t,x,z).y)
            joins.set(key,ys)
          }
        }
      }else{
        const [x,z]=pts[0]
        const [u,v]=pts[kind==='bear'?2:pts.length-1]
        assert.ok(ground.surface((x+u)/2,(z+v)/2).blocked,id)
      }
    }
  }
  kit.dispose()
  assert.ok(totals[0]>10000&&totals[0]<20000&&totals[1]>0&&totals[1]<totals[0]*.45,totals.join(' / '))
  assert.ok(trees.size>=16)
  assert.equal(wallIds.size,26)
  assert.ok(joins.size>=4)
  for(const [key,ys] of joins){assert.equal(ys.length,2,key);assert.equal(ys[0],ys[1],key)}
  assert.equal(count.bear,1)
  assert.equal(count.bench,5)
  assert.equal(count.post,9)
  assert.equal(count.seatbox,4)
  assert.equal(count.table,1)
  assert.ok(count.bloom>700&&count.grass>350&&count.shrub>=30)

  const routes=routesFrom(paths),r=routes['3-0'],back=routes['3-1']
  const rail=(s:number,route=r):[number,number]=>{const {x,z}=route.pose(s,2.1);return [x,z]}
  const walks:Record<string,[number,number][]>= {
   west:[[331.2,-1567.57],[338.4,-1574.1],[336.4,-1578.5],[340.8,-1580.8],[340.5,-1590.2]],
   east:[[390.6,-1561.8],[381.42,-1565.46],[375.2,-1567.32],[374.5,-1581.5]],
   north:[[340.8,-1580.8],[374.4,-1582.09]],
   gate:[rail(4784),[359.3,-1547.7],[361.3,-1552],[365.4,-1559.1],[375.2,-1567.2]],
   south:[[365,-1552.9],[369.4,-1549.5],[375.5,-1551.4],[380.8,-1557.2],[380.72,-1562.5]],
   h0255:[rail(4753),rail(4794)],
   h0256:[rail(3827,back),rail(3869,back)]
  }
  for(const [name,path] of Object.entries(walks))for(const fps of [15,60])for(const direction of [path,[...path].reverse()]){
    const p=ground.surface(...direction[0])
    assert.ok(!p.missing&&!p.blocked,name+' start')
    for(const [x,z] of direction.slice(1)){
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*fps/2.5),dx=(x-p.x)/n,dz=(z-p.z)/n
      for(let j=0;j<n;j++){
        const {x:u,y:h,z:v}=p
        assert.ok(ground.move(p,dx,dz),name+' blocked '+[u,v])
        assert.ok(Math.hypot(p.x-u-dx,p.z-v-dz)<.00001,name+' slides '+[u,v])
        // Existing platform lip. Ground elsewhere is continuous to a few cm.
        assert.ok(Math.abs(p.y-h)<(name==='gate'?.32:.04),name+' step '+[u,v])
        const kind=ground.surface(p.x,p.z).kind
        assert.ok(['gravel','asphalt pavement','platform'].includes(kind),name+' on '+kind)
      }
    }
  }
  assert.equal(ground.surface(378.48551,-1530.25508).blocked,false,'H0255 lamp')
})

function point(input:unknown):input is [number,number]{
  return numbers(input)&&input.length===2
}
function part(input:unknown){
  assert.ok(input instanceof Mesh)
  const geometry:unknown=input.geometry,material:unknown=input.material
  assert.ok(geometry instanceof BufferGeometry && material instanceof MeshLambertMaterial)
  return {geometry,material}
}
