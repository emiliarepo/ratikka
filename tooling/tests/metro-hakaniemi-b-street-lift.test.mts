import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3,type Object3D} from 'three'
import {createHakaniemiNorthGeometry} from '../web/metro/east/hakaniemi-north-geometry.js'
import {hakaBLevels,hakaBStreetLift} from '../web/metro/east/hakaniemi-b-street-lift.js'
import {hakaniemiNorthAnchors,hakaniemiNorthLifts} from '../web/metro/east/hakaniemi-north-fit.js'
import {stationStep,type WalkPose} from '../web/metro/access/walk-surface.js'
import type {Point} from '../web/metro/stations/frame.js'

const cx=220.1341,cz=-1278.9383
const path:Point[]=[
  [217.26,5.92,-1274.41],[218.82,5.92,-1275.33],[220.21,5.92,-1276.84],[cx,5.92,cz+.52],[cx,5.92,cz],
]
const out:Point[]=[[cx,.66,cz],[cx,.66,cz-.60],[cx,.66,cz-1.59],[220.108,.66,-1280.68],
  [221.52,.66,-1281.43],[222.406,.66,-1281.744]]
const at=(p:WalkPose):Point=>[p.x,p.y,p.z]
function visible(hit:Object3D):boolean{
  return hit.visible&&(!hit.parent||visible(hit.parent))
}
for(const quality of ['high','light'] as const){
  test('B movement uses one through-car; separate modes retained · '+quality,()=>{
    const g=createHakaniemiNorthGeometry(quality,true),c=g.contact,s=g.liftState!
    assert.equal(hakaBStreetLift,hakaniemiNorthLifts[0].id)
    assert.notEqual(hakaBStreetLift,hakaniemiNorthAnchors.B.id)
    assert.deepEqual(hakaBLevels,[5.92,.660])
    const p:WalkPose={x:path[0][0],y:5.92,z:path[0][2],bearing:.618,pitch:-.224}
    const q=(points:Point[])=>{
      for(let k=1;k<points.length;k++){
        const [a,b]=[points[k-1],points[k]],steps=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.027)
        for(let i=1;i<=steps;i++){
          const x=a[0]+(b[0]-a[0])*i/steps,z=a[2]+(b[2]-a[2])*i/steps
          const next=stationStep(c,p,x,z)
          assert(next,'no continuous floor/body at '+JSON.stringify({k,i,x,z,from:at(p),floor:c.floor(at(p),x,z)}))
          ;[p.x,p.y,p.z]=next
        }
      }
    }
    const doors=(i:0|1,b:0|1)=>{ // b=1 expects a closed physical barrier
      const side=i===0?1:-1
      for(const y of [.32,1.02,1.69])for(const dx of [-.26,0,.26]){
        const a=new Vector3(cx+dx,hakaBLevels[i]+y,cz+side*1.54)
        const ray=new Raycaster(a,new Vector3(0,0,-side),.005,.77)
        const hits=ray.intersectObjects(g.group.children,true).filter(h=>visible(h.object))
        assert.equal(hits.length>0,!!b,JSON.stringify({y,dx,i,b,hit:hits.map(h=>[h.object.name||h.object.parent?.name,h.point.toArray()])}))
      }
    }
    assert(g.liftState)
    g.update()
    doors(0,0);doors(1,1)
    for(const x of [cx-.35,cx,cx+.35])for(const z of [cz-.5,cz,cz+.50]){
      const ray=new Raycaster(new Vector3(x,5.83,z),new Vector3(0,-1,0),.02,5.16)
      assert.deepEqual(ray.intersectObjects(g.group.children,true).filter(h=>visible(h.object)),[],'authored shaft has a solid ceiling or floor in its volume')
    }
    q(path)
    assert(c.ownsFloor?.(at(p)))
    assert(!c.canSave?.(at(p)))
    assert.equal(c.interaction?.(at(p),true)?.handled,true)
    const shape=[p.x,p.z,p.bearing,p.pitch]
    // Advance only the actual cabin's floor. Neither walking nor calling
    // control is allowed to synthesize an exit or change viewing heading.
    let elapsed=0,ticks=0,closed=0
    while(s().phase!=='ready'&&elapsed<12){
      const next=c.advanceSupport!(at(p),1/60)
      assert(next!==undefined)
      p.y=next
      elapsed+=1/60
      ticks++
      assert.deepEqual([p.x,p.z,p.bearing,p.pitch],shape)
      if(s().phase==='travelling'&&ticks%32===0){
        g.update();doors(0,1);doors(1,1);closed++
        assert.deepEqual(s().doors,[0,0])
      }
    }
    assert(closed>5)
    assert.equal(s().level,1)
    assert.equal(p.y,.66)
    g.update()
    doors(0,1);doors(1,0)
    q(out)
    assert.equal(c.interaction?.(at(p)),undefined)
    assert(c.canSave?.(at(p)))
    assert.equal(c.interaction?.([cx,-21,cz-1.4],true),undefined)
    const back=[...out].reverse()
    q(back)
    assert.equal(c.interaction?.(at(p),true)?.handled,true)
    for(let i=0;i<600&&s().phase!=='ready';i++){
      const y=c.advanceSupport!(at(p),1/60)
      assert(y!==undefined);p.y=y
    }
    assert.equal(p.y,5.92)
    g.update()
    q([...path].reverse())
    g.dispose()
  })
}

