import {cellKey,SIZE,type Tile} from '../../town/ground/spatial.js'
import type {Body} from '../traffic/flow/index.js'
import type {Habitat} from './habitat.js'
import {inhabit,type Animal} from './motion.js'

export interface Point{x:number;y:number;z:number}
interface Zebra extends Point{tx:number;tz:number;half:number}
const road=new Set([7,22,25])

/** Short zebras between broad verges, beside a coastal lawn. Check both
 * waiting areas as well as the part marked with paint. */
export function familySite(ground:Habitat,[kind,x,y,z,yaw,size]:Tile['props'][number]):Zebra|undefined{
  if(kind!=='zebra'||size<3||size>8||y>6)return
  const tx=-Math.sin(yaw),tz=Math.cos(yaw),half=size/2
  for(let n=-half-3.5;n<=half+3.5;n+=.4){
    const p=ground.surface(x+tx*n,z+tz*n)
    if(p.blocked||p.missing||p.kind==='water'||Math.abs(p.y-y)>.6||ground.tracks?.(p.x,p.z,p.y))return
    if(Math.abs(n)>half+.45&&road.has(Number(p.id))||Math.abs(n)<1&&!road.has(Number(p.id)))return
  }
  let water=false,lawn=0
  for(let n=0;n<12;n++)for(const r of [12,22,32,45,57]){
    const q=ground.surface(x+r*Math.sin(n*Math.PI/6),z+r*Math.cos(n*Math.PI/6))
    if(q.missing)continue
    if(q.kind==='water'&&q.y<.6)water=true
    if(q.kind==='meadow'&&r<=32)lawn++
  }
  if(water&&lawn>=4)return {x,y,z,tx,tz,half}
}

/** The front parent checks for a gap. All six finish together in under
 * fifteen seconds, using the same crossing priority as walkers. */
export function gooseFamily(ground:Habitat){
  const birds:Animal[]=[]
  let site:Zebra|undefined,start=0,last=-Infinity
  function occupied(p:Point,q:Zebra){
    const u=p.x-q.x,v=p.z-q.z
    return Math.abs(p.y-q.y)<2&&Math.abs(u*q.tz-v*q.tx)<1.05&&Math.abs(u*q.tx+v*q.tz)<q.half+4
  }
  function wait(p:Point){return !!site&&occupied(p,site)}
  function update(clock:number,season:string|undefined,eye:Point,cars:readonly Point[],others:Body[],previous?:Point,walkers:readonly Point[]=[],stories?:import('../stories.js').Stories){
    const day=clock%86400
    if(season!=='summer'||day<7*3600||day>=19*3600||clock<last||clock-last>16||
      site&&(Math.hypot(site.x-eye.x,site.z-eye.z)>85||previous&&Math.hypot(site.x-previous.x,site.z-previous.z)<450)){
      birds.length=0;site=undefined
    }
    const check=Math.floor(clock)!==Math.floor(last)
    last=clock
    if(!site&&(stories?stories.wants('family'):check&&day%240<6)&&season==='summer'&&day>=7*3600&&day<19*3600-16){
      search:for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const tile=ground.tiles?.get(cellKey(eye.x+i*SIZE,eye.z+j*SIZE))
        if(!tile)continue
        for(const row of tile.props){
          const [,x,y,z]=row
          if(row[0]!=='zebra'||Math.hypot(x-eye.x,z-eye.z)>68||Math.abs(y-eye.y)>14||
            previous&&Math.hypot(x-previous.x,z-previous.z)<450||
            cars.some(p=>Math.hypot(x-p.x,z-p.z)<24))continue
          const candidate=familySite(ground,row)
          if(!candidate||walkers.some(p=>occupied(p,candidate)))continue
          if(stories&&!stories.show('family',candidate))continue
          site=candidate
          start=clock;break search
        }
      }
    }
    if(!site)return
    const {x,y,z,tx,tz,half}=site,walk=(clock-start)*.96
    if(walk>2*half+3.95){birds.length=0;site=undefined;return}
    const yaw=Math.atan2(tx,tz)
    for(let i=0;i<6;i++){
      const along=walk-half-.65-i*.53
      const p=ground.surface(x+tx*along,z+tz*along)
      const bird=birds[i]??=inhabit({x:p.x,y:p.y,z:p.z,species:'goose',swimming:false,
        yaw,scale:i===0||i===5?1:.49+.04*(i%3),seed:641+i})
      bird.x=p.x;bird.y=p.y;bird.z=p.z
      bird.phase=walk*1.6/bird.scale+.33*i
      bird.state='move'
    }
    // A driver in the far lane needs notice before the leader reaches the
    // centre line. Keep the whole zebra clear until the last parent exits.
    if(walk<2*half+3.3){
      const steps=Math.ceil(2*half/.8)
      for(let i=0;i<=steps;i++){
        const d=half*(2*i/steps-1)
        others.push({x:x+tx*d,y,z:z+tz*d,tx,tz,h:.4,w:.4,speed:0,crossing:true})
      }
    }
  }
  return {birds,update,wait}
}
