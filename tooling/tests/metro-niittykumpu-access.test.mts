import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,Raycaster,Vector3} from 'three'
import {Ground,hydrate} from '../web/core/spatial.js'
import {PassageWalk} from '../web/metro/passage/walk.js'
import {niittykumpuDoors,niittykumpuPassage,niittykumpuRoute,world} from '../web/metro/niittykumpu/access.js'
import {buildingKit} from '../web/view/buildings.js'
import {occupied} from '../web/core/walls.js'
import {fitNiittykumpuTile,niittykumpuTerrainCut,niittykumpuTerrainRects} from '../web/metro/niittykumpu/openings.js'
import {westHall} from '../web/metro/niittykumpu/room.js'
import {createNiittykumpuAccess} from '../web/metro/niittykumpu/access-view.js'

const city=process.env.MATINKYLA_CITY
const station={id:'2000105',fi:'Niittykumpu',sv:'Ängskulla',platform:[],entrances:niittykumpuDoors.map(d=>d.entrance)}
for(const {point,entrance} of niittykumpuDoors){
  const {label}=point
  test(label+' through all three banks in both directions',()=>{
    const route=niittykumpuPassage(station,label)
    assert.equal(route.flights.length,3)
    for(const hz of [15,60])for(const inbound of [true,false]){
      const p={...route.sample(inbound?0:route.length),pitch:0}
      const walker=new PassageWalk(route,entrance.id,inbound,p)
      for(let i=0;i<200*hz&&!walker.reached;i++){
        const {x,y,z}=p
        walker.step(p,{forward:1},1/hz)
        assert.ok(Math.hypot(p.x-x,p.y-y,p.z-z)<.4)
      }
      assert.equal(walker.reached,inbound?'platform':'street')
      const target=inbound?entrance.landing:[point.x,point.y,point.z]
      assert.ok(Math.hypot(p.x-target[0],p.y-target[1],p.z-target[2])<.09)
    }
  })
  test(label+' vertical travel holds both car centres at 15 and 60 Hz',()=>{
    for(const pair of [[0,0],[1,0],[0,1],[1,1]] as const){
      const path=niittykumpuRoute(label,pair)
      assert.equal(path.flights.length,0)
      for(const leg of path.legs.filter(l=>l.mode==='lift')){
        for(const hz of [15,60])for(const direction of [-1,1]){
          for(let t=0;t<leg.run;t+=1/hz){
            const d=direction>0?t:leg.run-t
            const p=path.sample(leg.s+d)
            assert.ok(Math.hypot(p.x-leg.a[0],p.z-leg.a[2],p.y-leg.a[1]+d)<1e-8)
          }
        }
      }
    }
  })
  test(label+' lift and escalator headroom and wall clearance',()=>{
    const view=createNiittykumpuAccess('light')
    view.update(0)
    const ray=new Raycaster()
    for(const pair of [undefined,[0,0],[1,0],[0,1],[1,1]] as const){
      const path=niittykumpuRoute(label,pair)
      assert.equal(path.legs.filter(l=>l.mode==='lift').length,pair?2:0)
      for(const sign of [-1,1]){
        for(let i=0;i<path.length;i+=.3){
          const d=sign>0?i:path.length-i
          const p=path.sample(d,pair?0:sign*.9)
          if(pair){
            view.moveLift(0,pair[0],p.y)
            view.moveLift(1,pair[1],p.y)
          }
          view.group.updateMatrixWorld()
          const leg=path.legs.find(l=>d<l.s+l.run)
          if(leg?.mode==='walk'&&leg.s>0&&p.y>-25&&d-leg.s>.03&&leg.s+leg.run-d>.03){
            ray.set(new Vector3(p.x,p.y+.14,p.z),new Vector3(0,-1,0))
            ray.far=.24
            assert.ok(ray.intersectObject(view.group,true).length,JSON.stringify({pair,d,p,leg}))
          }
          for(const [x,y,z] of [[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
            ray.set(new Vector3(p.x,p.y+(y ? .16 : 1.32),p.z),new Vector3(x,y,z))
            ray.far=y?1.95:.32
            assert.equal(ray.intersectObject(view.group,true).length,0,JSON.stringify({pair,d,p,x,y,z}))
          }
        }
      }
    }
    view.dispose()
  })
  test(label+' packed outdoor walking threshold',{skip:!city},()=>{
    const read=(file:string)=>JSON.parse(gunzipSync(readFileSync(city+'/'+file)).toString())
    const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),read('paths.rc'))
    const tile=hydrate(read('tiles/-53_-1.rc'))
    ground.tiles.set(tile.key,tile)
    const p=ground.surface(point.x,point.z)
    assert.equal(p.blocked,false)
    assert.ok(Math.abs(p.y-point.y)<.001)
    const door=ground.surface(entrance.x,entrance.z)
    assert.ok(Math.abs(door.y-entrance.y)<.001)
    const dx=Math.sin(point.bearing),dz=-Math.cos(point.bearing)
    assert.ok(ground.move(p,dx,dz))
    assert.ok(ground.move(p,-dx,-dz))
  })
}

