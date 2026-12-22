import assert from 'node:assert/strict'
import {test} from 'node:test'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {createSquareStair,squareStairFoot,squareStairHead,squareStairLocal,
  squareStairRun,squareStairWorld} from '../web/stations/metro/central/square-stair.js'

const heading=Math.atan2(squareStairHead[0]-squareStairFoot[0],squareStairFoot[2]-squareStairHead[2])
for(const hz of [15,60])for(const direction of [1,-1])test(`square side stair walks ${direction} at ${hz} Hz`,()=>{
  const geometry=createSquareStair()
  try{
    const rise=squareStairHead[1]-squareStairFoot[1],from=direction>0?-.85:squareStairRun+.85
    const [x,y,z]=squareStairWorld([from,direction>0?0:rise,.48])
    const bearing=heading+(direction>0?0:Math.PI),p={x,y,z,bearing,pitch:.23}
    const walker=new StationWalkSurface(geometry.contact,{x:0,z:0})
    let lastY=y
    for(let frame=0;frame<6*hz;frame++){
      const time=frame/hz,forward=time>.7&&time<1.09?-.4:1
      walker.step(p,{forward},1/hz)
      assert.equal(p.bearing,bearing);assert.equal(p.pitch,.23)
      assert.ok(Math.abs(lastY-p.y)<.184+1e-6,'skipped a rendered tread')
      const mesh=geometry.renderedFloor([p.x,p.y,p.z],p.x,p.z)
      assert.ok(mesh!==undefined&&Math.abs(mesh-p.y)<1e-6,'contact differs from visible stair')
      lastY=p.y
      const [s,,d]=squareStairLocal([p.x,p.y,p.z])
      assert.ok(Math.abs(d-.48)<1e-7,'player forced off the walking line')
      if(direction>0?s>squareStairRun+.65:s<-.65){
        assert.ok(Math.abs(p.y-(direction>0?squareStairHead[1]:squareStairFoot[1]))<1e-6)
        return
      }
    }
    assert.fail(JSON.stringify(p))
  }finally{geometry.dispose()}
})

test('the side stair does not claim nearby pavement, a railing or the wrong floor',()=>{
  const geometry=createSquareStair()
  try{
    const low=squareStairWorld([-.7,0,0]),edge=squareStairWorld([-.7,0,1.34])
    assert.equal(geometry.contact.floor(low,edge[0],edge[2]),undefined)
    const beyond=squareStairWorld([-2,0,0])
    assert.equal(geometry.contact.floor(low,beyond[0],beyond[2]),undefined)
    const wrong=squareStairWorld([-.7,3.4,0])
    assert.equal(geometry.contact.floor(wrong,low[0],low[2]),undefined)
  }finally{geometry.dispose()}
})
