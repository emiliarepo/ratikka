import {shopping} from '../people/errands.js'
import {cellDistance,cellKey,SIZE,type Ground,type Tile} from '../../town/ground/spatial.js'
import {ageOf} from '../people/body/look.js'
import type {StreetPerson} from '../people/index.js'
import {apart,hash,type Pavement,type Spot} from './windows.js'

export type Routine='school'|'run'|'poles'|'shopping'|'sweep'|'shovel'|'pulkka'|'kick'
const sports=[0xf8462c,0x04b3bc,0xc0e32a,0xd1368c]
const snowPath=new Set(['pavement','asphalt pavement','gravel','meadow','ground','soil','garden'])
const greenEdge=new Set(['water','meadow','trees','garden','sand','shrub'])

const schoolsByTile=new WeakMap<Tile,{x:number;z:number}[]>()
/** The packed campus class includes school and day-care buildings. */
export function campuses(ground:Ground,focus:{x:number;z:number}){
  const found:{x:number;z:number}[]=[]
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const tile=ground.tiles?.get(cellKey(focus.x+i*SIZE,focus.z+j*SIZE))
    if(!tile)continue
    let nearby=schoolsByTile.get(tile)
    if(!nearby){
      nearby=[]
      for(const building of tile.buildings)if(building.kind==='campus'){
        const [x,z]=building.rings[0][0][0]
        nearby.push({x,z})
      }
      schoolsByTile.set(tile,nearby)
    }
    found.push(...nearby)
  }
  return found
}

/** What somebody is out for. They keep it, with their clothes and their company, as long as they can be seen. */
export interface Errand {routine?:Routine;stage?:'child';friends:number}
export function errandOf(p:StreetPerson,ground:Ground,hour:number,winter:boolean,windows:readonly Spot[],schools:ReturnType<typeof campuses>,local:boolean):Errand{
  const {id}=p,age=ageOf(id)
  // Many people walk in twos.
  const alone={friends:!p.dog&&!p.aid&&age>=17&&(id>>>7)%5===0?1:0}
  if(p.dog||p.aid||p.crossing)return alone
  if((local||id%4===0)&&schools.some(b=>(b.x-p.x)**2+(b.z-p.z)**2<105**2))return {routine:'school',stage:'child',friends:1+((id>>>5)&1)}
  if(age<17)return hour>=7&&hour<9||hour>=13&&hour<16?{routine:'school',friends:0}:alone
  if(hour<6||hour>=21)return alone
  if((local||id%3!==1)&&windows.some(w=>(w.x-p.x)**2+(w.z-p.z)**2<42**2))return {routine:'shopping',friends:id%2?0:1}
  if(id%5>(hour<10||hour>=16||winter?3:1))return alone
  const dx=Math.cos(p.yaw),dz=-Math.sin(p.yaw)
  if(!(winter&&id%4===0)&&![4,-4,10,-10].some(s=>greenEdge.has(ground.surface(p.x+s*dx,p.z+s*dz).kind)))return alone
  if(winter&&id%7<5){
    const sign=id%2?1:-1,foot=ground.surface(p.x+sign*dz,p.z-sign*dx)
    if(!foot.blocked&&!foot.missing&&Math.abs(foot.y-p.y)<.12&&snowPath.has(foot.kind))return id%2?{routine:'pulkka',friends:1}:{routine:'kick',friends:0}
  }
  return {routine:age>48||winter?'poles':'run',friends:id%3!==0||hour>=16&&hour<19?1:0}
}
/** How much faster a runner is than somebody who walks. */
export const RUN=1.65
/** Dress somebody for their errand and put things in their hands. */
export function act(p:StreetPerson,{routine,stage}:Errand){
  if(stage)p.stage=stage
  if(routine==='shopping'){shopping(p);return}
  p.routine=routine
  if(routine==='pulkka')p.hands={right:[.26,.9,.28]}
  else if(routine==='kick')p.hands={left:[-.25,1,-.38],right:[.25,1,-.38]}
  else if(routine==='poles'||routine==='run'){
    p.dress={kind:'kit',top:sports[(p.id>>>5)%sports.length],bottom:0x22334a}
    if(routine==='poles'){
      const swing=.22*Math.sin(p.z*Math.sin(p.yaw)*4-p.x*Math.cos(p.yaw)*4)
      p.hands={left:[-.31,1,-.17+swing],right:[.31,1,-.17-swing]}
    }else{
      const run=Math.min(1,p.speed/2)
      p.footing={effort:run,run}
      p.wears='headphones'
    }
  }
}
/** The same for whoever comes along. */
export function accompany(friend:StreetPerson,p:StreetPerson,{routine}:Errand,n:number){
  if(routine==='shopping'){shopping(friend);return}
  if(routine==='run'||routine==='poles'){
    Object.assign(friend,{routine,dress:{kind:'kit',top:p.id%2?0xf96823:0x3886d5,bottom:0x1b2c47},footing:p.footing,hands:p.hands,speed:p.speed})
    return
  }
  if(!routine){
    // They turn to each other now and then.
    const talk=Math.sin(p.x*.31+p.z*.27+p.id)
    p.look=[talk>.35?-.55:-.08,-.03];friend.look=[talk<-.2?.55:.08,-.03]
    return
  }
  friend.stage='child'
  if(routine==='pulkka')Object.assign(friend,{pose:'sit',seat:.15,look:[.12,.15]})
  else Object.assign(friend,{routine:'school',look:[n?-.2:.3,0]})
}

interface Place {id:number;x:number;y:number;z:number;yaw:number;bench:boolean}
export function localPlaces(ground:Ground,ways:Pavement['ways']){
  const cache=new WeakMap<Tile,Place[]>()
  function places(tile:Tile){
    const sites:Place[]=[]
    for(const [kind,x,y,z,angle,,key] of tile.props){
      const bench=kind==='seat'
      if(!bench&&(kind!=='bin'||!tile.buildings.length))continue
      const id=-hash('yard'+key)
      if(id%3===0)continue
      const yaw=Math.PI-angle,dx=-Math.sin(yaw),dz=-Math.cos(yaw)
      const u=x+(bench?.05:1.55)*dx,v=z+(bench?.05:1.55)*dz
      const front=ground.surface(u+dx*.62,v+dz*.62),p=ground.surface(u,v)
      if([p,front].some(q=>q.blocked||q.missing||Math.abs(q.y-y)>.18||!['pavement','asphalt pavement','meadow','gravel','garden','ground','setts','granite'].includes(q.kind)))continue
      if(ways(u,v,3).some(line=>apart(u,v,line)<1.6))continue
      sites.push({id,x:u,y,z:v,yaw,bench})
    }
    cache.set(tile,sites)
    return sites
  }
  return (focus:{x:number;z:number},visit:(place:Place)=>void)=>{
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      if(cellDistance(focus.x,focus.z,Math.floor(focus.x/SIZE)+i,Math.floor(focus.z/SIZE)+j)>126)continue
      const tile=ground.tiles?.get(cellKey(focus.x+i*SIZE,focus.z+j*SIZE))
      if(tile)for(const site of cache.get(tile)??places(tile))visit(site)
    }
  }
}