test('Niitty mall openings preserve the lintels, neighbouring walls and packed grades',{skip:!city},async()=>{
  const read=(file:string)=>JSON.parse(gunzipSync(readFileSync(city+'/'+file)).toString())
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),read('paths.rc'))
  const kit=buildingKit({})
  const tiles=['-53_-1','-54_-1','-53_0','-54_0'].map(key=>hydrate(read('tiles/'+key+'.rc')))
  const fitted=await Promise.all(tiles.map(fitNiittykumpuTile))
  for(const [i,tile] of fitted.entries()){
    ground.tiles.set(tile.key,tile)
    assert.equal(tile.h,tiles[i].h)
    assert.equal(Boolean(niittykumpuTerrainCut(tile.x,tile.z,192)),i===0)
    for(const {entrance:{x,z}} of niittykumpuDoors){
      assert.ok(occupied(tiles[i],x,z))
      assert.equal(occupied(tile,x,z),false)
    }
  }
  const [before,after]=[tiles[0],fitted[0]].map(tile=>{
    const mesh=kit.build(tile,new Set())
    assert.ok(mesh)
    mesh.material.side=DoubleSide
    return mesh
  })
  for(const {point:{label},entrance} of niittykumpuDoors){
    const path=niittykumpuRoute(label)
    const limit=path.flights[0].s-.5
    for(const offset of [-1.25,0,1.25]){
      const p=path.sample(0,offset)
      for(const inbound of [true,false])for(let i=1;i<=400;i++){
        const d=limit*(inbound?i:400-i)/400,next=path.sample(d,offset)
        assert.ok(ground.move(p,next.x-p.x,next.z-p.z),JSON.stringify({label,offset,d}))
        assert.ok(Math.abs(next.y-p.y)<.13)
      }
    }
    const v=label==='A'?-11.56:43.38
    for(const u of [18.5,19,19.2,21,22.8,23,23.5]){
      const start=world([u,v-1],entrance.y),end=world([u,v+1],entrance.y)
      const outside=label==='A'?start:end,inside=label==='A'?end:start
      const p=ground.surface(outside[0],outside[2])
      assert.equal(ground.move(p,inside[0]-p.x,inside[2]-p.z),u>=19.2&&u<=22.8)
      for(const h of [.12,1.6,2.4,2.8])for(const sign of [-1,1]){
        const a=new Vector3(...world([u,v-sign],entrance.y+h))
        const b=new Vector3(...world([u,v+sign],entrance.y+h))
        const ray=new Raycaster(a,b.sub(a).normalize(),0,2)
        const old=ray.intersectObject(before),hits=ray.intersectObject(after)
        assert.ok(old.length)
        if(u>=19&&u<=23&&h<2.55)assert.equal(hits.length,0)
        else assert.ok(hits.length&&Math.abs(hits[0].distance-old[0].distance)<.002)
      }
    }
    for(const pair of [undefined,[0,0],[1,1]] as const){
      const route=niittykumpuRoute(label,pair)
      const [x0,,z0]=world([0,0],0),[x1,,z1]=world([1,0],0)
      for(let d=route.breaks[1];d<route.length;d+=.1){
        const {x,y,z}=route.sample(d)
        if(y<0)break
        const u=(x-x0)*(x1-x0)+(z-z0)*(z1-z0),v=(z-z0)*(x1-x0)-(x-x0)*(z1-z0)
        const grade=ground.surface(x,z).y
        assert.ok(grade>3.5&&grade<5)
        assert.ok(niittykumpuTerrainRects.some(([a,b,c,e])=>u>=a&&u<=b&&v>=c&&v<=e))
      }
    }
  }
})

