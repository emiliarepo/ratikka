import {cellKey,contains,localSurface,type Ground,type Tile} from '../../town/ground/spatial.js'
import {roofAt} from '../../render/lighting.js'
import type {Pedestrian} from '../../travel/session.js'

type Point={x:number;y:number;z:number}
export type LandingGround=Pick<Ground,'surface'|'move'|'tiles'|'levels'|'junatie'|'terminus'>
export type Softness='sea'|'hedge'|'snow'|'leaves'|'grass'
export interface Landing {
  kind:Softness
  /** Where the flight ends. */
  soft:Point
  /** Where the player stands up, joined on foot to the platform. */
  foot:Pedestrian
  apex:number
}
export const GRAVITY=9.81
const LAWN=new Set(['ground','meadow','trees','shrub','garden','soil'])
const PATH=new Set([...LAWN,'pavement','platform','gravel','quay','asphalt pavement','concrete','decking','sand'])
const NEAR=13,FAR=52,STEP=.8
const around=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)] as const)

/** Height and time of a throw that rises apex metres above its start. */
export function flight(from:Point,to:Point,apex:number){
  const up=Math.sqrt(2*apex/GRAVITY),down=Math.sqrt(2*Math.max(.5,apex+from.y-to.y)/GRAVITY),time=up+down
  return {time,at(t:number):Point{
    const f=Math.min(1,Math.max(0,t/time)),s=f*time
    return {x:from.x+(to.x-from.x)*f,z:from.z+(to.z-from.z)*f,y:f===1?to.y:from.y+apex-GRAVITY*(s-up)**2/2}
  }}
}

function building(tile:Tile|undefined,x:number,z:number,y:number){
  return !!tile?.buildings.some(b=>(typeof b.top!=='number'||b.top+1.2>y)&&
    b.rings.some(r=>contains(x,z,r[0])&&!r.slice(1).some(h=>contains(x,z,h))))
}
/** Nothing solid at this point in the air: no building, bridge, station roof or hillside. */
export function openAir(ground:LandingGround,x:number,y:number,z:number){
  const tile=ground.tiles.get(cellKey(x,z))
  if(!tile||building(tile,x,z,y)||localSurface(tile,x,z).y>y+.6)return false
  return !roofAt(ground,x,y,z)
}
function clearFlight(ground:LandingGround,from:Point,to:Point,apex:number){
  const path=flight(from,to,apex),n=Math.ceil(path.time/.035)
  const d=Math.hypot(to.x-from.x,to.z-from.z)||1,u=(to.x-from.x)/d,v=(to.z-from.z)/d
  for(let i=0;i<=n;i++){
    const p=path.at(path.time*i/n)
    if(i%2===0&&!openAir(ground,p.x,p.y+.3,p.z))return false
    // Leave elbow room on both sides, except in the doorway.
    if(i>4)for(const w of [-.6,.6]){
      const x=p.x-v*w,z=p.z+u*w
      if(building(ground.tiles.get(cellKey(x,z)),x,z,p.y))return false
    }
  }
  return true
}

/** Level, dry and with room to step off in most directions. */
export function standing(ground:LandingGround,x:number,z:number,y=NaN){
  const p=ground.surface(x,z,y)
  if(p.blocked||!PATH.has(p.kind))return null
  if(building(ground.tiles.get(cellKey(x,z)),x,z,p.y+1))return null
  let free=0
  for(const [u,v] of around){
    const q=ground.surface(x+u*.6,z+v*.6,p.y)
    if(!q.blocked&&Math.abs(q.y-p.y)<.3)free++
  }
  return free>=6?p:null
}

/** Whether the ordinary walking rules lead from here to the platform. */
export function joined(ground:LandingGround,from:Point,to:Point,steps={left:3500}){
  type Node=Point&{i:number;k:number;cost:number;score:number}
  const best=new Map<string,number>(),open:Node[]=[]
  const distance=(p:Point)=>Math.hypot(p.x-to.x,p.z-to.z)
  const add=(n:Node)=>{
    // A small binary heap keeps the search cheap in a frame.
    let i=open.push(n)-1
    while(i){const j=i-1>>1;if(open[j].score<=n.score)break;open[i]=open[j];i=j}
    open[i]=n
  }
  const take=()=>{
    const top=open[0],last=open.pop()!
    if(open.length){
      let i=0
      for(;;){
        let j=i*2+1
        if(j>=open.length)break
        if(j+1<open.length&&open[j+1].score<open[j].score)j++
        if(open[j].score>=last.score)break
        open[i]=open[j];i=j
      }
      open[i]=last
    }
    return top
  }
  add({...from,i:0,k:0,cost:0,score:distance(from)*1.4})
  best.set('0_0',0)
  while(open.length&&steps.left-->0){
    const n=take(),left=distance(n)
    if(left<1.3){
      const p={...n}
      if(ground.move(p,to.x-n.x,to.z-n.z))return true
    }
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(a||b){
      const i=n.i+a,k=n.k+b,key=i+'_'+k,cost=n.cost+STEP*Math.hypot(a,b)
      if((best.get(key)??Infinity)<=cost+1e-6)continue
      const p={x:n.x,y:n.y,z:n.z}
      if(!ground.move(p,a*STEP,b*STEP))continue
      best.set(key,cost)
      add({...p,i,k,cost,score:cost+distance(p)*1.4})
    }
  }
  return false
}

