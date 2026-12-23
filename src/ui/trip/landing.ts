import type {Session} from '../../travel/session.js'
import type {Location} from '../map/data.js'
import type {Pin,StopRow} from './catalogue.js'
import {stopPoint} from '../../travel/session.js'
import {cellKey,Ground,hydrate,type Tile} from '../../town/ground/spatial.js'
import {file} from '../../town/ground/files.js'

/** Metres that a walk keeps to every wall at its start, and that it sees ahead. */
export const ROOM=2,VIEW=8
// Far enough to tell the length of a street from its width.
const FAR=40,REACH=28,WAYS=24,TURN=2*Math.PI/WAYS
const unfit=new Set(['tracks','track','ballast','water']),road=new Set(['asphalt','cycle','roadsetts','crossing'])

/** Free metres straight ahead. Water ends nothing, and neither does a slope that somebody can walk. */
export function freeView(ground:Pick<Ground,'surface'>,{x,y,z}:{x:number;y:number;z:number},bearing:number){
  for(let r=.5;r<=FAR;r+=.5){
    const s=ground.surface(x+r*Math.sin(bearing),z-r*Math.cos(bearing),y)
    if(s.missing)return r
    if(s.kind==='water')continue
    if(s.blocked||s.y>y+1.2)return r
    if(s.y>y-1)y=s.y
  }
  return FAR
}
/** Whether every wall is at least this far away. */
function roomy(ground:Ground,x:number,y:number,z:number,room:number){
  // A wall already blocks the third of a metre before it.
  for(let r=room-.3;r>.3;r-=.55)for(let i=0;i<20;i++){
    const a=i*Math.PI/10,s=ground.surface(x+r*Math.cos(a),z+r*Math.sin(a),y)
    if(s.kind!=='water'&&s.blocked)return false
  }
  return true
}
/** The way to look: along the street, and rather towards the stop where both are open. */
function outward(ground:Ground,p:{x:number;y:number;z:number},stop?:Location){
  const views=Array.from({length:WAYS},(_,i)=>freeView(ground,p,i*TURN))
  const goal=stop&&Math.atan2(stop.x-p.x,p.z-stop.z)
  let best={bearing:0,view:-1,score:-Infinity}
  views.forEach((ahead,i)=>{
    // The walls a little to the side fill the screen as well, but a passage has them close.
    const view=Math.min(2*views[(i+WAYS-1)%WAYS],ahead,2*views[(i+1)%WAYS])
    const score=view+(goal===undefined?0:12*Math.cos(i*TURN-goal))-(view<VIEW?100:0)
    if(score>best.score)best={bearing:i*TURN,view,score}
  })
  return best
}

/**
 * Safe ground near a point on the map, on a footway where there is one, clear of the walls and with a view.
 * It never evicts scenery under the present player and never changes the session.
 */
export async function landing(row:StopRow|Pin,g:Pick<Session,'routes'|'ground'>,stop?:Location,
  read:(key:string)=>Tile|Promise<Tile>=async key=>hydrate(await file('tiles/'+key+'.rc'))){
  const p=row.dir&&g.routes[row.dir.key]?stopPoint(g.routes[row.dir.key],row.index):row
  const home=cellKey(p.x,p.z),{ground}=g
  if(!(ground instanceof Ground))throw Error('Missing city ground')
  const probe=new Ground(ground.meta,{bridges:[],platforms:[]},ground.levels.section)
  const {levels,junatie,tunnel,piers,redi,tripla,halli,southBlocks}=ground
  Object.assign(probe,{levels,junatie,tunnel,piers,redi,tripla,halli,southBlocks})
  // The deck index also spans water cells where there is no terrain file. A neighbour only adds its walls.
  const cells=new Set([home])
  const reach=FAR+REACH
  for(const dx of [-reach,reach])for(const dz of [-reach,reach])cells.add(cellKey(p.x+dx,p.z+dz))
  await Promise.all([...cells].filter(key=>ground.keys.has(key)).map(async key=>{
    try{probe.tiles.set(key,ground.tiles.get(key)??await read(key))}catch(error){if(key===home)throw error}
  }))
  if(probe.surface(p.x,p.z).kind==='water')return null
  let fallback:(Location&{bearing:number})|undefined,rank=0,widest=-1
  const shut:Location[]=[]
  let turn=performance.now()
  // Only a point among walls needs a longer way to open ground.
  for(let i=0;i<8*REACH**2&&(i<8*18**2||rank<3);i++){
    const a=2.39996323*i,r=Math.sqrt(i/8),x=p.x+r*Math.cos(a),z=p.z+r*Math.sin(a)
    const key=cellKey(x,z)
    if(key!==home&&ground.keys.has(key)&&!probe.tiles.has(key))continue
    const s=probe.surface(x,z),{y}=s
    if(s.blocked||!Number.isFinite(y)||unfit.has(s.kind))continue
    // Between many walls this takes a while, and the map should still move.
    if(performance.now()-turn>10){
      await new Promise(done=>setTimeout(done))
      turn=performance.now()
    }
    if(![[.38,0],[-.38,0],[0,.38],[0,-.38]].every(([dx,dz])=>probe.move({x,y,z},dx,dz)))continue
    const foot=!road.has(s.kind),near=!roomy(probe,x,y,z,ROOM)
    // Room and a view count for more than a pavement. Narrow places keep the best there is.
    const hope=near?foot?2:1:foot?4:3
    if(hope<=rank||shut.some(q=>Math.hypot(q.x-x,q.z-z)<1))continue
    const {bearing,view}=outward(probe,{x,y,z},stop)
    if(view<VIEW){
      shut.push({x,z})
      if(!rank&&view>widest){fallback={x,z,bearing};widest=view}
      continue
    }
    fallback={x,z,bearing:row.bearing??bearing}
    rank=hope
    if(rank===4)break
  }
  return fallback??null
}
