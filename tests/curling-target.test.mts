import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {MeshBasicMaterial,Quaternion,Vector3} from 'three'
import {openCity} from '../qa/landings.mjs'
import type {Pose} from '../web/core/route.js'
import {HOUSE,LIFT,trackFloor} from '../web/scene/antics/curling.js'
import {floorOf} from '../web/scene/inspectors/landing.js'
import {createTarget,lean,RADIUS,type Floor} from '../web/scene/inspectors/target.js'
import {platformSlide} from '../web/scene/inspectors/vehicle.js'
import {createRata} from '../web/stations/rail/index.js'
import {coastCrossings} from '../web/stations/rail/coast-crossings.js'
import {createYard} from '../web/town/landmarks/yard/index.js'
import type {YardData} from '../web/town/landmarks/yard/data.js'
import {cellKey,Ground} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/profile.js'
import {root,read,skip} from './fixtures/baseline.mjs'

const target=createTarget(new MeshBasicMaterial())
/** The smallest and largest height of the target above the ground, at the corners, a side and the middle of its triangles. */
function gaps(floor:Floor){
  const {geometry,position:at}=target.mesh,p=geometry.getAttribute('position'),index=geometry.getIndex()!
  let low=Infinity,high=-Infinity
  const look=(...corners:number[])=>{
    const mean=(get:(i:number)=>number)=>corners.reduce((n,i)=>n+get(i),0)/corners.length
    const gap=at.y+mean(i=>p.getY(i))-floor(at.x+mean(i=>p.getX(i)),at.z+mean(i=>p.getZ(i)),at.y)
    low=Math.min(low,gap);high=Math.max(high,gap)
  }
  // The last ring of triangles is the rim, which goes down to the ground.
  for(let i=0;i<index.count-72*6;i+=3){
    const [a,b,c]=[index.getX(i),index.getX(i+1),index.getX(i+2)]
    look(a);look(b,c);look(a,b,c)
  }
  return {low,high}
}

test('the target follows a ramp, a bend and a slope to the side',()=>{
  for(const floor of [(x:number)=>.12*x,(x:number)=>-.12*Math.abs(x),(x:number,z:number)=>.05*x-.04*z] as Floor[])for(const radius of [.5,RADIUS,HOUSE]){
    target.lay({x:0,y:0,z:0},radius,floor)
    const {low,high}=gaps(floor)
    assert.ok(low>.004&&high<.03,JSON.stringify({radius,low,high}))
  }
  const up=new Vector3(0,1,0).applyQuaternion(lean({x:0,y:0,z:0},1,(x,z)=>.1*x-.2*z,new Quaternion()))
  assert.ok(Math.abs(up.x/up.y+.1)<1e-9&&Math.abs(up.z/up.y-.2)<1e-9)
})

