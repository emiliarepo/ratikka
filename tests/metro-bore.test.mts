import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import * as T from 'three'
import {readMetro} from '../web/town/bridges/metro/data.js'
import {createMetrosilta} from '../web/town/bridges/metro/index.js'
import {createBores} from '../web/stations/tunnel/index.js'
import {alignment,type Direction} from '../web/stations/tunnel/alignment.js'
import {createMetroTrain,M300_LENGTH} from '../web/vehicles/m300/index.js'
import type {Station} from '../web/stations/parts/platforms/index.js'
import {wholeBore} from './fixtures/metro-bore.mjs'

test('both railheads continue through an open island and the bore closes beyond it',()=>{
  const station:Station={id:'a',fi:'a',sv:'a',entrances:[],platform:[[10,1.1,-1.68],[130,1.1,-1.68],[130,1.1,-21],[10,1.1,-21]]}
  const route:Direction={id:0,points:[[0,-100,0,0],[400,300,0,0]],stops:[{station:'a',s:170}]}
  const bore=createBores({directions:[route],stations:[station]},'light'),whole=wholeBore(bore)
  const ray=new T.Raycaster()
  function distance(x:number,y:number,z:number,dy:number,dz:number){
    ray.set(new T.Vector3(x,y,z),new T.Vector3(0,dy,dz))
    return ray.intersectObject(whole)[0]?.distance??Infinity
  }
  for(const x of [0,9.98,10.02,65,129.98,130.02,150]){
    for(const z of [-.762,.762])assert.ok(Math.abs(distance(x,2,z,-1,0)-2)<.005)
    for(const side of [-1,1]){
      const wall=distance(x,2,0,0,side)
      if(x>10&&x<130)assert.equal(wall,Infinity)
      else assert.ok(wall>1.6&&wall<3.1)
    }
  }
  bore.update({x:0,y:30,z:0})
  assert.ok(bore.group.children.every(c=>!c.visible))
  bore.update({x:0,y:2,z:0})
  assert.ok(bore.group.children.some(c=>c.visible))
  bore.dispose()
  assert.equal(bore.group.children.length,0)
})

test('a cold camera jump builds both tracks in view, reuses near ones and releases the rest',()=>{
  const routes:Direction[]=[
    {id:0,points:[[0,0,0,0],[1440,1440,0,0]],stops:[]},
    {id:1,points:[[0,1440,0,8],[1440,0,0,8]],stops:[]},
  ]
  const stations:Station[]=[]
  const bore=createBores({directions:routes,stations},'light')
  const move=(x:number,y=2)=>bore.update({x,y,z:0})
  const meshes=()=>{
    const result:T.Mesh[]=[]
    bore.group.traverse(obj=>{if(obj instanceof T.Mesh)result.push(obj)})
    return result
  }
  assert.equal(meshes().length,0)
  move(1100,15)
  assert.equal(meshes().length,0)
  move(1100)
  const first=meshes()
  assert.ok(first.length>0)
  const compiled=(dir:0|1,s:number)=>bore.chunks.find(c=>c.owner.direction===dir&&c.owner.a<=s&&s<c.owner.b&&c.group.parent===bore.group&&c.group.children.length)
  for(const [dir,s] of [[0,1100],[1,340]] as const){
    const rail=compiled(dir,s)
    assert.ok(rail?.group.visible)
    const ray=new T.Raycaster(new T.Vector3(1100,2,8*dir+.762),new T.Vector3(0,-1,0))
    assert.ok(Math.abs(ray.intersectObject(rail.group)[0].distance-2)<.005)
  }
  assert.equal(compiled(0,200),undefined)
  // Sections a little behind the train stay built, so a reversal reuses them.
  move(960)
  assert.ok(first.some(m=>!m.parent?.visible))
  assert.ok(first.every(m=>m.parent))
  move(1100)
  assert.deepEqual(meshes().filter(m=>m.parent?.visible),first)
  let disposed=0
  const count=(list:T.Mesh[])=>{for(const mesh of list)mesh.geometry.addEventListener('dispose',()=>disposed++)}
  const near=meshes()
  count(near)
  move(200)
  assert.equal(disposed,near.length)
  assert.ok(first.every(m=>!m.parent))
  assert.ok(compiled(0,200)?.group.visible)
  const all=meshes()
  count(all)
  bore.dispose()
  move(650)
  bore.dispose()
  assert.equal(disposed,near.length+all.length)
  assert.equal(compiled(0,200),undefined)
  assert.equal(bore.group.children.length,0)
})

