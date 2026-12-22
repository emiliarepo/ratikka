import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3,Box3,BufferAttribute,BufferGeometry,InterleavedBufferAttribute,Mesh,MeshLambertMaterial} from 'three'
import {createVanhaHalli,replacedIds} from '../web/town/landmarks/vanhahalli/index.js'
import {Ground,hydrate,localSurface} from '../web/town/ground/spatial.js'
import {routesFrom} from '../web/core/route.js'
import {packSurface} from '../web/render/packed.js'

const base=new URL('../.local/captures/vanhahalli/',import.meta.url)
const file=new URL('site.json',base)
type Prop=readonly [kind:string,x:number,y:number,z:number,id:string]
type StepDeck={axis:readonly [number,number,number,number,number,...number[]]}
function isProp(value:unknown):value is Prop{
  return Array.isArray(value)&&value.length===5&&typeof value[0]==='string'&&
    value.slice(1,4).every(Number.isFinite)&&typeof value[4]==='string'
}
function isDeck(value:unknown):value is StepDeck{
  return !!value&&typeof value==='object'&&'axis' in value&&Array.isArray(value.axis)&&
    value.axis.length>=5&&value.axis.every(Number.isFinite)
}
function readSite(){
  if(!existsSync(file))return null
  const site:unknown=JSON.parse(readFileSync(file,'utf8'))
  assert.ok(site&&typeof site==='object'&&'deck' in site&&'routes' in site&&'props' in site)
  assert.ok(isDeck(site.deck)&&Array.isArray(site.props)&&site.props.every(isProp))
  return {deck:site.deck,routes:site.routes,props:site.props}
}
const site=readSite()
const needSite={skip:site?false:'Requires the local Vanha Halli site fixture and four packed southern city tiles'}
const observer=(x:number)=>({position:new Vector3(378.15+x,4,413.9)})

for(const mobile of [false,true])test('Vanha kauppahalli geometry, dusk and disposal '+(mobile?'phone':'high'),()=>{
  assert.deepEqual(replacedIds,['b741324','b831827'])
  const model=createVanhaHalli({mobile,street:site?.props})
  const parts=model.group.children
  assert.equal(parts.length,5)
  const bounds=new Box3().setFromObject(model.group)
  assert.ok(bounds.max.y>17&&bounds.max.y<17.3)
  assert.ok(bounds.max.z-bounds.min.z>86&&bounds.max.z-bounds.min.z<90)
  let disposed=0,bytes=0,triangles=0,texels=0
  const destroy=()=>disposed++
  for(const part of parts){
    assert.ok(part instanceof Mesh&&part.geometry instanceof BufferGeometry&&part.material instanceof MeshLambertMaterial)
    const {geometry:g,material:m}=part
    const p=g.attributes.position
    assert.ok(g.index&&g.index.count%3===0)
    for(const attr of Object.values(g.attributes)){
      assert.ok(attr instanceof BufferAttribute||attr instanceof InterleavedBufferAttribute)
      assert.equal(attr.count,p.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    const a=new Vector3(),b=new Vector3(),c=new Vector3()
    const ids=g.index.array
    assert.ok(ids.every(i=>i<p.count))
    for(let i=0;i<ids.length;i+=3){
      a.fromBufferAttribute(p,ids[i])
      b.fromBufferAttribute(p,ids[i+1])
      c.fromBufferAttribute(p,ids[i+2])
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-16,'collapsed triangle '+i/3)
    }
    if(mobile)packSurface(g)
    triangles+=ids.length/3
    bytes+=ids.byteLength
    for(const buffer of new Set(Object.values(g.attributes).map(attr=>{
      assert.ok(attr instanceof BufferAttribute||attr instanceof InterleavedBufferAttribute)
      return attr.array
    })))bytes+=buffer.byteLength
    g.addEventListener('dispose',destroy)
    m.addEventListener('dispose',destroy)
    if(m.map){
      const image:unknown=m.map.image
      assert.ok(image&&typeof image==='object'&&'data' in image&&ArrayBuffer.isView(image.data))
      texels+=image.data.byteLength
      m.map.addEventListener('dispose',destroy)
    }
  }
  assert.equal(texels,524288)
  assert.ok(triangles<25000)
  const window=parts.find(o=>o.name==='Halli-ikkunat')
  assert.ok(window instanceof Mesh&&window.material instanceof MeshLambertMaterial)
  const pane=window.material
  const daylight=pane.emissive.r
  model.update({night:1},observer(24))
  assert.ok(pane.emissive.r>daylight+.7&&parts.every(p=>p.visible))
  model.update({night:0},observer(190))
  assert.equal(parts.filter(p=>p.visible).length,4)
  const far=parts.filter(p=>p.visible).reduce((n,p)=>{
    assert.ok(p instanceof Mesh&&p.geometry instanceof BufferGeometry&&p.geometry.index)
    return n+p.geometry.index.count/3
  },0)
  console.log({mobile,triangles,far,bytes,texels})
  model.update({},observer(140))
  assert.equal(parts.every(p=>p.visible),!mobile)
  model.update({},observer(1500))
  assert.equal(model.group.visible,false)
  model.dispose()
  assert.equal(parts.length,0)
  assert.equal(disposed,12)
})

test('Street reader rejects malformed RC rows and positions outside this site',()=>{
  for(const street of [null,[[1]], [['cycle',378,2,414,23]],[['other',378,2,414,'x']],
    [['flowers',378,NaN,414,'y']],[['gantry',354,2,414,'z']]]){
    assert.throws(()=>createVanhaHalli({street}),/Eteläranta/)
  }
})

function ground(){
  assert.ok(site)
  const meta:unknown=JSON.parse(readFileSync(new URL('../web/city/city.json',import.meta.url),'utf8'))
  const g=new Ground(meta,{bridges:[],platforms:[],crossings:[site.deck]})
  for(const key of ['1_1','1_2','2_1','2_2']){
    const tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL('../web/city/tiles/'+key+'.rc',import.meta.url))).toString()))
    assert.ok(tile.walls)
    assert.equal(tile.walls.filter(([id])=>id==='b741324').length,1)
    g.tiles.set(key,tile)
  }
  return g
}

