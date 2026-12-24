import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Raycaster,Vector3} from 'three'
import {createAsema} from '../web/town/landmarks/asema/index.js'
import {asemaJRailSocket} from '../web/stations/metro/central/asematunneli-east.js'
import {railwayHallFrame,railwayHallJWalk} from '../web/stations/metro/central/railway-hall-j.js'

test('J runs underneath the south façade without intersecting the railway building',()=>{
  const station=createAsema(true)
  const {world}=railwayHallFrame(asemaJRailSocket)
  const [head,rise]=railwayHallJWalk[1],[foot]=railwayHallJWalk[2]
  station.group.updateMatrixWorld(true)
  try{
    for(const d of [-3.34,-1.23,.31,1.87,3.55])for(const height of [.09,.91,1.70,1.95]){
      const a=new Vector3(...world([foot,height,d])),b=new Vector3(...world([head,rise+height,d]))
      for(const [from,to] of [[a,b],[b,a]] as const){
        const ray=new Raycaster(from,to.clone().sub(from).normalize(),0,from.distanceTo(to))
        assert.equal(ray.intersectObject(station.group).length,0,`side ${d}, height ${height}`)
      }
    }
  }finally{station.dispose()}
})