test('Niittykumpu connects only A and C and interlocks the mall lifts',{skip:!city},async()=>{
  const read=(file:string)=>JSON.parse(gunzipSync(readFileSync(city+'/'+file)).toString())
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),read('paths.rc'))
  const tile=await fitNiittykumpuTile(hydrate(read('tiles/-53_-1.rc')))
  ground.tiles.set(tile.key,tile)
  const trim=tile.buildings.find(b=>b.id==='bw408574589')?.decorationCut
  assert.ok(trim)
  for(const v of [-11.56,43.38]){
    const piece=(u:number,y:number)=>[-.12,.12].flatMap(dx=>[-.05,.05].flatMap(dz=>
      [-.1,.1].map(dy=>world([u+dx,v+dz],y+dy))))
    assert.ok(trim(piece(21,5)))
    assert.ok(!trim(piece(18,5)))
    assert.ok(!trim(piece(21,7)))
  }
  const shell={...station,entrances:[]}
  const room=westHall([shell],'light',ground)
  const {contact}=room.walk
  try{
    assert.deepEqual(shell.entrances,niittykumpuDoors.map(d=>d.entrance))
    for(const {point:p,entrance} of niittykumpuDoors){
      const dx=Math.sin(p.bearing)*.1,dz=-Math.cos(p.bearing)*.1
      const outside={x:p.x+dx,y:p.y,z:p.z+dz}
      const inside={x:p.x-dx,y:p.y,z:p.z-dz}
      assert.equal(room.crossing([inside.x,p.y,inside.z],outside,false),entrance)
      assert.equal(room.crossing([outside.x,p.y,outside.z],inside,true),entrance)
      assert.equal(room.crossing([inside.x,p.y,inside.z],outside,true),undefined)
      const route=niittykumpuRoute(p.label)
      for(let d=.1;d<route.legs[0].run;d+=.1){
        const a=route.sample(d-.1),b=route.sample(d)
        assert.ok(contact.floor([a.x,a.y,a.z],b.x,b.z)!>3.5)
      }
    }
    const landing=world([10.5,5],4.25),cab=world([8.44,5],4.25)
    assert.equal(contact.floor(landing,cab[0],cab[2]),undefined)
    assert.equal(contact.interaction!(landing,true)?.handled,true)
    contact.advanceSupport!(landing,10)
    assert.equal(contact.floor(landing,cab[0],cab[2]),4.25)
    assert.equal(contact.interaction!(cab,true)?.handled,true)
    contact.advanceSupport!(cab,.6)
    assert.ok(contact.obstructed(world([9.5,5],4.25),world([9.65,5],4.25)))
    const clipped=(p:Vector3)=>room.openings.some(section=>section.every(plane=>plane.distanceToPoint(p)<0))
    assert.ok(clipped(new Vector3(...world([19.09,7.64],-18.05))))
    assert.ok(!clipped(new Vector3(...world([19.09,7.64],-25))))
    assert.ok(!clipped(new Vector3(...world([14,11.8],-18.05))))
  }finally{room.dispose()}
})
