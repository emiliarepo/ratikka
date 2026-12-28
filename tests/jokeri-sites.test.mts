import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Mesh,MeshLambertMaterial,Raycaster,Vector3} from 'three'
import {addPassageLights} from '../web/town/places/jokeri/passages.js'
import {closedShops} from '../web/render/weather.js'
import {WINDOW} from '../web/render/gpu/lamplight.js'
import {LitMaterial} from '../web/render/gpu/lit.js'
import {createJokeriSites,replacedIds,mallLights} from '../web/town/landmarks/jokeri/index.js'
import {sites} from '../web/town/landmarks/jokeri/sites.js'

test('the smaller network gets no Jokeri geometry',()=>{
  const kit=createJokeriSites(false)
  assert.equal(kit.group.children.length,0)
  kit.update({night:1})
  kit.dispose()
})

test('each replaced site has a finite shell and independently lit glazing',()=>{
  const kit=createJokeriSites(true)
  assert.equal(new Set(replacedIds).size,4)
  assert.equal(kit.group.children.length,2*replacedIds.length)
  kit.update({night:1})
  for(const site of Object.values(sites)){
    assert.ok(replacedIds.includes(site.id))
    for(const suffix of ['',' windows']){
      const mesh=kit.group.getObjectByName(site.id+suffix)
      assert.ok(mesh instanceof Mesh)
      assert.ok(mesh.material instanceof MeshLambertMaterial||mesh.material instanceof LitMaterial)
      if(mesh.material instanceof LitMaterial)assert.ok(suffix&&mesh.material.emissiveNode)
      else assert.equal(mesh.material.emissive.getHex()!==0,!!suffix)
      const position=mesh.geometry.getAttribute('position')
      assert.ok(position.count>0)
      for(const value of position.array)assert.ok(Number.isFinite(value))
      if(!suffix){
        mesh.geometry.computeBoundingBox()
        const bounds=mesh.geometry.boundingBox
        assert.ok(Math.abs(bounds.min.y-(site.base-1.6))<.001)
        assert.ok(bounds.max.y>=site.top-.001)
      }
    }
  }
  kit.update({night:0})
  kit.dispose()
  assert.equal(kit.group.children.length,0)
})

test('the curved Viikki wall has dark and occupied rooms on the same elevation',()=>{
  const kit=createJokeriSites(true,'korona')
  const {ring,top,base,id}=sites.korona
  try{
    kit.update({night:1})
    kit.group.updateMatrixWorld()
    const [[x,z],[a,b]]=ring
    const normal=new Vector3(x-a,0,z-b).normalize().cross(new Vector3(0,1,0))
    const lit=new Set<boolean>()
    for(const t of [1/6,.5,5/6])for(let row=0;row<3;row++){
      const origin=new Vector3(x+(a-x)*t,base+.12+(row+.5)*(top-base-.2)/3,z+(b-z)*t)
      const ray=new Raycaster(origin.addScaledVector(normal,2),normal.clone().negate(),0,3)
      const hit=ray.intersectObject(kit.group)[0]
      assert.ok(hit)
      assert.equal(hit.object.name,id+' windows')
      assert.ok(hit.object instanceof Mesh&&hit.object.material instanceof LitMaterial&&hit.face)
      lit.add(hit.object.geometry.getAttribute('color').getX(hit.face.a)>.19)
    }
    assert.equal(lit.size,2)
  }finally{kit.dispose()}
})

test('mall lamps face the pavement and stay on through the evening',()=>{
  const lights=mallLights()
  assert.ok(lights.length>20)
  for(const [[x,y,z,reach,power,,,,direction],shuts] of lights){
    assert.ok(x<0&&z<0&&y>sites.sello.base&&reach>0&&power>0)
    assert.ok(shuts>closedShops(19)&&shuts<closedShops(22))
    assert.ok(direction!==undefined)
    const {ring}=sites.sello
    assert.ok(ring.some(([a,b],i)=>{
      const [u,v]=ring[(i+1)%ring.length],length=Math.hypot(u-a,v-b)
      const dx=(u-a)/length,dz=(v-b)/length
      const offset=(x-a)*dz-(z-b)*dx,along=(x-a)*dx+(z-b)*dz
      return along>0&&along<length&&Math.abs(offset-.28)<.001&&Math.cos(direction-WINDOW-Math.atan2(dz,-dx))>.999
    }))
  }
})

test('the stripe at Huopalahti stays level under the lower station ceiling',()=>{
  const root=new Group()
  const lining=[0,12].map(x=>[[x,24,0],[x,21.6,3],[x,21.6,6]])
  addPassageLights(root,{crossings:[{way:'w1302561872',lining}]})
  const wall=root.getObjectByName('Tunnel lining')
  assert.ok(wall instanceof Mesh)
  const p=wall.geometry.getAttribute('position')
  const band=Array.from({length:p.count},(_,i)=>p.getY(i)).filter(y=>y<20)
  assert.ok(band.length>0)
  assert.ok(band.every(y=>Math.abs(y-18.17)<.1))
})
