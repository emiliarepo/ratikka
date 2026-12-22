import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferAttribute,BufferGeometry,Material,Mesh,MeshLambertMaterial,Raycaster,Vector3} from 'three'
import {createTripla,replacedIds} from '../web/town/landmarks/tripla/index.js'

test('Pasila has five finite batches and no daytime state left over after dusk',()=>{
  const {group,update,dispose}=createTripla()
  assert.equal(group.children.length,5)
  let released=0,triangles=0
  for(const mesh of group.children){
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof Material)
    assert.ok(geometry.index)
    triangles+=geometry.index.count/3
    for(const a of Object.values(geometry.attributes))assert.ok(a instanceof BufferAttribute && a.array.every(Number.isFinite))
    assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count))
    for(const resource of [geometry,material])resource.addEventListener('dispose',()=>released++)
  }
  // The mall, western shopfront, building site and cranes share these
  // five draws. The tower alone has its own budget in torni.test.mjs.
  assert.ok(triangles<60000)
  const light=group.getObjectByName('Tripla · lamp')
  assert.ok(light instanceof Mesh && light.material instanceof MeshLambertMaterial)
  const lamp=light.material
  const day=lamp.emissive.clone()
  update({night:1})
  assert.ok(lamp.emissive.r>day.r)
  update({night:0})
  assert.ok(lamp.emissive.equals(day))
  dispose()
  assert.equal(released,10)
})

test('Station occupies its deck with a clear railway below and forecourt in front',()=>{
  const {blocks,dispose}=createTripla()
  assert.ok(blocks(-690,-3201,32))
  assert.ok(!blocks(-690,-3201,23))
  assert.ok(!blocks(-690,-3195,32))
  assert.ok(blocks(-728.514,-3162.205,32))
  assert.ok(!blocks(-728.514,-3162.205,23))
  assert.ok(blocks(-810,-3160,32))
  assert.ok(!blocks(-770,-3174,16))
  for(const [x,z] of [[-680.636,-3139.754],[-666.256,-3135.458]])assert.ok(!blocks(x,z,31.4))
  assert.equal(new Set(replacedIds).size,11)
  assert.ok(replacedIds.includes('b881427'))
  dispose()
})

test('Pasilansilta shared alignment clears the station in both directions',()=>{
  const {blocks,dispose}=createTripla()
  const override:unknown=JSON.parse(readFileSync(new URL('../compiler/overrides/13.json',import.meta.url),'utf8'))
  assert.ok(object(override) && object(override.projected))
  const projected=override.projected
  for(const route of ['13-0','13-1','11-0','11-1']){
    let checked=0
    const points=projected[route]
    assert.ok(Array.isArray(points) && points.every(projectedPoint),route)
    for(let i=1;i<points.length;i++){
      const [,x,z,h]=points[i-1],[,X,Z,H]=points[i]
      if(x< -980||x> -580||z< -3180||z> -3050)continue
      const length=Math.hypot(X-x,Z-z)
      for(let j=0;j<length;j++){
        const f=j/length
        for(const offset of [-2,0,2]){
          assert.ok(!blocks(x+f*(X-x)+offset*(Z-z)/length,z+f*(Z-z)-offset*(X-x)/length,h+f*(H-h)),route)
        }
        checked++
      }
    }
    assert.ok(checked>280,route)
  }
  dispose()
})


function object(input:unknown):input is Record<string,unknown>{
  return !!input && typeof input==='object' && !Array.isArray(input)
}
function projectedPoint(input:unknown):input is [distance:number,x:number,z:number,y:number,...unknown[]]{
  return Array.isArray(input) && input.length>=4 && input.slice(0,4).every((n:unknown)=>typeof n==='number' && Number.isFinite(n))
}

test('Tripla podium piers and adjacent fascia have one exposed top each',()=>{
  const {group,dispose}=createTripla()
  const stone=group.getObjectByName('Tripla · stone')
  assert.ok(stone instanceof Mesh)
  // Raycast the packed mesh in its local frame, before the station transform.
  for(const [centre,width,z,h] of [[-20.3,17.6,-41,37],[68.6,17.4,-41,37],
    [-198.4,19.2,-47,37.9]]){
    const bays=Math.ceil(width/8)
    for(let i=0;i<=bays;i++){
      const x=centre+(i/bays-.5)*(width-.55)
      for(const offset of [-.25,-.21,.037,.21,.25])for(const depth of [.179,.427]){
        const ray=new Raycaster(new Vector3(x+offset,h+.05,z+depth),new Vector3(0,-1,0),0,.1)
        const hits: import('three').Intersection[]=ray.intersectObject(stone)
        assert.equal(hits.length,depth>.4&&Math.abs(offset)>.23?0:1,`pier at ${x}, ${z}, offset ${offset}`)
        if(hits.length)assert.ok(Math.abs(hits[0].point.y-h)<.00001)
      }
    }
  }
  dispose()
})
