import assert from 'node:assert/strict'
import {test} from 'node:test'
import {approach,geometry,geometryDir,platformModels,walkingRoom} from './fixtures/metro-geometry.mjs'
import {createKamppiEastStreet} from '../web/stations/metro/kamppi/east-street.js'
import {createNarinkkaMetroLift} from '../web/stations/metro/kamppi/east-lift.js'
import {eastLevel,eastPlatform,kamppiKStair,terminalV,kamppiStation,
  narinkkaWorld} from '../web/stations/metro/kamppi/east-fit.js'
import {eastHallPath,eastLiftCentre,eastLiftEntry} from './fixtures/kamppi-routes.mjs'
import {eastLiftAperture,eastLiftFace,eastLiftK,eastLiftRear,eastShafts,eastLiftU,eastLiftV,
  eastOtherLiftU} from '../web/stations/metro/kamppi/east-lift-fit.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'

const asWalker=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:2.45,pitch:-.38})
const name='H72153 east same-side E/M lift'

test(name+' opens each side only at its floor and rejects the jamb or an uncalled car',()=>{
  const w=createNarinkkaMetroLift(),{contact,snapshot}=w
  try{
    const start=eastLiftEntry(0),board=eastLiftCentre(0),base=eastLiftCentre(1),low=eastLiftEntry(1)
    const moment=(u:number,v:number,y=eastLevel)=>narinkkaWorld([u,y,v])
    const blocked=moment(eastLiftU,eastLiftV-1.34)
    const wrong=moment(eastLiftU,eastLiftV,eastLiftK)
    const offset=moment(eastLiftU+eastLiftAperture-.13,eastLiftFace-.07)
    const callA=moment((eastOtherLiftU+eastLiftU)/2,eastLiftFace+.53,eastPlatform)
    const passengerAtIdleNeighbor=moment(eastOtherLiftU,eastLiftFace+.44,eastPlatform)
    assert.equal(contact.interaction?.(passengerAtIdleNeighbor,true),undefined,'passive second car cannot impersonate the working shaft')
    assert.equal(contact.interaction?.(callA)?.label,'Call lift')
    assert.equal(contact.interaction?.(wrong,true),undefined)
    assert.equal(contact.floor(eastLiftEntry(2),wrong[0],wrong[2]),undefined)
    assert.equal(stationStep(contact,asWalker(low),base[0],base[2]),undefined)
    assert.ok(contact.obstructed(blocked,board))
    assert.ok(contact.obstructed(start,offset),'a nominal open leaf is not body width adjacent to the jamb')
    assert.equal(contact.interaction?.(start,true)?.handled,undefined)
    assert.equal(contact.canSave?.(board),false)
    assert.ok(contact.interaction?.(board,true)?.handled)
    assert.equal(snapshot().phase,'closing')
    assert.ok(contact.obstructed(board,blocked))
    assert.equal(contact.advanceSupport?.(board,21),eastLiftK)
    assert.deepEqual(snapshot().doors,[0,0,1])
    assert.ok(contact.interaction?.(wrong,true)?.handled)
    const keep=contact.advanceSupport?.(wrong,7)!
    assert.equal(snapshot().phase,'travelling')
    assert.ok(keep<eastLiftK&&keep>eastPlatform)
    assert.deepEqual(snapshot().doors,[0,0,0])
    assert.ok(contact.obstructed([board[0],keep,board[2]],low))
    assert.equal(contact.advanceSupport?.([board[0],keep,board[2]],14),eastPlatform)
    assert.deepEqual(snapshot().doors,[0,1,0])
    assert.ok(contact.interaction?.(base,true)?.handled)
    assert.equal(contact.advanceSupport?.(base,24),eastLevel)
    assert.deepEqual(snapshot().doors,[1,0,0])
    assert.equal(contact.interaction?.(callA,true)?.handled,true,'shared pier calls the actual H72153 car')
    assert.equal(contact.advanceSupport?.(callA,21),undefined,'empty call does not move a passenger who is outside the shaft')
    assert.deepEqual(snapshot().doors,[0,1,0])
  }finally{w.dispose()}
})


