import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {tramSession} from './fixtures/tram-session.mjs'
import {MetroClient} from '../web/scene/metro-client.js'
import {journeyCommand} from '../web/ui/journey-command.js'
import {crossedStreetPortal,StreetPortals,withJambs} from '../web/stations/parts/access/street-portal.js'
import {createHakaniemiMarket} from '../web/stations/metro/hakaniemi/front.js'

test('Walk from Siltasaarenkatu to the shops by lift, Continue below ground and return by escalator',
  {skip:!geometryDir},async()=>{
    const {ground}=geometry(['0_-6','1_-6'])
    const street=new StreetPortals([],new Set(),new Set())
    const hall=createHakaniemiMarket('high')
    try{
      street.streetConcourse=hall
      ground.passageSurface=street
      ground.passageContact=(from,x,z)=>street.pavement(from,x,z)
      for(const [key,tile] of ground.tiles)ground.tiles.set(key,await street.fitTile(tile))
      const game=tramSession('walk')
      game.ground=ground
      game.startOnFoot(game.clock,{x:205,y:ground.surface(205,-1048).y,z:-1048,bearing:0,pitch:-.1})
      function walk(x:number,z:number){
        const p=game.walker!
        for(let i=0;i<800;i++){
          const right=x-p.x,forward=p.z-z
          if(Math.hypot(right,forward)<.08){
            game.advance(.25)
            return
          }
          game.advance(1/60,{right,forward})
        }
        assert.fail(JSON.stringify({p,x,z}))
      }
      walk(201.23,-1048)
      walk(201.23,-1053.18)
      const p=game.walker!
      const client=Object.assign(Object.create(MetroClient.prototype),{
        app:{playing:true,game,stage:{lens:{},streetAccess:{portals:street}}}
      })
      const cue=street.streetLift(p)
      assert.equal(cue?.label,'Ride lift')
      assert(client.action('transfer',{isConnected:true,textContent:'Ride lift'}))
      assert.equal(street.streetLift(p),undefined)
      assert.deepEqual(journeyCommand('transfer',game),{})
      assert.equal(street.streetLift(p)?.label,undefined)
      for(let i=0;i<120;i++){
        game.advance(1/15)
        if(i===60){
          assert.ok(p.y<2&&p.y> -2)
          assert.equal(game.save(),null)
        }
      }
      assert.equal(p.y,-2.4)
      walk(201.23,-1066)
      const save=game.save()
      assert.equal(save?.mode,'walk')
      game.start(JSON.parse(JSON.stringify(save)))
      assert.deepEqual(game.walker,p)
      walk(197.36,-1066)
      walk(197.36,-1061)
      const h=game.walker!.y
      for(let i=0;i<60;i++)game.advance(1/60)
      assert.ok(game.walker!.y>h+.12)
      walk(197.36,-1048)
      walk(205,-1048)
      assert.ok(game.walker!.y>2.7)
      assert.equal(game.walker!.bearing,0)
      assert.equal(game.walker!.pitch,-.1)
    }finally{hall.dispose()}
  })

test('whoever walks out of a station door reaches the street or stops at the jamb',()=>{
  const open={floor:()=>0,obstructed:()=>false}
  const main={point:[0,0,0] as [number,number,number],outward:0,halfWidth:1.45,secondOffset:-6}
  const corner={point:[4,0,3] as [number,number,number],outward:Math.PI/2,halfWidth:1.45}
  const contact=withJambs(open,[{...main,corner}])
  let left=0,stopped=0
  for(const door of [main,{...main,point:[-6,0,0] as [number,number,number]},corner])
    for(let lateral=-1.75;lateral<=1.75;lateral+=.05)for(const turn of [-.6,0,.6])for(const step of [.025,.1]){
      const s=Math.sin(door.outward),c=Math.cos(door.outward),[x,,z]=door.point
      let at:[number,number,number]=[x+lateral*c-.3*s,0,z+lateral*s+.3*c]
      for(let n=0;n<40;n++){
        const to:[number,number,number]=[at[0]+step*Math.sin(door.outward+turn),0,at[2]-step*Math.cos(door.outward+turn)]
        if(contact.obstructed(at,to)){stopped++;break}
        if(crossedStreetPortal({...main,corner},at,to,false)){
          left++
          assert.equal(contact.obstructed(to,at),false,'the way back in is free')
          break
        }
        at=to
        const side=(at[0]-x)*s-(at[2]-z)*c,across=Math.abs((at[0]-x)*c+(at[2]-z)*s)
        assert.ok(side<=0||across>1.6,'past the door without leaving')
      }
    }
  assert.ok(left>200&&stopped>100,left+' left, '+stopped+' stopped')
  assert.equal(contact.obstructed([0,-4,.1],[1.4,-4,-.1]),false,'another floor')
  assert.equal(contact.obstructed([3,0,.1],[3,0,-.1]),false,'the hall beside the door')
})

test('a doorway takes in whoever comes from its front or round its edge',()=>{
  const main={point:[0,0,0] as [number,number,number],outward:0,halfWidth:1.45},corner={point:[4,0,3] as [number,number,number],outward:Math.PI/2,halfWidth:1.45}
  const enters=(from:[number,number,number],to:[number,number,number])=>crossedStreetPortal({...main,corner},from,to,true)
  // Outward 0 looks towards -z, so the hall lies at positive z.
  assert.ok(enters([0,0,-.05],[0,0,.05]),'through the front')
  for(const z of [.1,1,2.3])for(const side of [-1,1])assert.ok(enters([side*1.3,0,z],[side*1.2,0,z]),'round the edge at '+z)
  assert.ok(enters([0,0,2.45],[0,0,2.35]),'from behind')
  assert.ok(enters([1.3,0,-.02],[1.2,0,.02]),'across the corner of the threshold')
  assert.ok(enters([3.5,0,1.7],[3.5,0,1.8]),'round the edge of the second door')
  for(const [from,to,why] of [[[1.2,0,1],[1.3,0,1],'on the way out'],[[0,0,1],[0,0,1.1],'already in the doorway'],
    [[1.3,0,2.5],[1.2,0,2.5],'deep in the hall'],[[0,0,2.35],[0,0,2.45],'on into the hall'],[[1.3,-3,1],[1.2,-3,1],'another floor'],[[1.3,0,-1],[1.2,0,-1],'in front of the door']] as const)
    assert.equal(enters([...from],[...to]),false,why)
})
