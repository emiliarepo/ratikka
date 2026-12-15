import assert from 'node:assert/strict'
import {readRC} from './ajot.mjs'
import {trafficData} from './flow_sweep.mjs'
import {record} from '../web/core/rc.js'
import {routesFrom} from '../web/core/route.js'
import {createTraffic} from '../web/traffic/index.js'
const paths=readRC('web/city','paths')
assert.ok(record(paths))
const routes=routesFrom(paths)
const roads=trafficData(readRC('web/city','traffic'))
assert.ok(roads.modes.car)
const edges=[...roads.modes.car]
// Split the last segment of the turn to start the second car part way around the bend.
const turn=edges[1225].next.find(([k])=>k===1224)?.[1]
assert.ok(turn)
const edge=edges.push({w:655029414,p:turn.slice(0,-1),v:4.2,next:[[1224,turn.slice(-2)]]})-1
type Start=[id:number,edge:number,distance:number]
const data={...roads,modes:{...roads.modes,car:edges}}
const sites:[string,number,number,Start[]][]=[
  ['9-1',8915.5,.1,[[12000238,1222,3.632556698],[12000286,edge,1.093902179]]],
  ['9-1',3144,.1,[[12000865,7649,56.452420041]]],
  ['9-0',2663.5,.03,[[12000217,677,20.396071743]]],
]
for(const [key,s,step,cars] of sites)for(const delta of [0,-step,step]){
  const tram={key,s,uid:'9',speed:0},focus=routes[key].pose(s)
  const starts=cars.map(([id,edge,d],j)=>({
    id,kind:'car' as const,edge,s:d+(j===cars.length-1?delta:0),speed:0
  }))
  const t=createTraffic(data,{surface:()=>null},routes,starts)
  t.advance(0,[tram],focus)
  const begin=t.inspect(focus,40)
  for(let tick=1;tick<=450;tick++){
    t.room.claim(tram,1)
    t.advance(.1,[tram],focus)
    if(tick===450||t.room(tram)>.1){
      console.log(JSON.stringify({key,s,delta,tick,begin,actors:t.inspect(focus,40),
        room:t.room(tram),block:t.blocker(tram)}))
      break
    }
  }
}
