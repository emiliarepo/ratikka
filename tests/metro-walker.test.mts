import assert from 'node:assert/strict'
import {test} from 'node:test'
import {follow,onStreet,scout,type OnFoot,type Point} from '../qa/page/metro-walks.mjs'
import {westHall} from '../web/stations/metro/urheilupuisto/index.js'
import {Solids} from '../web/town/ground/solids.js'
import {Ground} from '../web/town/ground/spatial.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'

test('the pavement search goes around a post that the walker cannot walk through',()=>{
  const ground={move(p:{x:number;z:number},dx:number,dz:number){p.x+=dx;p.z+=dz;return true}}
  const solids=new Solids(ground)
  solids.stand([{x:0,y:0,z:-2,r:.15}])
  const game={walker:{x:0,y:0,z:0,pitch:0,bearing:0},solids,clock:0,walking:true,advance(){}}
  const way=scout(onStreet(game,ground),[0,0,0],[{
    label:'pavement',entrance:'pavement',at:[[0,0,-4]],leaves:(_,p)=>Math.hypot(p.x,p.z+4)<.2,
  }],'any').ways.get('pavement')
  const leg=way?.legs[0]
  assert.ok(leg?.kind==='walk')
  for(const [x,y,z] of leg.path)assert.ok(solids.free({x,y,z}),'walked into the post at '+[x,z])
})

for(const hz of [15,60])test('Urheilupuisto C returns through the same lift beside another open car at '+hz+' Hz',t=>{
  const room=westHall(new Ground({cells:[]},{bridges:[],platforms:[]}),'light',true)
  t.after(()=>room.dispose())
  const {contact}=room.walk,floor=new StationWalkSurface(contact,{x:0,z:0})
  const p={x:-9074.828,y:-20,z:-537.099,bearing:0,pitch:0},at=():Point=>[p.x,p.y,p.z]
  let time=0
  const walker:OnFoot={
    person:p,get clock(){return time},walking:true,direction:0,station:room,mappedWalk:room.walk,
    move:(pose,dx,dz)=>floor.move(pose,dx,dz),
    advance(dt,input){floor.step(p,input,dt);time+=dt},
    lift:apply=>contact.interaction?.(at(),apply),
  }
  const lobby:Point=[-9075.73,.64,-535.79]
  const way=scout(walker,at(),[{
    label:'C',entrance:'C',at:[lobby],leaves:(_,q)=>Math.hypot(q.x-lobby[0],q.z-lobby[2])<.17&&q.y===lobby[1],
  }],'lift').ways.get('C')
  assert.ok(way&&way.lifts===1)
  const last=way.legs.at(-1)!
  assert.equal(last.kind,'walk')
  ;[p.x,p.y,p.z]=last.path.at(-1)!
  follow(walker,way,1/hz,true)
  assert.equal(p.y,-20)
})
