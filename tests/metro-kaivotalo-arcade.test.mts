import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stationStep,type StationContact} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {createCentralKaivotaloAccess} from '../web/stations/metro/central/kaivotalo-access.js'
import {centralKaivotaloArcadeContains,createKaivotaloArcade,kaivotaloArcadeHeight,
  kaivotaloArcadeStart} from '../web/stations/metro/central/kaivotalo-arcade.js'

test('B corner arcade joins the actual open inner door both ways without claiming adjacent building ground',()=>{
  const arcade=createKaivotaloArcade(),b=createCentralKaivotaloAccess('light')
  try{
    const walk:StationContact={
      floor:(p,x,z)=>arcade.contact.floor(p,x,z)??b.contact.floor(p,x,z),
      obstructed:(p,q)=>arcade.contact.obstructed(p,q)||b.contact.obstructed(p,q),
    }
    const [x,y,z]=kaivotaloArcadeStart,p={x,y,z,bearing:2.31,pitch:.16}
    const w=new StationWalkSurface(walk,{x:0,z:0})
    const points=[[-303,-24.57],[-308.49,-24.57],[-308.49,-26.93],
      [-308.49,-24.57],[-303,-24.57],[-303,-36.3]]
    let lastY=y
    for(const [x,z] of points){
      for(let attempts=0;Math.hypot(x-p.x,z-p.z)>.035;attempts++){
        const d=Math.hypot(x-p.x,z-p.z),n=Math.min(d,.026)
        assert.ok(attempts<700)
        assert.ok(w.move(p,(x-p.x)*n/d,(z-p.z)*n/d),`blocked near ${p.x},${p.z}`)
        assert.ok(Math.abs(lastY-p.y)<.022)
        lastY=p.y
      }
    }
    assert.ok(Math.abs(p.y-kaivotaloArcadeHeight(p.z))<.025)
    assert.equal(p.bearing,2.31);assert.equal(p.pitch,.16)
    assert.equal(centralKaivotaloArcadeContains([-305,4.1,-33]),false,'blocked neighbor outside arcade claimed')
    assert.equal(centralKaivotaloArcadeContains([-303,7.4,-33]),false,'upstairs storey claimed')
    assert.ok(!stationStep(walk,{...p,x:-303,z:-30},-305,-30),'walked through a neighboring wall')
  }finally{arcade.dispose();b.dispose()}
})
