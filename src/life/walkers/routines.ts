import {cellKey,SIZE,type Ground,type Tile} from '../../town/ground/spatial.js'
import {ageOf} from '../people/body/look.js'
import type {StreetPerson} from '../people/index.js'
import {apart,hash,type Pavement,type Spot} from './windows.js'

export type Routine='school'|'run'|'poles'|'shopping'|'sweep'|'shovel'|'pulkka'|'kick'
export function activity(p:StreetPerson,ground:Ground,hour:number,winter:boolean,windows:readonly Spot[]){
  if(p.dog||p.aid||p.crossing)return
  const age=ageOf(p.id)
  if(age<17){
    if(hour>=7&&hour<9||hour>=13&&hour<16)p.routine='school'
    return
  }
  if(hour<6||hour>=21)return
  if(p.id%3===0&&windows.some(w=>(w.x-p.x)**2+(w.z-p.z)**2<32**2)){
    p.routine='shopping'
    p.hands={right:[.31,.84,-.09]}
    return
  }
  if(p.id%5>1)return
  const dx=Math.cos(p.yaw),dz=-Math.sin(p.yaw)
  const green=(s:number)=>['water','meadow','trees','garden','sand'].includes(ground.surface(p.x+s*dx,p.z+s*dz).kind)
  if(!green(4)&&!green(-4))return
  const phase=p.id%2
  if(winter&&p.id%7<3){
    const sign=phase?1:-1
    const foot=ground.surface(p.x+sign*dz,p.z-sign*dx)
    if(foot.blocked||foot.missing||Math.abs(foot.y-p.y)>.12||!['gravel','meadow','ground','soil'].includes(foot.kind))return
    p.routine=phase?'pulkka':'kick'
    p.hands=phase?{right:[.26,.9,.28]}:{left:[-.25,1,-.38],right:[.25,1,-.38]}
  }else if(age>48||winter){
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
      if(id%3!==0)continue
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
      const tile=ground.tiles?.get(cellKey(focus.x+i*SIZE,focus.z+j*SIZE))
      if(tile)for(const site of cache.get(tile)??places(tile))visit(site)
    }
  }
}
