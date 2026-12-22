import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3, BufferAttribute, BufferGeometry, Group, Mesh, MeshLambertMaterial, Triangle} from 'three'
import {createOodi} from '../web/town/landmarks/civic/oodi.js'
import {createMusiikkitalo} from '../web/town/landmarks/civic/musiikkitalo.js'
import {createOpera} from '../web/town/landmarks/civic/opera.js'
import {createKirjasto} from '../web/town/landmarks/civic/kirjasto.js'
import {createPaavali} from '../web/town/landmarks/civic/paavali.js'
import {createIlmala,createVesilinna} from '../web/town/landmarks/civic/vesilinnat.js'
import {southIds} from '../web/town/landmarks/south.js'
import {Ground, hydrate} from '../web/town/ground/spatial.js'

const sites: [make:(quality:number)=>ReturnType<typeof createOodi>,id:string,crest:number,mobile:number][]=[
  [createOodi,'b793735',26.43,3600],
  [createMusiikkitalo,'b739766',24.58,2500],
  [createOpera,'b739675',36.84,2000],
  [createKirjasto,'b746149',39.99,1200],
  [createPaavali,'b741006',72.41,2000],
  [createIlmala,'b740042',75.15,3500],
  [createVesilinna,'b739932',75.95,3400],
]

for(const [make,id,crest,mobile] of sites)test(id+' is registered once, lit and disposable at both levels',()=>{
  assert.equal(southIds.filter(key=>key===id).length,1)
  for(const q of [0,2]){
    const b=make(q),root=new Group(),tri=new Triangle()
    root.add(b.group)
    assert.equal(b.group.children.length,2)
    assert.ok(Math.abs(new Box3().setFromObject(root).max.y-crest)<.02)
    let triangles=0,disposed=0
    for(const mesh of b.group.children){
      assert.ok(mesh instanceof Mesh)
      const g:unknown=mesh.geometry,m:unknown=mesh.material
      assert.ok(g instanceof BufferGeometry && m instanceof MeshLambertMaterial)
      assert.equal(m.map,null)
      const p=g.getAttribute('position')
      assert.ok(g.index && p instanceof BufferAttribute)
      const idx=g.index.array
      triangles+=idx.length/3
      for(let i=0;i<idx.length;i+=3){
        tri.setFromAttributeAndIndices(p,idx[i],idx[i+1],idx[i+2])
        assert.ok(tri.getArea()>1e-6,id+' degenerate triangle '+i)
      }
      g.addEventListener('dispose',()=>disposed++)
      m.addEventListener('dispose',()=>disposed++)
    }
    assert.ok(triangles<=(q?8500:mobile),id+' has '+triangles+' triangles')
    b.update(1)
    const glass=b.group.children[1]
    assert.ok(glass instanceof Mesh && glass.material instanceof MeshLambertMaterial)
    assert.ok(glass.material.emissive.r>.3)
    b.update(0)
    assert.equal(glass.material.emissive.r,0)
    b.dispose()
    assert.equal(root.children.length,0)
    assert.equal(disposed,4)
  }
})

const dir=new URL('../web/city/',import.meta.url),meta=new URL('city.json',dir)
test('Oodi canopy and Paavali courtyard remain open, both Kallio wings block',{skip:!existsSync(meta)},t=>{
  const city=JSON.parse(readFileSync(meta,'utf8'))
  const g=new Ground(city,{bridges:[],platforms:[]})
  for(const key of ['-3_-3','-3_-2','2_-9','2_-8','3_-17','3_-16','4_-17','4_-16']){
    const file=new URL('tiles/'+key+'.rc',dir)
    if(!existsSync(file))return t.skip('Needs full inner-city bake')
    g.tiles.set(key,hydrate(JSON.parse(gunzipSync(readFileSync(file)).toString())))
  }
  const check=(b:{group:Group},x:number,z:number,blocked:boolean)=>{
    const p=b.group.localToWorld(b.group.position.clone().set(x,0,z))
    const h=g.surface(p.x,p.z)
    assert.equal(h.blocked,blocked,b.group.name+' '+x+','+z+' at '+p.x+','+p.z)
    return h
  }
  const o=createOodi(0),k=createKirjasto(0),c=createPaavali(0)
  for(const x of [-9,9])check(k,x,-4,true)
  check(c,6,-13,true)
  for(let z=20;z>=-2;z-=.25)check(c,0,z,false)
  for(let x=-28;x<=44;x+=.25){
    check(o,x,8,true)
    check(o,x,17,false)
  }
  for(const b of [o,k,c])b.dispose()
})
