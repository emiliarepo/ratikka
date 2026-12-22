import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,InterleavedBufferAttribute,Mesh,MeshBasicMaterial,Material,Raycaster,Vector3} from 'three'
import {blocks,createLansi,replacedIds} from '../web/town/landmarks/lansi/index.js'
import {angle,blades,cores,east,portals,south,taxi,type Plan} from '../web/town/landmarks/lansi/site.js'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {occupied,type WallTile,type Polygon} from '../web/town/buildings/walls.js'

const c=Math.cos(angle),s=Math.sin(angle)
const world=(u:number,v:number):Plan=>[east+c*u-s*v,south+s*u+c*v]
const point=(u:number,y:number,v:number)=>{
  const [x,z]=world(u,v)
  return new Vector3(x,y,z)
}
const blocked=(u:number,v:number,y=3.8)=>blocks(...world(u,v),y)
const overrides:unknown=JSON.parse(execFileSync('python3',['-B','-c',
  'import json;from compiler.lansi import wall_overrides;print(json.dumps(wall_overrides()))'],
  {cwd:new URL('..',import.meta.url),encoding:'utf8'}))
function isPolygon(value:unknown):value is Polygon{
  return Array.isArray(value)&&value.every(ring=>Array.isArray(ring)&&ring.every(
    point=>Array.isArray(point)&&point.length===2&&point.every(Number.isFinite)))
}
assert.ok(overrides&&typeof overrides==='object'&&'b794284' in overrides&&Array.isArray(overrides.b794284))
const walls:NonNullable<WallTile['walls']>=[]
for(const poly of overrides.b794284 as unknown[]){
  assert.ok(isPolygon(poly))
  walls.push(['b794284',poly])
}

test('West Terminal 2 keeps the surveyed crown, door line and open undercroft',()=>{
  assert.deepEqual(replacedIds,['b794282','b794284'])
  const model=createLansi()
  model.group.updateMatrixWorld(true)
  const hit=(origin:Vector3,direction:Vector3)=>new Raycaster(origin,direction).intersectObject(model.group)[0]
  const down=(u:number,v:number)=>hit(point(u,40,v),new Vector3(0,-1,0)).point.y
  assert.ok(Math.abs(down(0,70.55)-26.56)<.05)
  assert.ok(Math.abs(down(8,4)-19.62)<.03)
  const dir=point(0,0,1).sub(point(0,0,0)).normalize()
  const door=hit(point(-6,5,-11),dir),glass=hit(point(-6,16,-11),dir)
  assert.ok(door.distance>10.78&&door.distance<11.1)
  assert.ok(glass.distance<8.19&&glass.distance>8.02)
  for(const [u,v] of [[-35,107],[35,107],[-52.8,151],[54.1,151],[72.6,-17]]){
    assert.equal(blocked(u,v),false)
    const deck=hit(point(u,4,v),new Vector3(0,1,0))
    assert.ok(deck&&deck.point.y>11.45&&deck.point.y<11.65,[u,v,deck?.point.y].join(' '))
  }
  model.dispose()
})

test('Bounded batches, valid triangles and stable update and disposal at both detail levels',t=>{
  for(const level of [0,1,2]){
    const model=createLansi(level),root=model.group
    assert.equal(root.children.length,3) // browser adds one local lettering atlas
    let tris=0,bytes=0,disposals=0
    const a=new Vector3(),b=new Vector3(),c=new Vector3()
    for(const child of root.children){
      assert.ok(child instanceof Mesh&&child.material instanceof Material)
      const {geometry:g,material:m}=child
      assert.ok(g instanceof BufferGeometry&&g.index)
      const p=g.attributes.position,index=g.index.array
      tris+=index.length/3
      const arrays=new Set([index,...Object.values(g.attributes).map(attr=>{assert.ok(attr instanceof BufferAttribute||attr instanceof InterleavedBufferAttribute);return attr.array})])
      for(const arr of arrays){
        bytes+=arr.byteLength
        assert.ok(arr.every(Number.isFinite))
      }
      for(let i=0;i<index.length;i+=3){
        a.fromBufferAttribute(p,index[i])
        b.fromBufferAttribute(p,index[i+1])
        c.fromBufferAttribute(p,index[i+2])
        assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-14,'collapsed triangle '+i/3)
      }
      for(const part of [g,m])part.addEventListener('dispose',()=>disposals++)
    }
    t.diagnostic('quality '+level+' — '+tris+' triangles, '+bytes+' bytes before lettering')
    assert.ok(tris<(level?9000:4400)&&bytes<553000)
    const light=root.children[2]
    assert.ok(light instanceof Mesh&&light.material instanceof MeshBasicMaterial)
    const lights=light.material.color,day=lights.r
    model.update(1,79100)
    assert.ok(lights.r>day)
    for(const n of [Infinity,NaN,-.3,0])model.update(n,0)
    assert.equal(lights.r,day)
    model.dispose()
    model.dispose()
    assert.equal(disposals,6)
    assert.equal(root.children.length,0)
  }
})