import {readFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial} from 'three'
import {hydrate} from '../web/core/spatial.js'
import {fitHakaniemiNorthShell,hakaniemiNorthBank,hakaniemiNorthFlightFit} from '../web/metro/east/hakaniemi-north-fit.js'

function renderShell(tile:ReturnType<typeof hydrate>,tri:Float64Array){
  const mesh=new BufferGeometry()
  mesh.setAttribute('position',new Float32BufferAttribute(Float32Array.from(tri,
    (n,i)=>n*.01+(i%3===0?tile.x+96:i%3===2?tile.z+96:0)),3))
  return new Mesh(mesh,new MeshBasicMaterial({side:DoubleSide}))
}

test('both A escalators and the fixed B stairs have full headroom through Lyyra slabs',
  {skip:!process.env.RATIKKA_GEOMETRY_DIR},async()=>{
    for(const [i,owner] of ['b878828','b879253'].entries()){
      const path=join(process.env.RATIKKA_GEOMETRY_DIR!,'tiles',i+'_-7.rc')
      const tile=await fitHakaniemiNorthShell(hydrate(JSON.parse(gunzipSync(readFileSync(path)).toString())),true)
      const shell=renderShell(tile,tile.buildings.find(b=>b.id===owner)!.renderTri!)
      const fit=hakaniemiNorthFlightFit(hakaniemiNorthBank[i])
      try{
        for(const lane of i?[0]:[-.875,.875])for(let s=0;s<fit.run;s+=.1){
          const at=fit.frame(s,lane),ray=new Raycaster(new Vector3(...at),new Vector3(0,1,0),0,2.1)
          assert.equal(ray.intersectObject(shell).length,0,'Slab obstructs '+at)
        }
      }finally{shell.geometry.dispose();shell.material.dispose()}
    }
  })

test('only the exact lower Lyyra slab changes; stairs and terrain remain original',
  {skip:!process.env.HAKANIEMI_PACK},async()=>{
  const root=dirname(process.env.HAKANIEMI_PACK!)
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(join(root,'tiles/1_-7.rc'))).toString()))
  const old=await fitHakaniemiNorthShell(tile),opened=await fitHakaniemiNorthShell(tile,true)
  assert.equal(opened.h,old.h);assert.equal(opened.blocked,old.blocked);assert.equal(opened.walls,old.walls)
  const a=old.buildings.find(b=>b.id==='b879253')!,b=opened.buildings.find(b=>b.id==='b879253')!
  assert.equal(a.tri,b.tri);assert.equal(a.rings,b.rings)
  for(const [i,item] of opened.buildings.entries())if(item.id!==b.id)assert.equal(item,old.buildings[i])
  assert(a.renderTri&&b.renderTri&&a.renderSource&&b.renderSource)
  const faceKey=(v:ArrayLike<number>,id:number,j:number)=>id+'/'+Array.from({length:9},(_,i)=>v[j*9+i]).join(',')
  const newFaces=new Set(Array.from(b.renderSource,(id,j)=>faceKey(b.renderTri!,id,j)))
  let changed=0
  for(const [j,id] of a.renderSource.entries()){
    if(newFaces.has(faceKey(a.renderTri,id,j)))continue
    assert.equal(a.renderTri[j*9+1],550,'only the +5.500 slab loses fragments')
    assert.equal(a.renderTri[j*9+4],550);assert.equal(a.renderTri[j*9+7],550)
    changed++
  }
  assert(changed>=1&&changed<=5)
  const untouched=renderShell(tile,a.renderTri),fitted=renderShell(tile,b.renderTri)
  for(const x of [cx-.64,cx,cx+.64])for(const z of [cz-.83,cz,cz+.83]){
    const ray=new Raycaster(new Vector3(x,5.85,z),new Vector3(0,-1,0),.015,1.0)
    assert(ray.intersectObject(untouched).length>0,'raw central shaft ray must see the archival underside')
    assert.equal(ray.intersectObject(fitted).length,0)
  }
  untouched.geometry.dispose();fitted.geometry.dispose();untouched.material.dispose();fitted.material.dispose()
})

test('an empty B call does not move the waiting visitor or unlock either floor while travelling',()=>{
  const g=createHakaniemiNorthGeometry('light',true),lift=g.liftState!,c=g.contact
  const p:Point=[cx,.66,cz-1.52]
  assert.equal(c.interaction?.(p)?.label,'Call lift')
  assert.equal(c.interaction?.(p,true)?.handled,true)
  for(let i=0;i<125&&lift().phase!=='ready';i++){
    assert.equal(c.advanceSupport?.(p,1/15),undefined)
    if(lift().phase==='travelling'){
      assert.deepEqual(lift().doors,[0,0])
      assert(c.obstructed([cx,.66,cz-1.12],[cx,.66,cz-1]))
      assert(c.obstructed([cx,5.92,cz+1.12],[cx,5.92,cz+1]))
    }
  }
  assert.deepEqual(p,[cx,.66,cz-1.52])
  assert.equal(lift().level,1)
  assert.equal(c.interaction?.(p)?.label,undefined)
  assert.equal(c.interaction?.(p)?.hint,'Lift · enter the cabin')
  g.dispose()
})
