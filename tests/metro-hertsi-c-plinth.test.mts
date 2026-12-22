import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {Mesh,PerspectiveCamera,Raycaster,Vector2} from 'three'
import {hydrate,Ground} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import {createHerttoniemiStudy} from '../web/stations/metro/hertsi/model.js'
import {HERTSI_HALLS,HERTSI_BANKS,hertsiWorld,hertsiLocal} from '../web/stations/metro/hertsi/survey.js'
import {hertsiHallTerrainHidden} from '../web/stations/metro/hertsi/hall-ground-render.js'
import {hertsiRoute} from '../web/stations/metro/hertsi/access.js'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'
import {hertsiRawFoot} from '../web/stations/metro/admission/hertsi-ground.js'
import {EastWalk} from './fixtures/east-walk.mjs'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {calm} from './calm-sky.mjs'

const city=process.env.HERTSI_HALL_CITY
const y=11.78
const at=(u:number,v:number,height=y)=>hertsiWorld([u,height,v])
const half=.31
const oldEye=[4638.953139415112,13.439619919066566,-2712.2688276689114] as const
const oldAngle=[.022343954992551558,-.4034448858762423,-.00898111544680571,-.9146870018213487] as const
// C1-03-original-ticket-hall.png, 675814819f6b0284ad01b35a40e2a2bf03786de06a6ba8d4fdeadcadb9d3bc9c.
const photoSize=[1320,820] as const
const fromPortal=(r:ReturnType<typeof hertsiRoute>,s:number,d:number):Point=>[
  r.street[0]+s*Math.sin(r.outward)+d*Math.cos(r.outward),r.street[1],
  r.street[2]-s*Math.cos(r.outward)+d*Math.sin(r.outward),
]
function canvas(){
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy({},{get:(_o,k)=>k==='createImageData'?
      (w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):()=>{}}),
  })}})
  return ()=>{if(old)Object.defineProperty(globalThis,'document',old);else Reflect.deleteProperty(globalThis,'document')}
}
const expected='fe618f568839479b8b34b690fa8551ed8136bf0d4e2a6b0f6ac407ffc477bd4f'
test('C glazing laps the archived wall rim without changing either doorway or filling the real stairwell',{skip:!city},t=>{
  assert(city)
  const bytes=(n:string)=>readFileSync(join(city,n))
  const packed=bytes('tiles/24_-15.rc')
  assert.equal(createHash('sha256').update(packed).digest('hex'),expected)
  const read=(n:string)=>{const b=bytes(n);return JSON.parse(String(b[0]===31?gunzipSync(b):b))}
  const meta=read('city.json'),ground=new Ground(meta,read('paths.rc'),section),tile=hydrate(read('tiles/24_-15.rc'))
  ground.tiles.set(tile.key,tile)
  const layer=terrainKit(meta,read('horizon.rc'),calm()),terrain=layer.create(tile,0)
  const restore=canvas()
  const art=createHerttoniemiStudy('high','all',undefined,true),C=HERTSI_HALLS.C
  const plinth=art.group.getObjectByName('Herttoniemi C interior glazing plinth')
  assert(plinth instanceof Mesh)
  try{
    plinth.removeFromParent()
    const before=eastMeshProbe(art.group),old=art.group.children.filter(o=>!(o instanceof Mesh)||Array.isArray(o.material)||!o.material.transparent)
    art.group.add(plinth)
    const after=eastMeshProbe(art.group)
    // The two published stair lanes retain the original tread heights,
    // and the central stairwell is not a new walkable floor or a drop.
    const stair=HERTSI_BANKS.find(b=>b.id==='C')!
    for(const lane of stair.lanes)for(let u=stair.upper-.25;u>stair.lower;u-=.37){
      const level=(u-stair.lower)/(stair.upper-stair.lower)*4.875+6.905
      const p=at(u,lane.z,level)
      assert.equal(after.renderedFloor(p,p[0],p[2]),before.renderedFloor(p,p[0],p[2]))
    }
    const lip=at(-110.98,.50),overVoid=at(-110.66,.50)
    assert.equal(before.renderedFloor(overVoid,overVoid[0],overVoid[2]),undefined)
    assert.equal(after.renderedFloor(overVoid,overVoid[0],overVoid[2]),undefined)
    assert.equal(after.contact(lip,overVoid[0],overVoid[2]),undefined)
    const C1=hertsiRoute('C1',0),voidWalker={x:lip[0],y:lip[1],z:lip[2],bearing:.83,pitch:-.04}
    const walk=new EastWalk(C1,true,{floor:after.contact,obstructed:after.body})
    assert.equal(walk.move(voidWalker,overVoid[0]-lip[0],overVoid[2]-lip[2]),false)
    assert.deepEqual([voidWalker.x,voidWalker.y,voidWalker.z],lip)
    let mouth=0
    for(const name of ['C1','C2'] as const){
      const r=hertsiRoute(name,0),backing=hertsiRawFoot(r,ground)
      for(const lateral of [-half,0,half])for(const s of [-.59,-.27,-.04,.02,.38,.67,.80]){
        const a=fromPortal(r,s-.026,lateral),b=fromPortal(r,s,lateral)
        const ay=ground.surface(a[0],a[2],a[1]).y
        a[1]=before.contact(a,a[0],a[2],backing)??ay
        assert.equal(after.contact(a,b[0],b[2],backing),before.contact(a,b[0],b[2],backing))
        assert.equal(after.body(a,b),before.body(a,b))
        mouth++
      }
    }
    const camera=new PerspectiveCamera(66,photoSize[0]/photoSize[1],.14,100)
    camera.position.set(...oldEye);camera.quaternion.set(...oldAngle);camera.updateMatrixWorld(true)
    const ray=new Raycaster(),plane=C.z1
    ray.far=18
    let cleared=0,outside=0,keptSteps=0
    const near=(d:number)=>Math.abs(d)<1e-6
    for(const [start,end,top,bottom] of [[226,615,568,587],[1033,1114,581,596],[918,999,700,739]]){
      for(let v=top;v<=bottom;v+=top>=700?2:1)for(let u=start;u<=end;u+=3){
        ray.setFromCamera(new Vector2((u+.5)/660-1,1-(v+.5)/410),camera)
        const raw=ray.intersectObject(terrain).find(hit=>!hertsiHallTerrainHidden(hit.point.toArray(),camera.position))
        const earlier=ray.intersectObjects(old,true)[0],overlap=ray.intersectObject(plinth)[0]
        const [x,h,z]=raw?hertsiLocal(raw.point.toArray()):[Infinity,Infinity,Infinity]
        if(raw&&x>C.x1&&x<C.x2&&z>plane&&z<plane+.023&&h>y+.01&&h<y+.115&&(!earlier||earlier.distance>raw.distance)){
          assert(overlap&&overlap.distance<raw.distance&&!near(overlap.distance-raw.distance),JSON.stringify([u,v,x,h,z]))
          cleared++
        }
        if(raw&&z<plane-.045&&(!earlier||earlier.distance>raw.distance)){
          assert(!overlap||overlap.distance>raw.distance)
          outside++
        }
        if(top>=700&&earlier&&(!raw||earlier.distance<raw.distance)){
          const height=earlier.point.y
          if(height<y-.12){
            assert(!overlap||earlier.distance<overlap.distance)
            keptSteps++
          }
        }
      }
    }
    // The wall bands above are opaque by design. Use the actual opening
    // between them for exterior controls, not imagined rays behind glass.
    for(let v=420;v<=570;v+=4)for(let u=650;u<=880;u+=7){
      ray.setFromCamera(new Vector2((u+.5)/660-1,1-(v+.5)/410),camera)
      const raw=ray.intersectObject(terrain).find(hit=>!hertsiHallTerrainHidden(hit.point.toArray(),camera.position))
      if(!raw||hertsiLocal(raw.point.toArray())[2]>=plane-.045)continue
      const earlier=ray.intersectObjects(old,true)[0]
      if(earlier&&earlier.distance<=raw.distance)continue
      const overlap=ray.intersectObject(plinth)[0]
      assert(!overlap||overlap.distance>raw.distance)
      outside++
    }
    assert(cleared>95&&outside>25&&keptSteps>110,JSON.stringify({cleared,outside,keptSteps}))
    t.diagnostic(JSON.stringify({cleared,outside,keptSteps,mouth,stairDropBlocked:true}))
  }finally{art.dispose();terrain.userData.dispose();restore()}
})
