import type {Work} from '../../../core/works.js'
import {localSurface,SIZE,type Tile} from '../../ground/spatial.js'
import {occupied} from '../../buildings/walls.js'
import {crossingsOf,flat,footprintOf,frontWalks,paving,sizes,type Clear,type Piece,type Site,type Stop} from '../../buildings/shopfronts/pavement.js'

/** Metres that stay free for two people who pass each other. */
const WAY=1.9
const roadway=new Set([7,12,13,22,25])
const PLATFORM=16
interface Spot {x:number;z:number}
interface Disc extends Spot {r:number}
const hash=(x:number,z:number,n=0)=>(Math.imul(Math.round(x*10)+n,73856093)^Math.imul(Math.round(z*10)-n,19349663))>>>0
/** From 0 to 1, a different one for each `n`. */
const chance=(seed:number,n:number)=>(Math.imul(seed^n*2654435761,1597334677)>>>8)/0x1000000

/** Which way the road lies from a post, and how far its edge is. */
function kerb(tile:Tile,x:number,z:number,ways:readonly Spot[],far=2.6){
  for(let r=.3;r<far;r+=.15)for(const {x:u,z:v} of ways)
    if(roadway.has(localSurface(tile,x+u*r,z+v*r).id))return {u,v,r}
}

/** What people leave by posts, racks, bins, doors and stops, after the things by the walls have their places. */
export function* clutter(tile:Tile,walls:readonly Site[],stops:readonly Stop[],clear:Clear):Work<Site[]>{
  const out:Site[]=[],crossings=crossingsOf(tile),walks=frontWalks.get(tile)??[]
  const near=stops.filter(({origin:p})=>Math.abs(p.x-tile.x-96)<133&&Math.abs(p.z-tile.z-96)<133)
  const standing:Disc[]=tile.plants.filter(p=>p[3]>1).map(([x,,z])=>({x,z,r:.35}))
  const anchors=tile.props.map(([kind,x,,z])=>({kind,x,z,r:kind==='parked_car'?2.4:kind==='rack'||kind==='seat'?1.1:kind==='zebra'?0:.22}))
  standing.push(...anchors.filter(p=>p.r))
  function block(site:Site){
    const body=footprintOf(site)
    if(body)for(const s of [-1,0,1])standing.push({x:body.x+(body.dx??0)*s,z:body.z+(body.dz??0)*s,r:body.r})
  }
  walls.forEach(block)
  const inside=(x:number,z:number)=>x>tile.x+.3&&z>tile.z+.3&&x<tile.x+SIZE-.3&&z<tile.z+SIZE-.3
  const passable=(x:number,z:number,y:number)=>{
    if(!inside(x,z))return false
    const p=localSurface(tile,x,z)
    return paving.has(p.id)&&Math.abs(p.y-y)<.2&&!(tile.walls?occupied(tile,x,z):p.blocked)
  }
  /** A mark on the ground lies on paving all over, and follows its slope. */
  function mark(kind:Piece,x:number,z:number,tx:number,tz:number,seed:number,ids=paving){
    const [w,d]=sizes[kind],rows=[]
    for(const [u,v] of [[0,0],[-w,0],[w,0],[0,-d/2],[0,d/2]]){
      const px=x+tx*u-tz*v,pz=z+tz*u+tx*v
      if(!inside(px,pz))return
      const p=localSurface(tile,px,pz)
      if(!ids.has(p.id)||p.blocked)return
      rows.push(p.y)
    }
    const [y,a,b,c,e]=rows
    // A kerb or a step under it would show as a mark in the air.
    if(Math.abs(a+b-2*y)>.03||Math.abs(c+e-2*y)>.03||crossings.some(p=>Math.hypot(p.x-x,p.z-z)<p.r+w))return
    out.push({kind,x,y,z,tx,tz,seed,rise:(b-a)/(2*w),fall:(e-c)/d})
  }
  /** `side` leads to where people walk past. The thing may use the ground beside `anchor`, which is there already. */
  function put(kind:Piece,x:number,z:number,tx:number,tz:number,side:Spot,seed:number,anchor?:Disc,home=false){
    const [w,d]=sizes[kind],y=localSurface(tile,x,z).y
    if(!clear(x,y,z)||crossings.some(p=>Math.hypot(p.x-x,p.z-z)<p.r+w+.3))return false
    if(near.some(({origin:p,sign})=>Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)<24+w&&
      Math.abs((x-p.x)*p.tz-(z-p.z)*p.tx)<(sign.width??3.8)+1.4))return false
    if(tile.flights?.some(f=>Math.hypot(x-f.x,z-f.z)<f.count*f.run+f.width+3))return false
    // Half of the room it takes along the way of the walkers and towards them.
    const cross=Math.abs(tx*side.z-tz*side.x),towards=Math.abs(tx*side.x+tz*side.z)
    const half=w*cross+d/2*towards,deep=w*towards+d/2*cross
    const at=(along:number,on:number)=>({x:x-side.z*along+side.x*on,z:z+side.x*along+side.z*on})
    for(let on=-deep;on<=deep+WAY;on+=.25)for(let along=-half;along<=half+.01;along+=Math.max(.2,half/2)){
      const p=at(along,on)
      if(!passable(p.x,p.z,y))return false
    }
    if(standing.some(p=>{
      if(anchor&&p.x===anchor.x&&p.z===anchor.z)return false
      const along=(p.z-z)*side.x-(p.x-x)*side.z,on=(p.x-x)*side.x+(p.z-z)*side.z
      return Math.abs(along)<half+p.r+.08&&on>-deep-p.r&&on<deep+WAY+p.r
    }))return false
    for(const {wall:[a,b,c,e],entries} of walks){
      const l=Math.hypot(c-a,e-b),ux=(c-a)/l,uz=(e-b)/l,on=(z-b)*ux-(x-a)*uz,u=(x-a)*ux+(z-b)*uz
      if(!home&&on>0&&on<3.4&&entries.some(e=>Math.abs(e-u)<half+1.1))return false
    }
    // In front of things by a wall people walk, too.
    for(const s of [...walls,...out]){
      if(flat.has(s.kind))continue
      const [sw,sd]=sizes[s.kind],reach=Math.max(half,deep),dx=x-s.x,dz=z-s.z,on=dz*s.tx-dx*s.tz-sd/2
      if(on>-reach&&on<WAY+reach&&Math.abs(dx*s.tx+dz*s.tz)<sw+reach)return false
    }
    const site:Site={kind,x,y,z,tx,tz,seed}
    out.push(site)
    block(site)
    return true
  }

  for(const p of anchors){
    if(p.kind!=='light'&&p.kind!=='rack'&&p.kind!=='bin'&&p.kind!=='sign')continue
    yield
    const seed=hash(p.x,p.z),foot=localSurface(tile,p.x,p.z)
    if(!paving.has(foot.id))continue
    const roll=(n:number)=>chance(seed,n)
    if(p.kind==='rack'){
      // The hoops stand across the frame of the rack, and scooters join the end of the row.
      const prop=tile.props.find(q=>q[1]===p.x&&q[3]===p.z)
      if(!prop||roll(1)<.4)continue
      const tx=Math.cos(prop[4]),tz=Math.sin(prop[4]),end=roll(2)<.5?-1:1
      let gap=1.5
      for(let i=0;i<1+Math.floor(roll(3)*3);i++){
        const lean=(roll(10+i)-.5)*.5,c=Math.cos(lean),s=Math.sin(lean),flip=roll(20+i)<.25?-1:1
        const x=p.x+tx*gap*end-tz*(roll(30+i)-.5)*.3,z=p.z+tz*gap*end+tx*(roll(30+i)-.5)*.3
        if(!put('scooter',x,z,(-tz*c-tx*s)*flip,(tx*c-tz*s)*flip,{x:tx*end,z:tz*end},seed+i,p))break
        gap+=.55+roll(40+i)*.35
      }
      continue
    }
    if(p.kind==='bin'){
      const a=roll(1)*Math.PI*2
      if(roll(2)<.4)mark('scraps',p.x+.62*Math.cos(a),p.z+.62*Math.sin(a),Math.cos(a*3),Math.sin(a*3),seed)
      mark('gum',p.x+.5*Math.cos(a+2),p.z+.5*Math.sin(a+2),Math.cos(a),Math.sin(a),seed)
      if(roll(3)<.5)mark('stain',p.x+.55*Math.cos(a+3.6),p.z+.55*Math.sin(a+3.6),Math.cos(a),Math.sin(a),seed)
      continue
    }
    const yaw=tile.props.find(q=>q[1]===p.x&&q[3]===p.z)?.[4]??0,c=Math.cos(yaw),s=Math.sin(yaw)
    const road=kerb(tile,p.x,p.z,[{x:-s,z:c},{x:s,z:-c},{x:c,z:s},{x:-c,z:-s}])
    if(p.kind==='light'&&roll(1)<.5){
      const a=roll(2)*Math.PI*2
      out.push({kind:'notes',x:p.x,y:foot.y+(roll(3)-.5)*.16,z:p.z,tx:Math.cos(a),tz:Math.sin(a),seed})
    }
    if(!road)continue
    const away={x:-road.u,z:-road.v}
    if(roll(4)<.2)put('bike',p.x+away.x*.35,p.z+away.z*.35,away.z,-away.x,away,seed,p)
    else if(roll(4)<.4){
      const side=roll(5)<.5?-1:1,kind=roll(6)<.25?'fallen':'scooter'
      const turn=(roll(7)-.5)*(kind==='fallen'?1.6:.8),tc=Math.cos(turn),ts=Math.sin(turn)
      const along=side*(.95+roll(8)*.7),back=.12+roll(9)*.25
      put(kind,p.x-away.z*along+away.x*back,p.z+away.x*along+away.z*back,away.z*tc+away.x*ts,-away.x*tc+away.z*ts,away,seed)
    }
  }
  // People stand at a stop for minutes, and it shows.
  const waiting=new Set([...paving,PLATFORM])
  for(const {origin:p,sign} of near){
    yield
    const width=sign.width??3.8
    for(let i=-7;i<=7;i++){
      const seed=hash(p.x,p.z,i),along=i*1.9+chance(seed,1),across=(chance(seed,2)*2-1)*(width+.6)
      const x=p.x+p.tx*along-p.tz*across,z=p.z+p.tz*along+p.tx*across
      const a=chance(seed,3)*Math.PI*2,kind=chance(seed,4)
      if(inside(x,z))mark(kind<.7?'gum':kind<.9?'stain':'scraps',x,z,Math.cos(a),Math.sin(a),seed,waiting)
    }
  }
  for(const {wall:[x,z,a,b],entries} of walks){
    yield
    const l=Math.hypot(a-x,b-z),tx=(a-x)/l,tz=(b-z)/l
    for(const e of entries){
      const seed=hash(x+tx*e,z+tz*e),on=1.2+chance(seed,1)*1.1,u=e+chance(seed,2)*2-1
      const px=x+tx*u-tz*on,pz=z+tz*u+tx*on,turn=chance(seed,3)*Math.PI*2
      if(chance(seed,4)<.6)mark(chance(seed,5)<.75?'gum':'stain',px,pz,Math.cos(turn),Math.sin(turn),seed)
    }
  }
  // What only the winter needs comes last, so that it moves nothing else. A stick at the edge shows the plough where the kerb is.
  for(const p of anchors){
    if(p.kind!=='light'&&p.kind!=='sign')continue
    yield
    const yaw=tile.props.find(q=>q[1]===p.x&&q[3]===p.z)?.[4]??0,c=Math.cos(yaw),s=Math.sin(yaw),seed=hash(p.x,p.z,5)
    const road=kerb(tile,p.x,p.z,[{x:-s,z:c},{x:s,z:-c},{x:c,z:s},{x:-c,z:-s}])
    if(!road||chance(seed,1)<.35)continue
    for(const side of [-1,1]){
      const along=side*(2.6+chance(seed,2+side)*1.6),x=p.x-road.v*along+road.u*(road.r-.3),z=p.z+road.u*along+road.v*(road.r-.3),y=localSurface(tile,p.x,p.z).y
      if(passable(x,z,y)&&clear(x,y,z)&&!crossings.some(q=>Math.hypot(q.x-x,q.z-z)<q.r+.4)&&!standing.some(q=>Math.hypot(q.x-x,q.z-z)<q.r+.2)&&!near.some(({origin:q})=>Math.hypot(q.x-x,q.z-z)<26))
        out.push({kind:'pole',x,y:localSurface(tile,x,z).y,z,tx:-road.v,tz:road.u,seed})
    }
  }
  for(const {wall:[x,z,a,b],entries} of walks){
    const l=Math.hypot(a-x,b-z),tx=(a-x)/l,tz=(b-z)/l
    for(const e of entries){
      const seed=hash(x+tx*e,z+tz*e,9)
      if(chance(seed,1)>.09)continue
      search:for(const from of [.36,.6])for(const u of [e+1.25,e-1.25,e+1.8,e-1.8,e+2.4,e-2.4])
        if(u>.4&&u<l-.4&&put('sledge',x+tx*u-tz*from,z+tz*u+tx*from,tx,tz,{x:-tz,z:tx},seed,undefined,true))break search
    }
  }
  return out
}