for(const fps of [15,60])test('Kamppi through-car opens only the served landing at '+fps+' Hz',()=>{
  const {contact,snapshot,dispose}=createNarinkkaMetroLift()
  const at=(y:number,v=eastLiftV,offset=.17)=>narinkkaWorld([eastLiftU+offset,y,v])
  const K=kamppiKStair.deck
  try{
    const through=(y:number)=>y===K?[at(y,eastLiftRear+.04),at(y,eastLiftRear-.04)]:[at(y,eastLiftFace-.05),at(y,eastLiftFace+.04)]
    for(const [from,to,offset,name] of [[eastLevel,K,.59,'level K'],[K,eastPlatform,.17,'Metro'],[eastPlatform,eastLevel,.59,'level E']] as const){
      const on=at(from,eastLiftV,offset)
      const cue=contact.interaction?.(on)
      const centre=contact.interaction?.(at(from))
      assert.equal(cue?.label,'Ride to '+name)
      assert.deepEqual(cue,centre)
      assert.equal(contact.interaction?.(on,true)?.handled,true)
      assert.match(contact.interaction!(on)!.label,/^Change to /)
      assert.equal(contact.obstructed(...through(from) as [Point,Point]),false,'the doors still let people out')
      contact.advanceSupport?.(on,2.6)
      assert.equal(contact.interaction?.(on,true),undefined)
      assert.equal(contact.obstructed(...through(from) as [Point,Point]),true)
      let h=from
      for(let i=0;i<21*fps;i++){
        const next=contact.advanceSupport?.([on[0],h,on[2]],1/fps)!
        assert.ok(Math.abs(next-h)<=2.03/fps&&(next-h)*(to-from)>=0)
        if(next!==from&&next!==to)assert.deepEqual(snapshot().doors,[0,0,0])
        h=next
      }
      assert.equal(h,to)
      const rear=contact.obstructed(at(to,eastLiftRear+.05),at(to,eastLiftRear-.04))
      const front=contact.obstructed(at(to,eastLiftFace-.05),at(to,eastLiftFace+.04))
      assert.equal(rear,to!==K)
      assert.equal(front,to===K)
    }
    const waiting=eastLiftEntry(2)
    assert.equal(contact.interaction?.(waiting,true)?.handled,true)
    assert.equal(contact.advanceSupport?.(waiting,21),undefined)
    assert.deepEqual(snapshot().doors,[0,0,1])
  }finally{dispose()}
})

test('Both K aisles link D, the escalators and each rear car door to the Metro island',{skip:!geometryDir},t=>{
  const city=geometry(['-4_0']),station=city.data.stations.find(s=>s.id===kamppiStation)!
  const [door]=createKamppiEastStreet('high',station,true)
  const cuts=[door.stationRoomCut!(),...door.additionalStationRoomCuts!()]
  const art=platformModels([station],'high',false,city.data.stations,new Map([[station.id,cuts]]))
  t.after(()=>{art.dispose();door.dispose()})
  const start=walkingRoom(city,[door],undefined,art.obstacles)
  const xy=(u:number,v:number)=>{
    const [x,,z]=narinkkaWorld([u,0,v])
    return [x,z] as const
  }
  const {end,deck}=kamppiKStair
  const terminal=(u:number,d:number)=>xy(u,terminalV(u)+d)
  for(const direction of [0,1] as const){
    const u=eastShafts[direction],off=direction?.16:-.16
    const w=start(door,off,direction,1.75)
    const hall=[approach(door.threshold,-1,off),...eastHallPath.slice(1).map(([x,v])=>xy(x,v))]
    const aisle=(side:number)=>[end+3,-49,-89].map(x=>terminal(x,side*4.51+off))
    const entry=xy(u+off,eastLiftRear-.85),cab=xy(u+off,eastLiftV)
    w.walk([...hall,terminal(-47.5,1.08+off),terminal(end+3,1.08+off)])
    if(direction===1){
      w.walk([terminal(end+3,4.62),terminal(14.9,4.62),terminal(14.9,5.33)])
      assert.equal(w.person.y,deck)
    }
    w.walk([...aisle(1),entry])
    assert.equal(w.person.y,deck)
    assert.equal(w.resume().person.y,deck)
    const jamb=narinkkaWorld([u+.67,deck,eastLiftRear+.12])
    assert.equal(stationStep(door.contact,w.person,jamb[0],jamb[2]),undefined)
    w.walk([9,cab,24,xy(u+off,eastLiftFace+.88)])
    assert.equal(w.person.y,eastPlatform)
    w.walk([cab])
    w.lift(24)
    w.lift(24)
    assert.equal(w.person.y,deck)
    w.walk([cab,entry,...aisle(-1).reverse(),terminal(end+2,-1.08+off),terminal(-48,-1.08+off)])
    assert.equal(w.person.y,eastLevel)
    w.walk([...hall.reverse(),approach(door.threshold,1.75,off)])
    assert.deepEqual(w.crossings,['in D','out D'])
  }
})