test('Enclosed lift rooms agree with compiler walls and the two queuing areas remain open',()=>{
  assert.deepEqual(Object.keys(overrides),['b794284'])
  const tile={walls}
  for(const [a,b,c,d] of cores){
    const u=(a+b)/2,v=(c+d)/2
    assert.ok(blocked(u,v))
    if(u>0)assert.ok(occupied(tile,...world(u,v)))
  }
  for(const [u,v] of [...taxi,...blades,[16,71.4],[-16,71.4],[60.7,8.2],[0,40],[-8,.1],[4,98]])assert.ok(blocked(u,v))
  for(const [u,v] of portals)for(const du of [-2.34,2.34])assert.ok(blocked(u+du,v))
  for(const [u,v] of [[72.6,-17],[53.4,32.4],[54,126],[87.4,-130],[94.4,-420]]){
    assert.equal(blocked(u,v),false)
    assert.equal(occupied(tile,...world(u,v)),false)
  }
  assert.equal(blocked(-6,-1.4),false)
  assert.equal(blocked(11.9,-1.4),false)
  assert.equal(blocked(0,-15),false)
  assert.equal(blocks(0,0,4),false)
})

// Mapped end points of w969241405 and w969241404, followed by the two
// outdoor door thresholds. Also exercise the actual service lanes under
// the elevated hall and w1022886802 / w1022886804 under the east passage.
const routes:Plan[][]=[
  [[-5,-89],[-5.8,-65.8],[5,-42],[5,-12],[-6.2,-1.4]],
  [[6.2,-117.65],[6.6,-65.9],[8,-35],[11.9,-1.4]],
  [[-35.3,88],[-35.2,128.9]], [[35,86],[35.4,129.1]],
  [[-46.4,99],[-46.6,132.4]], [[44.7,95.9],[45,132.5]],
  [[-20.2,73.1],[-18,123.3]], [[21.8,72.8],[21.6,117.6],[15.8,122]],
  [[74.6,-55.6],[72.6,-36.3],[72.6,.1],[71.8,18.1]],
  [[44.7,95.9],[44.8,43.7],[50.5,34.7],[71.8,18.1]]
]
function walk(ground?:Ground){
  let count=0,maxStep=0
  for(const hz of [15,60])for(const path of routes)for(const points of [path,[...path].reverse()]){
    const [x,z]=world(...points[0]),p=ground?.surface(x,z)??{x,z,y:3.8,blocked:false}
    assert.ok(!p.blocked)
    for(const target of points.slice(1)){
      const [x,z]=world(...target)
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/3)
      const dx=(x-p.x)/n,dz=(z-p.z)/n
      for(let i=0;i<n;i++){
        const prev=p.y
        if(ground)assert.ok(ground.move(p,dx,dz),'ground near '+[p.x,p.z])
        else{p.x+=dx;p.z+=dz}
        assert.ok(!blocks(p.x,p.z,p.y),'pillar near '+[p.x,p.z])
        maxStep=Math.max(maxStep,Math.abs(p.y-prev))
        count++
      }
    }
  }
  return {count,maxStep}
}
test('Both walks and service lanes at 15 and 60 Hz',()=>assert.ok(walk().count>20000))

const city=new URL('../web/city/',import.meta.url)
const tileFiles=['-10_10','-10_11','-10_12','-9_10','-9_11','-9_12','-8_11'].map(k=>new URL('tiles/'+k+'.rc',city))
const available=tileFiles.every(file=>existsSync(file))&&existsSync(new URL('city.json',city))
test('Cloned terrain with the east gallery wall substitution',{skip:!available},t=>{
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',city),'utf8')),{bridges:[],platforms:[]})
  for(const file of tileFiles){
    const tile=hydrate(JSON.parse(gunzipSync(readFileSync(file)).toString()))
    tile.walls=[...(tile.walls??[]).filter(([id])=>id!=='b794284'),...walls]
    ground.tiles.set(tile.key,tile)
  }
  const {count,maxStep}=walk(ground)
  t.diagnostic(count+' movement steps, largest terrain step '+maxStep.toFixed(4)+' m')
  assert.ok(maxStep<.2)
})