/** The height of the ground around a scene, of one kind if given. Beyond an edge the level of the scene goes on. */
export const floorOf=(ground:{surface(x:number,z:number,y:number):{y:number;kind?:string;missing?:boolean}},kind?:string)=>
  (x:number,z:number,y:number)=>{
    const s=ground.surface(x,z,y)
    return !s.missing&&(!kind||s.kind===kind)&&Math.abs(s.y-y)<.5?s.y:y
  }

interface Candidate {kind:Softness;x:number;z:number;y:number}
function candidates(ground:LandingGround,from:Point,season:string,random:()=>number){
  const found:Candidate[]=[],turn=random()*6.283
  const bushes:Point[]=[]
  for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++){
    const tile=ground.tiles.get(cellKey(from.x+i*FAR,from.z+k*FAR))
    if(tile)for(const [x,y,z,h,kind] of tile.plants)
      if(kind==='bush'&&h>.5&&h<2.6)bushes.push({x,y,z})
  }
  if(season!=='winter')for(const b of new Set(bushes)){
    const d=Math.hypot(b.x-from.x,b.z-from.z)
    if(d<NEAR||d>FAR)continue
    if(bushes.some(q=>q!==b&&Math.abs(q.x-b.x)<2.4&&Math.abs(q.z-b.z)<2.4))found.push({kind:'hedge',...b})
  }
  for(let i=0;i<230;i++){
    const a=turn+i*2.39996323,r=NEAR+(FAR-NEAR)*Math.sqrt((i+.5)/230)
    const x=from.x+r*Math.cos(a),z=from.z+r*Math.sin(a)
    if(!ground.tiles.has(cellKey(x,z)))continue
    const p=ground.surface(x,z)
    if(p.kind==='water'){
      if(season!=='winter')found.push({kind:'sea',x,z,y:p.y})
    }else if(!p.blocked&&(LAWN.has(p.kind)||season==='winter'&&PATH.has(p.kind)&&p.kind!=='platform')){
      const flat=around.every(([u,v])=>{
        const q=ground.surface(x+u*1.7,z+v*1.7,p.y)
        return !q.blocked&&q.kind!=='water'&&Math.abs(q.y-p.y)<.45
      })
      if(flat)found.push({kind:season==='winter'?'snow':season==='autumn'?'leaves':'grass',x,z,y:p.y})
    }
  }
  // Prefer a splash or a hedge when one is close. Keep the choice varied.
  const taste:Record<Softness,number>={sea:-1.1,hedge:-.4,snow:0,leaves:0,grass:.1}
  return found.map(c=>({c,rank:random()+taste[c.kind]+Math.hypot(c.x-from.x,c.z-from.z)/90}))
    .sort((a,b)=>a.rank-b.rank).map(r=>r.c)
}

/**
 * Choose somewhere soft near a platform, with a clear throw above the roofs
 * and a walkable place beside it. Returns null where there is none, such as
 * under a roof or below ground.
 */
export function findLanding(ground:LandingGround,door:Point,platform:Point,season:string,random:()=>number=Math.random):Landing|null{
  if(ground.terminus?.surface(platform.x,platform.z,platform.y)||!openAir(ground,door.x,door.y+1,door.z))return null
  // Keep the whole search within a frame or two, even in a maze of fences.
  const steps={left:1500}
  let arcs=60
  for(const c of candidates(ground,platform,season,random)){
    if(steps.left<=0||arcs<=0)break
    const reach=c.kind==='sea'?[2.2,3.4,5,7,9.5]:[c.kind==='hedge'?1.5:2.1,2.9]
    let foot:Pedestrian|null=null
    for(const r of reach){
      const start=Math.atan2(platform.z-c.z,platform.x-c.x)
      for(let i=0;i<8&&!foot;i++){
        const a=start+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/4
        const x=c.x+r*Math.cos(a),z=c.z+r*Math.sin(a),p=standing(ground,x,z)
        // A step up out of the water is fine. Off a bridge is not.
        if(p&&Math.abs(p.y-c.y)<(c.kind==='sea'?3.2:.8))foot={x,y:p.y,z,bearing:Math.atan2(platform.x-x,z-platform.z),pitch:-.05}
      }
      if(foot)break
    }
    if(!foot)continue
    const apex=15+9*random()
    arcs--
    const soft={x:c.x,z:c.z,y:c.y+(c.kind==='sea'?0:c.kind==='hedge'?.55:.45)}
    if(!clearFlight(ground,door,soft,apex))continue
    const search={left:Math.min(600,steps.left)},given=search.left
    const safe=joined(ground,foot,platform,search)
    steps.left-=given-search.left
    if(safe)return {kind:c.kind,soft,foot,apex}
  }
  return null
}

/** Slide along a platform until something is in the way. */
export function slide(at:(along:number)=>Pedestrian|null,longest=24){
  let direction=1,length=0
  for(const sign of [1,-1]){
    let d=0
    while(d<longest&&at(sign*(d+.3)))d+=.3
    if(d>length){length=d;direction=sign}
  }
  // Leave room for the two sweepers in front.
  length=Math.max(0,length-1.6)
  return {length,at:(along:number)=>at(direction*Math.min(along,length)),direction}
}