for(const name of ['metro','metro-five','metro-daylight'])checkPack(name)

function checkPack(name:string){
  const pack=`.local/${name}/metro.rc`
  test(`${name} M300 body clears the fitted bores and portal throats on both tracks`,{skip:!existsSync(pack)},()=>{
    const {directions,stations}:{directions:Direction[];stations:Station[]}=JSON.parse(gunzipSync(readFileSync(pack)).toString())
    const bore=createBores({directions,stations},'high'),train=createMetroTrain()
    const geometry:T.BufferGeometry[]=[],approach:T.BufferGeometry[]=[]
    if(directions[0].bore&&existsSync(paths)){
      const city=new T.Group()
      createMetrosilta(city,JSON.parse(gunzipSync(readFileSync(paths)).toString()).metrosilta,true)
      city.traverse(obj=>{if(obj instanceof T.Mesh)approach.push(obj.geometry)})
    }
    wholeBore(bore).traverse(obj=>{
      if(obj instanceof T.Mesh){
        obj.geometry.computeBoundingSphere()
        geometry.push(obj.geometry)
      }
    })
    // Each car uses the same bogie spacing. Sweep the leading body's full rectangular
    // envelope with its real cantilever beyond the bogies, including both gangway ends.
    const body=train.group.children[3]
    const envelope=new T.Box3(new T.Vector3(-1.6,.23,-11.06),new T.Vector3(1.6,3.7,11.06))
    const inverse=new T.Matrix4(),triangle=new T.Triangle()
    for(const direction of directions){
      const track=alignment(direction,stations)
      const route={pose:(s:number)=>({...track.pose(s),tx:0,tz:0})}
      for(let s=12;s<track.end-12;s+=1){
        train.update(route,s-33.11)
        body.updateMatrix()
        inverse.copy(body.matrix).invert()
        const nearMouth=Math.abs(track.daylight(s))<24
        for(const mesh of nearMouth?geometry.concat(approach):geometry){
          if(mesh.boundingSphere!.distanceToPoint(body.position)>12)continue
          const vertex=mesh.getAttribute('position'),index=mesh.getIndex()!
          for(let i=0;i<index.count;i+=3){
            triangle.a.fromBufferAttribute(vertex,index.getX(i))
            if(!nearMouth&&triangle.a.distanceToSquared(body.position)>18**2)continue
            triangle.b.fromBufferAttribute(vertex,index.getX(i+1))
            triangle.c.fromBufferAttribute(vertex,index.getX(i+2))
            triangle.a.applyMatrix4(inverse)
            triangle.b.applyMatrix4(inverse)
            triangle.c.applyMatrix4(inverse)
            if(envelope.intersectsTriangle(triangle))assert.fail(`track ${direction.id}, ${s} m, ${triangle.a.toArray()}`)
          }
        }
      }
    }
    train.dispose()
    bore.dispose()
  })
}

