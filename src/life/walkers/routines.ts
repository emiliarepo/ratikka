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

const verges=new WeakMap<object,{x:number;z:number;yaw:number;green:boolean}>()
export function activity(p:StreetPerson,ground:Ground,hour:number,winter:boolean,windows:readonly Spot[],schools:ReturnType<typeof campuses>,actor:object=p,local=false){
  if(p.dog||p.aid||p.crossing)return
  const age=ageOf(p.id)
  if((local||p.id%4===0)&&schools.some(b=>(b.x-p.x)**2+(b.z-p.z)**2<105**2)){
    p.stage='child'
    p.routine='school'
    return
  }
  if(age<17){
    if(hour>=7&&hour<9||hour>=13&&hour<16)p.routine='school'
    return
  }
  if(hour<6||hour>=21)return
  if((local||p.id%3!==1)&&windows.some(w=>(w.x-p.x)**2+(w.z-p.z)**2<42**2)){
    p.routine='shopping'
    p.hands={right:[.35,.86,-.09],left:[-.35,.86,-.09]}
    return
  }
  if(p.id%5>(hour<10||hour>=16||winter?3:1))return
  const dx=Math.cos(p.yaw),dz=-Math.sin(p.yaw)
  // A path's verge stays the same between steps. Recheck after a corner or two metres.
  let verge=verges.get(actor)
  if(!verge||Math.abs(verge.yaw-p.yaw)>.35||(verge.x-p.x)**2+(verge.z-p.z)**2>4){
    const green=(s:number)=>greenEdge.has(ground.surface(p.x+s*dx,p.z+s*dz).kind)
    verge={x:p.x,z:p.z,yaw:p.yaw,green:green(4)||green(-4)||green(10)||green(-10)}
    verges.set(actor,verge)
  }
  if(!verge.green&&!(winter&&p.id%4===0))return
  const phase=p.id%2
  if(winter&&p.id%7<5){
    const sign=phase?1:-1
    const foot=ground.surface(p.x+sign*dz,p.z-sign*dx)
    if(!foot.blocked&&!foot.missing&&Math.abs(foot.y-p.y)<.12&&snowPath.has(foot.kind)){
      p.routine=phase?'pulkka':'kick'
      p.hands=phase?{right:[.26,.9,.28]}:{left:[-.25,1,-.38],right:[.25,1,-.38]}
      return
    }
  }
  p.dress={kind:'kit',top:sports[(p.id>>>5)%sports.length],bottom:0x22334a}
  if(age>48||winter){
    p.routine='poles'
    const swing=.22*Math.sin(p.x*dz*4-p.z*dx*4)
    p.hands={left:[-.31,1,-.17+swing],right:[.31,1,-.17-swing]}
  }else{
    p.routine='run'
    p.footing={effort:p.speed?1:0,run:p.speed?1:0}
    p.wears='headphones'
  }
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
      if(cellDistance(focus.x,focus.z,Math.floor(focus.x/SIZE)+i,Math.floor(focus.z/SIZE)+j)>58)continue
      const tile=ground.tiles?.get(cellKey(focus.x+i*SIZE,focus.z+j*SIZE))
      if(tile)for(const site of cache.get(tile)??places(tile))visit(site)
    }
  }
}
