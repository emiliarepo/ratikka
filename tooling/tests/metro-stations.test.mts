import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stationFrame,type Station,type Point} from '../web/metro/stations/frame.js'

const station:Station={
  id:'1000104',fi:'Helsingin yliopisto',sv:'H:fors universitet',entrances:[],
  platform:[[139.5765,-22,-237.0146],[206.4838,-22,-369.0275],[171.679,-22,-385.9862],[97.4745,-22,-257.9326]]
}

test('the taper preserves both boarding edges and the shared landing',()=>{
  const {world,half,length,local}=stationFrame(station)
  function close(a:Point,b:Point){
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<.001)
  }
  for(const [i,x] of [0,length,length,0].entries()){
    close(world([x,0,i<2?half(x):-half(x)]),station.platform[i])
  }
  const landing:Point=[113.841,-22,-254.267]
  close(world(local(landing)),landing)
  close(world([length/2,1.6,half(length/2)]),[173.03015,-20.4,-303.02105])
})
