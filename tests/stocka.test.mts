import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,Material,Mesh} from 'three'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {createStocka,replacedIds,jouluikkuna} from '../web/town/landmarks/stocka/index.js'
import {site} from '../web/town/landmarks/stocka/site.js'

test('Stockmann replaces one shell, batches static details and releases every mesh',()=>{
  assert.deepEqual(replacedIds,['b739700'])
  const store=createStocka(),objects=[...store.group.children]
  assert.ok(objects.length<6)
  let triangles=0,released=0,peak=-Infinity
  for(const child of objects){
    const {geometry,material}=part(child)
    assert.ok(geometry.index)
    assert.ok(!Array.isArray(material)&&geometry.groups.length===0)
    const p=geometry.getAttribute('position')
    assert.ok(p instanceof BufferAttribute && p.array.every(Number.isFinite))
    assert.ok(geometry.index.array.every(i=>i<p.count))
    for(let i=0;i<p.count;i++)peak=Math.max(peak,p.getY(i))
    triangles+=geometry.index.count/3
    for(const item of [geometry,material])item.addEventListener('dispose',()=>released++)
  }
  assert.ok(triangles<30000)
  assert.equal(peak,60.5)
  store.dispose()
  assert.equal(store.group.children.length,0)
  assert.equal(released,objects.length*2)
})

test('four dials keep the same local time, including over midnight and on a backward seek',()=>{
  const store=createStocka()
  const p=part(store.group.getObjectByName('Stockan kello')).geometry.getAttribute('position')
  assert.ok(p instanceof BufferAttribute)
  assert.equal(p.count,32)
  const check=(time:number)=>{
    store.update(1,time)
    for(let i=0;i<p.count;i+=4){
      const theta=time*2*Math.PI/(i%8===0?43200:3600)
      const delta=(f:(i:number)=>number)=>(f(i+2)+f(i+3)-f(i)-f(i+1))/2
      const x=delta(j=>p.getX(j)),y=delta(j=>p.getY(j)),z=delta(j=>p.getZ(j))
      const face=Math.floor(i/8),a=(face+.5)*Math.PI/2
      const dx=site[3][0]-site[2][0],dz=site[2][1]-site[3][1]
      const angle=Math.atan2(dz,dx)-a
      const u=x*Math.cos(angle)+z*Math.sin(angle)
      const length=(i%8===0?.258:.381)+.055
      assert.ok(Math.abs(u-length*Math.sin(theta))<.00005)
      assert.ok(Math.abs(y-length*Math.cos(theta))<.00005)
    }
  }
  for(const t of [0,900,10800,23135,86400,4863])check(t)
  const version=p.version
  store.update(0,4863.9)
  assert.equal(p.version,version)
  store.dispose()
})

const url=(name:string)=>new URL('../web/city/'+name,import.meta.url)
const rc=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(url(name+'.rc'))).toString())
const keys=['-2_0','-1_0','-2_1','-1_1']
const available=keys.every(key=>existsSync(url('tiles/'+key+'.rc')))
test('arcades leave walking room and closed doors retain municipal collision',{skip:!available},()=>{
  const ground=new Ground(JSON.parse(readFileSync(url('city.json'),'utf8')),rc('paths'))
  for(const key of keys)ground.tiles.set(key,hydrate(rc('tiles/'+key)))
  const store=createStocka()
  for(const mesh of store.group.children){
    const p=part(mesh).geometry.getAttribute('position')
    for(let k=0;k<p.count;k++){
      if(p.getY(k)>10)continue
      const at=ground.surface(p.getX(k),p.getZ(k))
      assert.ok(at.blocked||p.getY(k)-at.y>2.35,'street detail in the walking corridor')
    }
  }
  for(let i=0;i<6;i++){
    const [east,north]=site[i],dx=site[i+1][0]-east,dz=north-site[i+1][1]
    const len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len
    const probe=(u:number,d:number)=>ground.surface(east-300+u*dx+d*nx,200-north+u*dz+d*nz)
    const walk=probe(.04,1.94)
    assert.ok(!walk.blocked&&ground.move(walk,.92*dx,.92*dz))
    const entry=[5,4,0,2,0,5][i],n=[12,8,1,6,1,10][i]
    const u=(.8+(entry+.5)*(len-1.6)/n)/len
    const approach=probe(u,2.4)
    assert.ok(!approach.blocked&&ground.move(approach,-.6*nx,-.6*nz))
    assert.equal(ground.move(approach,-2*nx,-2*nz),false)
  }
  store.dispose()
})

test('Jouluikkuna faces Aleksi and has spectator room on the paving',{skip:!available},()=>{
  const ground=new Ground(JSON.parse(readFileSync(url('city.json'),'utf8')),rc('paths'))
  ground.tiles.set('-1_0',hydrate(rc('tiles/-1_0')))
  const {center:[x,,z],normal:[nx,,nz],right:[ux,,uz],width,height}=jouluikkuna
  assert.ok(Math.abs(x+183.07)<.02&&Math.abs(z-125.07)<.02&&nz<-.99)
  assert.ok(width>4.2&&height>3.4)
  for(const d of [1.2,1.8,2.4])for(let u=-2;u<=2;u++){
    const p=ground.surface(x+d*nx+u*ux,z+d*nz+u*uz)
    assert.ok(!p.blocked&&['setts','granite','pavement'].includes(p.kind))
  }
})

function part(input:unknown){
  assert.ok(input instanceof Mesh)
  const geometry:unknown=input.geometry,material:unknown=input.material
  assert.ok(geometry instanceof BufferGeometry && material instanceof Material)
  return {geometry,material}
}
