import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,InstancedMesh,Mesh,Raycaster,Vector3} from 'three'
import {createItavayla} from '../web/town/places/itavayla/index.js'
import {course,position} from '../web/town/places/itavayla/course.js'
import {frame,readJunatie,section,narrow} from '../web/town/places/junatie/surface.js'
import {createRedi} from '../web/town/landmarks/redi/index.js'

const file=new URL('../web/city/paths.rc',import.meta.url)
const model=existsSync(file)?readJunatie(JSON.parse(gunzipSync(readFileSync(file)).toString())):undefined
const local={skip:model?false:'Requires a northern bake with Junatie'}
test('the upper road is optional',()=>assert.equal(createItavayla(undefined),undefined))

test('six lanes stay clear of barriers and meet both spans',local,()=>{
  assert(model)
  let margin=Infinity
  for(let u=-96;u<=573;u+=.25){
    const [,y,,l,m,r]=section(model.road,u)
    for(const east of [true,false])for(const lane of [0,1,2] as const){
      const p=position(model,u,east,lane)
      assert.equal(y,p.y)
      margin=Math.min(margin,(east?p.v-m:m-p.v)-.275-1.09,(east?r-p.v:p.v-l)-.18-1.09)
    }
  }
  for(let u=-433;u<=-269;u+=.25){
    const [,y,n,s]=narrow(model.spur,u)
    for(const east of [true,false]){
      const p=position(model,u,east,0)
      assert.equal(y,p.y)
      margin=Math.min(margin,p.v-n-.48-1.09,s-p.v-.48-1.09)
    }
  }
  console.log('Minimum lateral reserve beyond 1.09 m half-width',margin)
  assert.ok(margin>.29)
})

test('portal ray clearance above the highest wagon roof',local,()=>{
  assert(model)
  const redi=createRedi()
  redi.group.updateMatrixWorld()
  const slabs=redi.group.children.filter(m=>m.name.includes('Bryga'))
  assert.ok(slabs.length)
  for(const mesh of slabs){
    assert(mesh instanceof Mesh&&!Array.isArray(mesh.material))
    mesh.material.side=DoubleSide
  }
  let clearance=Infinity
  for(let u=21;u<207;u+=3)for(const east of [true,false])for(const lane of [0,1,2] as const){
    const {v,y}=position(model,u,east,lane)
    const start=redi.group.localToWorld(new Vector3(u,y+1.58,v))
    const [hit]=new Raycaster(start,new Vector3(0,1,0)).intersectObjects(slabs)
    if(hit)clearance=Math.min(clearance,hit.distance)
  }
  console.log('Minimum overhead reserve',clearance)
  assert.ok(Number.isFinite(clearance)&&clearance>2)
  redi.dispose()
})

test('persistent cars, repeatable seeks, no close passes or discontinuities at 15 Hz',local,()=>{
  assert(model)
  const f=createItavayla(model),{duration}=course(model)
  assert(f)
  const bodies=f.group.children.filter((_,i)=>i%3===0).map(body=>{assert(body instanceof InstancedMesh);return body})
  let previous: Vector3[]|undefined,first: Vector3[]|undefined,minimum=Infinity,step=0
  for(let i=0;i<duration*15;i++){
    f.update(i/15,0,frame)
    const cars=bodies.flatMap(m=>Array.from({length:m.count},(_,k)=>new Vector3().fromArray(m.instanceMatrix.array,k*16+12)))
    assert.equal(cars.length,81)
    first??=cars
    for(let j=0;j<cars.length;j++){
      if(previous)step=Math.max(step,cars[j].distanceTo(previous[j]))
      for(let k=0;k<j;k++)minimum=Math.min(minimum,cars[j].distanceTo(cars[k]))
    }
    previous=cars
  }
  console.log({duration,minimum,step})
  assert.ok(minimum>3.2&&step<1.2)
  f.update(0,1,frame)
  const again=bodies.flatMap(m=>Array.from({length:m.count},(_,k)=>new Vector3().fromArray(m.instanceMatrix.array,k*16+12)))
  assert.deepEqual(first,again)
  f.group.userData.dispose()
})

test('approach grades follow paved tiles and avoid upper lamp posts',local,async()=>{
  assert(model)
  const {Ground,cellKey,hydrate}=await import('../web/town/ground/spatial.js')
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',file),'utf8')),JSON.parse(gunzipSync(readFileSync(file)).toString()))
  const c=Math.cos(frame.angle),s=Math.sin(frame.angle)
  let error=0,post=Infinity
  for(const [a,b] of [[-475,-434],[-268,-97],[574,680]]){
    for(let u=a;u<=b;u++)for(const east of [true,false])for(const lane of [0,1,2] as const){
      const {v,y}=position(model,u,east,lane)
      const x=frame.x+c*u-s*v,z=frame.z+s*u+c*v,key=cellKey(x,z)
      if(!ground.tiles.has(key)){
        const tile=new URL('tiles/'+key+'.rc',file)
        ground.tiles.set(key,hydrate(JSON.parse(gunzipSync(readFileSync(tile)).toString())))
      }
      const p=ground.surface(x,z)
      assert.ok(p.id===7||p.id===11)
      error=Math.max(error,Math.abs(y-p.y))
      for(const [kind,px,py,pz] of ground.tiles.get(key)!.props){
        if(kind==='light'&&Math.abs(py-y)<1)post=Math.min(post,Math.hypot(x-px,z-pz))
      }
    }
  }
  console.log({error,post})
  assert.ok(error<.05&&post>1.5)
})
