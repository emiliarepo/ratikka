import './fixtures/quick-rays.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,Raycaster,Vector3} from 'three'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {buildingKit} from '../web/town/buildings/index.js'
import {fitMatinkylaWestTile,matinkylaWestTerrainCut,westTerrainRects} from '../web/stations/metro/matinkyla/west-openings.js'
import {PassageWalk} from './fixtures/passage-walk.mjs'
import {westDoors,westWorld,westPlan} from '../web/stations/metro/matinkyla/west.js'
import {westPassage,westRoute} from './fixtures/matinkyla-west-route.mjs'
import {westHall} from '../web/stations/metro/matinkyla/room.js'
import {createMatinkylaWest} from '../web/stations/metro/matinkyla/west-view.js'

const city=process.env.MATINKYLA_CITY
const station={id:'2000106',fi:'Matinkylä',sv:'Mattby',platform:[],entrances:westDoors.map(d=>d.entrance)}
for(const {point,entrance} of westDoors){
  const {label}=point
  test(label+' through all three banks in both directions',()=>{
    const route=westPassage(station,label)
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
  test(label+' lift and escalator headroom and wall clearance',()=>{
    const view=createMatinkylaWest('light')
    view.update(0)
    const ray=new Raycaster()
    for(const pair of [undefined,[0,0],[1,0],[0,1],[1,1]] as const){
      const path=westRoute(label,pair)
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
    const tile=hydrate(read('tiles/-61_6.rc'))
    ground.tiles.set(tile.key,tile)
    const p=ground.surface(point.x,point.z)
    assert.equal(p.blocked,false)
    assert.ok(Math.abs(p.y-point.y)<.01)
    const door=ground.surface(entrance.x,entrance.z)
    assert.ok(Math.abs(door.y-entrance.y)<.001)
    const dx=Math.sin(point.bearing),dz=-Math.cos(point.bearing)
    assert.ok(ground.move(p,dx,dz))
    assert.ok(ground.move(p,-dx,-dz))
  })
}

test('Matinkylä packed hotel and frontage keep the jambs, corner and upper walls',{skip:!city},async()=>{
  const read=(file:string)=>JSON.parse(gunzipSync(readFileSync(city+'/'+file)).toString())
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),read('paths.rc'))
  const kit=buildingKit({})
  const tiles=['-61_5','-61_6'].map(key=>hydrate(read('tiles/'+key+'.rc')))
  const fitted=await Promise.all(tiles.map(fitMatinkylaWestTile))
  for(const [i,tile] of fitted.entries()){
    assert.equal(tile.h,tiles[i].h)
    assert.ok(matinkylaWestTerrainCut(tile.x,tile.z,192))
    ground.tiles.set(tile.key,tile)
  }
  assert.equal(matinkylaWestTerrainCut(0,0,192),'')
  const meshes=(set:typeof tiles)=>set.map(tile=>{
    const mesh=kit.build(tile,new Set())
    assert.ok(mesh)
    mesh.material.side=DoubleSide
    return mesh
  })
  const before=meshes(tiles),after=meshes(fitted)
  for(const {point:{label}} of westDoors){
    const path=westRoute(label)
    const at=(d:number,offset:number,h:number)=>{
      const p=path.sample(d,offset)
      return new Vector3(p.x,p.y+h,p.z)
    }
    const end=path.legs[0].run+1
    for(const offset of [-.9,0,.9]){
      const p=path.sample(0,offset),limit=path.flights[0].s-.5
      for(const inbound of [true,false]){
        for(let i=1;i<=100;i++){
          const d=limit*(inbound?i:100-i)/100
          const next=path.sample(d,offset)
          assert.ok(ground.move(p,next.x-p.x,next.z-p.z),JSON.stringify({label,offset,d}))
          assert.ok(Math.abs(next.y-p.y)<.12)
        }
      }
    }
    for(const pair of [undefined,[0,0],[1,1]] as const){
      const route=westRoute(label,pair)
      for(let d=0;d<route.length;d+=.1){
        const {x,y,z}=route.sample(d)
        if(y<3.8)break
        const grade=ground.surface(x,z).y
        if(grade<y-.1||grade>y+3.65)continue
        const [u,v]=westPlan(x,z)
        if(u>118.27||v<9)continue
        assert.ok(grade>7.5&&grade<9.5)
        assert.ok(westTerrainRects.some(([a,b,c,e])=>u>=a&&u<=b&&v>=c&&v<=e),JSON.stringify({label,d,u,v,grade}))
      }
    }
    for(const offset of [-3.4,-1.25,0,1.25,3.4])for(const h of [.15,1.6,2.2,3.1]){
      const a=at(0,offset,h),b=at(end,offset,h)
      for(const [start,finish] of [[a,b],[b,a]]){
        const ray=new Raycaster(start,finish.clone().sub(start).normalize(),0,start.distanceTo(finish))
        for(const [i,mesh] of before.entries()){
          const old=ray.intersectObject(mesh)
          assert.ok(old.length,JSON.stringify({label,offset,h,i}))
          const hits=ray.intersectObject(after[i])
          if(Math.abs(offset)<2&&h<3)assert.equal(hits.length,0)
          else assert.ok(hits.length&&Math.abs(hits[0].distance-old[0].distance)<.002)
        }
      }
    }
    for(const side of [-3.4,3.4]){
      const p=path.sample(0,side),q=path.sample(end,side)
      assert.equal(ground.move(p,q.x-p.x,q.z-p.z),false)
    }
  }
  for(const [u,v] of [[113,16],[116,15],[115,30],[104,10]]){
    const [x,,z]=westWorld([u,0,v])
    assert.ok(ground.surface(x,z).blocked)
  }
})

test('Matinkylä mapped room keeps the two thresholds, dividers and lift doors physical',()=>{
  const shell={...station,entrances:[]}
  const room=westHall([shell],'light')
  const {contact}=room.walk
  try{
    assert.deepEqual(shell.entrances,westDoors.map(d=>d.entrance))
    for(const {point:p,entrance} of westDoors){
      const dx=Math.sin(p.bearing)*.1,dz=-Math.cos(p.bearing)*.1
      const outside={x:p.x+dx,y:p.y,z:p.z+dz}
      const inside={x:p.x-dx,y:p.y,z:p.z-dz}
      assert.equal(room.crossing([inside.x,p.y,inside.z],outside,false),entrance)
      assert.equal(room.crossing([outside.x,p.y,outside.z],inside,true),entrance)
      assert.equal(room.crossing([inside.x,p.y,inside.z],outside,true),undefined)
      assert.equal(room.crossing([inside.x,p.y-1,inside.z],{...outside,y:p.y-1},false),undefined)
    }
    const at=westWorld([6.16,-20,-3.04])
    const [x,,z]=westWorld([6.2,-20,-3.94])
    assert.equal(contact.floor(at,x,z),undefined)
    const landing=westWorld([106,8.6,19]),cab=westWorld([103.96,8.6,19])
    assert.equal(contact.floor(landing,cab[0],cab[2]),undefined)
    assert.equal(contact.interaction!(landing,true)?.handled,true)
    contact.advanceSupport!(landing,10)
    assert.equal(contact.floor(landing,cab[0],cab[2]),8.6)
    assert.equal(contact.interaction!(cab,true)?.handled,true)
    contact.advanceSupport!(cab,.6)
    assert.equal(contact.obstructed(westWorld([105,8.6,19]),westWorld([105.2,8.6,19])),true)
  }finally{room.dispose()}
})