test('Register entrances and fixtures stop the walker on both sides of tile seams',needSite,()=>{
  assert.ok(site)
  const g=ground()
  for(const [,x,,z,key] of site.props)assert.ok(g.surface(x,z).blocked,key)
  for(const [x,z,dx,dz] of [[375.97,369.8,0,2],[380.5,458.2,0,-2],[367.86,414,2,0],
                           [388.6,414,-2,0],[391.65,423,-2,0]]){
    const p=g.surface(x,z)
    assert.ok(!p.blocked,JSON.stringify(p))
    assert.ok(!g.move(p,dx,dz))
  }
})

for(const fps of [15,60])test('Eteläranta pavement and both line 2 directions at '+fps+' Hz',needSite,()=>{
  assert.ok(site)
  const g=ground()
  const loop:[number,number][]=[[366.6,369],[367.88,414],[371.5,461.6],[395,460.6],[392.3,414],[388.6,368.2],[366.6,369]]
  for(const path of [loop,loop.toReversed()]){
    const p=g.surface(...path[0])
    for(const [x,z] of path.slice(1)){
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*fps/2.5),dx=(x-p.x)/n,dz=(z-p.z)/n
      for(let j=0;j<n;j++)assert.ok(g.move(p,dx,dz),'walking '+p.x+','+p.z)
    }
  }
  const routes=routesFrom({version:1,routes:site.routes})
  for(const key of ['2-0','2-1']){
    const r=routes[key],centre=r.nearest(378,414).s
    for(let s=centre-60;s<=centre+60;s+=6/fps){
      for(const lateral of [-1.6,0,1.6]){
        const {x,z,y}=r.pose(s,lateral)
        const point=g.surface(x,z)
        assert.ok(!point.blocked,key+' blocked at '+s)
        assert.ok(Math.abs(point.y-y)<.09,key+' ground at '+s)
      }
    }
  }
})

test('Walk all five tread strips in both directions. Keep dry treads above the terrain and block the sea',needSite,()=>{
  assert.ok(site)
  const g=ground()
  const [a,b,u,v,L]=site.deck.axis
  const at=(s:number,d:number):[number,number]=>[a+s*u-d*v,b+s*v+d*u]
  for(let s=.075;s<L;s+=.1){
    const p=g.surface(...at(s,2.4))
    const heights=new Set()
    for(let j=1;j<=47;j++){
      assert.ok(g.move(p,.05*v,-.05*u),'descending at '+s)
      if(j<7)continue
      const t=g.surface(...at(s,2.4-.05*j))
      assert.equal(t.kind,'bridge')
      const tile=g.tiles.get(t.tile)
      assert.ok(tile&&localSurface(tile,t.x,t.z).y<t.y)
      heights.add(t.y.toFixed(3))
    }
    assert.equal(heights.size,5)
    assert.ok(!g.move(p,.6*v,-.6*u))
    for(let j=1;j<=47;j++)assert.ok(g.move(p,-.05*v,.05*u),'ascending at '+s)
  }
})
