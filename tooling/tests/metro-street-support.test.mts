import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {tramSession} from './fixtures/tram-session.mjs'
import {MetroClient} from '../web/metro/client.js'
import {journeyCommand} from '../web/ui/journey-command.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {createHakaniemiMarket} from '../web/metro/east/hakaniemi-front.js'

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
      assert.equal(cue?.alternate,undefined)
      assert(client.action('lift-alternate'))
      assert.equal(street.streetLift(p)?.label,'Ride lift')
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