const daylight='.local/metro-daylight/metro.rc',paths='web/city/paths.rc'
test('the city and bore share one rail seam at both mouths and leave REDI clear',
  {skip:!existsSync(daylight)||!existsSync(paths)},()=>{
  const {directions,stations}:{directions:Direction[];stations:Station[]}=JSON.parse(gunzipSync(readFileSync(daylight)).toString())
  const city=new T.Group()
  const data=JSON.parse(gunzipSync(readFileSync(paths)).toString()).metrosilta
  const axis=readMetro(data)[0].rows[0]
  createMetrosilta(city,data,true)
  city.updateMatrixWorld()
  const bore=createBores({directions,stations},'light'),whole=wholeBore(bore)
  const ray=new T.Raycaster()
  for(const direction of directions){
    const track=alignment(direction,stations)
    const mouth=direction.bore![1-direction.id],sign=direction.id===0?1:-1
    // The daylight archive has six underground stops; adding Lauttasaari
    // and Koivusaari extends the bore but leaves the east end unchanged.
    const expected=stations.filter(s=>s.id!=='1000107'&&s.id!=='1000108').map(s=>s.id)
    assert.deepEqual(expected.slice(-6),['1000101','1000102','1000103','1000104','1000105','1000106'])
    assert.deepEqual(track.halls.map(h=>h.station),direction.id?[...expected].reverse():expected)
    for(const u of [-7,-6.01,-5.99,-1,-.002,.002,1,1.8,7]){
      const s=mouth+sign*u
      for(const r of [-.76,.76]){
        // Measure u along the outdoor normal plane, independent of the train heading.
        const v=sign*axis.half+r
        const origin=Math.abs(u)<.01
          ?new T.Vector3(axis.x+u*axis.tx-v*axis.tz,track.pose(s).y+2,axis.z+u*axis.tz+v*axis.tx)
          :new T.Vector3(...track.world([s,2,r]))
        ray.set(origin,new T.Vector3(0,-1,0))
        const heads=(group:T.Group)=>ray.intersectObject(group).filter(hit=>Math.abs(hit.distance-2)<.005)
        assert.equal(heads(whole).length,u<0?1:0,`bore ${direction.id} ${u} ${r}`)
        assert.equal(heads(city).length,u>0?1:0,`city ${direction.id} ${u} ${r}`)
      }
      if(u<1.7){
        for(const [dy,dz] of [[1,0],[0,1],[0,-1]]){
          const from=new T.Vector3(...track.world([s,2,0]))
          ray.set(from,new T.Vector3(...track.world([s,2+dy,dz])).sub(from).normalize())
          const d=ray.intersectObjects([city,whole])[0]?.distance
          assert.ok(d>1.6&&d<4,`lining ${direction.id} ${u} ${dy} ${dz} ${d}`)
        }
      }
    }
    const redi=direction.stops.find(stop=>stop.station==='1000107')!
    for(const s of [redi.s-50,redi.s,redi.s+50]){
      for(const dy of [-1,1]){
        ray.set(new T.Vector3(...track.world([s,2,0])),new T.Vector3(0,dy,0))
        assert.equal(ray.intersectObject(whole).length,0)
      }
    }
  }
  bore.dispose()
})

import {sidingBore} from '../web/stations/tunnel/siding.js'
import type {TapiolaPocket} from '../web/travel/metro/tapiola-service.js'

test('Tapiola siding leaves the running tunnels lined towards Matinkylä',()=>{
  const stations:Station[]=['2000104','2000103'].map((id,i)=>{
    const x=i*1200
    return {id,fi:id,sv:id,entrances:[],platform:[[x,1.1,8],[x+100,1.1,8],[x+100,1.1,-8],[x,1.1,-8]]}
  })
  const east=alignment({id:0,points:[[0,-500,0,10],[2000,1500,0,10]],
    stops:[{station:'2000104',s:550},{station:'2000103',s:1750}]},stations)
  const west=alignment({id:1,points:[[0,1500,0,-10],[2000,-500,0,-10]],
    stops:[{station:'2000103',s:250},{station:'2000104',s:1450}]},stations)
  const pocket:TapiolaPocket={west:[[0,1250,0,-10],[400,850,0,0]],east:[[0,850,0,0],[400,1250,0,10]],
    westHold:100,eastHold:100,eastRelease:149}
  const map=new T.DataTexture(),junction=sidingBore(pocket,east,west,map)
  for(const x of [100,550,748,800,1020,1150,1240]){
    const shared=x>=800&&x<=1020
    assert.equal(junction.inJunction(east,x+500),shared)
    assert.equal(junction.inJunction(west,1500-x),shared)
  }
  junction.group.updateMatrixWorld()
  const toe=Math.floor(850+M300_LENGTH/2+1)
  for(const z of [8.45,10,11.55]){
    const ray=new T.Raycaster(new T.Vector3(toe+.5,2,z),new T.Vector3(0,1,0))
    assert.ok(ray.intersectObject(junction.group).length,'missing roof above east running track')
  }
  junction.dispose()
  map.dispose()
})

test('alternating tunnel strips preserve curved normals and the skew daylight seam',()=>{
  const points:Direction['points']=[[0,0,1,0],[20,20,2,0],[40,36,4,12],[80,36,5,52]]
  const track=alignment({id:0,points,stops:[],bore:[0,40]},[],[31,4,12])
  for(const s of [20,21,20,21,40,21,40,20,0]){
    const p=track.pose(s),a=track.pose(s-1),b=track.pose(s+1)
    const dx=b.x-a.x,dz=b.z-a.z
    for(const r of [-2.82,0,2.82]){
      const k=r/Math.hypot(dx,dz)
      assert.deepEqual(track.world([s,1.3,r]),s===40
        ?[p.x+r,p.y+1.3,p.z]
        :[p.x-dz*k,p.y+1.3,p.z+dx*k])
    }
  }
})
