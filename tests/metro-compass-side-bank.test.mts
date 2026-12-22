import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {compassSideFrame,createCompassSideBank} from '../web/stations/metro/central/compass-side-bank.js'
import {createCentralUpperAccess} from '../web/stations/metro/central/upper-access.js'
import {createCentralKaivotaloAccess} from '../web/stations/metro/central/kaivotalo-access.js'

for(const side of ['A','B'] as const)for(const hz of [15,60])for(const direction of [1,-1]){
  test(`correct ${side} bank goes ${direction} across the real atrium lip at ${hz} Hz`,()=>{
    const bank=createCompassSideBank(side,'high'),{foot,head,run,rise,local,world}=bank.frame
    try{
      assert.ok(head[0]<foot[0]&&head[1]>foot[1],'west end must be the high balcony')
      const d=.9*direction
      const [x,y,z]=world(direction>0?[-.71,0,d]:[run+.71,rise,d])
      const heading=Math.atan2(head[0]-foot[0],foot[2]-head[2])+(direction<0?Math.PI:0)
      const p:WalkPose={x,y,z,bearing:heading,pitch:.16}
      const walker=new StationWalkSurface(bank.contact,{x:0,z:0})
      let lastY=y
      for(let f=0;f<10*hz;f++){
        bank.update(f/hz)
        walker.step(p,{forward:f/hz>.6&&f/hz<.86?-.3:1},1/hz)
        const [s,,lat]=local([p.x,p.y,p.z])
        assert.equal(p.bearing,heading);assert.equal(p.pitch,.16)
        assert.ok(Math.abs(lat-d)<1e-7)
        assert.ok(Math.abs(p.y-lastY)<=.15)
        lastY=p.y
        if(direction>0?s>run+.65:s<-.65){
          assert.ok(Math.abs(p.y-(direction>0?head[1]:foot[1]))<.002)
          return
        }
      }
      assert.fail(JSON.stringify(p))
    }finally{bank.dispose()}
  })
}
for(const side of ['A','B'] as const)test(`the corrected upper ${side} bank and gallery physically overlap `,()=>{
  const geometry=side==='A'?createCentralUpperAccess('light'):createCentralKaivotaloAccess('light')
  const bank=createCompassSideBank(side,'light')
  try{
    const frame=compassSideFrame(side),[x,y,z]=frame.world([frame.run+.84,frame.rise,-.9])
    const p={x,y,z,bearing:1,pitch:.16}
    assert.ok(stationStep(bank.contact,p,x,z),'bank apron missing')
    assert.ok(stationStep(geometry.contact,p,x,z),'upper gallery does not meet the high/west apron')
    assert.equal(stationStep(geometry.contact,{...p,y:p.y-3.4},x,z),undefined,'gallery steals the floor below')
    const tiles=geometry.renderedFloor([x,y,z],x,z),apron=bank.renderedFloor([x,y,z],x,z)
    assert.ok(tiles!==undefined&&apron!==undefined&&tiles-apron>.005,'two floors at one height flicker')
  }finally{geometry.dispose();bank.dispose()}
})