type Land=Pick<Ground,'surface'>
interface Place {name:string;pose(along:number,lateral?:number):Pose;side:number}
/** Every target that a passenger can slide to from any part of a vehicle at a stop. */
// Platforms are in the paths, so this needs no tiles of the map.
function check(places:Iterable<Place>,ground:Land,t:{diagnostic(text:string):void}){
  const floor=floorOf(ground,'platform'),faults:string[]=[]
  let laid=0,flat=0,low=Infinity,high=-Infinity
  for(const {name,pose,side} of places){
    const rail=pose(0),done=new Set<string>()
    for(const along of [-12,0,12]){
      const at=(d:number,out:number)=>{
        const q=pose(along+d,side*out),s=ground.surface(q.x,q.z,rail.y+.5)
        return s.kind==='platform'&&!s.blocked?{x:q.x,y:s.y,z:q.z,bearing:0,pitch:0}:null
      }
      const out=[1.73,2.1,2.5].find(d=>at(0,d)),foot=out!==undefined&&at(0,out)
      if(!foot)continue
      const exit=platformSlide(foot,pose(along),(d,inset)=>{const p=at(d,out!+inset);return p&&Math.abs(p.y-foot.y)<.25?p:null})
      if(exit.kind!=='slide'||!exit.house)continue
      const end=exit.at(exit.length),key=[end.x,end.z].map(v=>v.toFixed(1)).join()
      if(done.has(key))continue
      done.add(key)
      target.lay(end,exit.house,floor)
      const gap=gaps(floor)
      laid++
      low=Math.min(low,gap.low);high=Math.max(high,gap.high)
      // The joints of the paving are drawn 2 mm above it.
      if(gap.low<.004||gap.high>.05)faults.push(`${name}: ${(gap.low*1000).toFixed(1)} to ${(gap.high*1000).toFixed(1)} mm`)
      for(let k=0;k<72;k++)if(floor(end.x+exit.house*Math.sin(k*Math.PI/36),end.z+exit.house*Math.cos(k*Math.PI/36),end.y)>end.y+.008){flat++;break}
    }
  }
  t.diagnostic(JSON.stringify({laid,lowest:+(low*1000).toFixed(1),highest:+(high*1000).toFixed(1),aFlatOneSinksAt:flat}))
  assert.deepEqual(faults,[])
  return laid
}
function stops(routes:ReturnType<typeof openCity>['routes'],trains:boolean){
  const places=new Map<string,Place>()
  for(const [key,route] of Object.entries(routes))if(trains===(route.vehicle==='sm5'))for(const stop of route.stops){
    if(stop.edge||stop.closed)continue
    const p=route.pose(stop.s),id=Math.round(p.x/3)+'_'+Math.round(p.z/3)+'_'+stop.side
    if(!places.has(id))places.set(id,{name:`${key} ${stop.name}`,side:stop.side||1,pose:(d,out)=>route.pose(stop.s+d,out)})
  }
  return places.values()
}

test('at every tram stop the whole target lies on the platform',{skip},t=>{
  const {routes,ground}=openCity(join(root,'city'))
  assert.ok(check(stops(routes,false),ground,t)>300)
})
test('at every tram stop the rings on the track lie on it, clear of the platform',{skip},t=>{
  const {routes,ground,load}=openCity(join(root,'city')),faults:string[]=[]
  let laid=0,low=Infinity,high=-Infinity
  for(const {name,pose} of stops(routes,false)){
    const p=pose(0),floor=trackFloor(p,d=>pose(d).y,ground)
    for(const x of [-HOUSE,HOUSE])for(const z of [-HOUSE,HOUSE])load(cellKey(p.x+x,p.z+z))
    target.lay(p,HOUSE,floor,LIFT)
    const gap=gaps(floor)
    laid++
    low=Math.min(low,gap.low);high=Math.max(high,gap.high)
    if(gap.low<.004||gap.high>.06)faults.push(`${name}: ${(gap.low*1000).toFixed(1)} to ${(gap.high*1000).toFixed(1)} mm`)
    for(let k=0;k<72;k++)if(ground.surface(p.x+HOUSE*Math.sin(k*Math.PI/36),p.z+HOUSE*Math.cos(k*Math.PI/36),p.y).kind==='platform'){faults.push(name+': under the platform');break}
  }
  t.diagnostic(JSON.stringify({laid,lowest:+(low*1000).toFixed(1),highest:+(high*1000).toFixed(1)}))
  assert.deepEqual(faults,[])
  assert.ok(laid>300)
})
test('at every train station the whole target lies on the platform',{skip},t=>{
  const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):
    String(key).includes('Gradient')?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
  const {routes,paths}=openCity(join(root,'city')),raw=paths as typeof paths&{yard:YardData;crossings:Parameters<typeof coastCrossings>[0]}
  const ground=new Ground(read('city.json'),{...raw,crossings:coastCrossings(raw.crossings)},section),rata=createRata(raw,true)
  assert.ok(rata)
  ground.rata=rata
  // The platforms at Helsinki belong to the yard of the main station.
  ground.terminus={surface:createYard(raw.yard,true).surface,blocks:()=>false}
  assert.ok(check(stops(routes,true),ground,t)>40)
})
