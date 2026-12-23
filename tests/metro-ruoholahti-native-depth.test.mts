import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {createRuoholahtiStreet,harbourFlight,harbourHallPoint,harbourNativeSeaContains,harbourNativeSeaCut}
  from '../web/stations/metro/ruoholahti/street.js'
import {harbourLiftBack,harbourLiftCentre,harbourLiftDoors,harbourLiftFront} from '../web/stations/metro/ruoholahti/lifts.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'

const station:Station={id:'1000101',fi:'Ruoholahti',sv:'Gräsviken',entrances:[],platform:[
  [-1741.528,-22,761.0298],[-1617.8555,-22,752.0243],[-1619.9719,-22,724.5491],[-1743.6898,-22,732.9086],
]}
test('only the real Ruoholahti bank and paired shafts cross the Stage water',t=>{
  const inside=(p:Point)=>harbourNativeSeaContains(p[0],p[2])
  assert.match(harbourNativeSeaCut(),/vec2 rhP=vSurface.xz/)
  for(const c of harbourLiftDoors){
    assert(inside(harbourHallPoint(c,harbourLiftCentre)))
    assert(!inside(harbourHallPoint(c,harbourLiftFront-.09)))
    assert(!inside(harbourHallPoint(c,harbourLiftBack+.09)))
  }
  const between=harbourLiftDoors.reduce<number>((a,b)=>a+b,0)/2
  assert(!inside(harbourHallPoint(between,harbourLiftCentre)))
  let passages=0,controls=0
  for(const quality of ['light','high'] as const){
    const {doors:[door]}=createRuoholahtiStreet(quality,station,true)
    try{
      door.group.updateMatrixWorld(true)
      for(let s=6.8;s<=26;s+=.13)for(const d of [-3.5,-2.68,-.91,0,.91,1.9]){
        const p=harbourFlight(s,d),[x,y,z]=p
        const top=new Raycaster(new Vector3(x,y+.15,z),new Vector3(0,1,0),.003,6)
          .intersectObject(door.group,true).find(hit=>hit.point.y>y+1.85)?.point.y
        if(y<.1&&top!==undefined&&top>.31){
          assert(inside(p),JSON.stringify({s,d,top,y}))
          passages++
        }else if((y>.32||top!==undefined&&top<.08)&&s>7.2){
          assert(!inside(p),JSON.stringify({s,d,top,y}))
          controls++
        }
      }
      for(let s=7.2;s<25;s+=.45){
        for(const d of [-4.1,2.45])assert(!inside(harbourFlight(s,d)))
      }
      for(const p of [harbourHallPoint(-12,0),harbourHallPoint(-4,3),harbourFlight(50),harbourFlight(60)])
        assert(!inside(p))
    }finally{door.dispose()}
  }
  assert(passages>140&&controls>300)
  t.diagnostic(JSON.stringify({originalCoveredBankRayPositives:passages,retainedWaterControls:controls}))
})
