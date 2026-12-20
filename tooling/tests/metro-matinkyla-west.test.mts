import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Raycaster,Vector3} from 'three'
import {Ground,hydrate} from '../web/core/spatial.js'
import {PassageWalk} from '../web/metro/passage/walk.js'
import {westDoors,westPassage,westRoute} from '../web/metro/matinkyla/west.js'
import {createMatinkylaWest} from '../web/metro/matinkyla/west-view.js'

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
  const city=process.env.MATINKYLA_CITY
  test(label+' packed outdoor walking threshold',{skip:!city},()=>{
    const read=(file:string)=>JSON.parse(gunzipSync(readFileSync(city+'/'+file)).toString())
    const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),read('paths.rc'))
    const tile=hydrate(read('tiles/-61_6.rc'))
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
