import {cellKey,type Ground,type Tile} from '../../town/ground/spatial.js'

/** Ends of a walking route segment: x, z, x, z. */
export type Way=readonly [number,number,number,number]
/** Walking routes within reach of a point, or nothing until they have loaded. */
export type Ways=(x:number,z:number,reach:number)=>readonly Way[]|null|undefined
export interface Spot {x:number;y:number;z:number}
export type Land=Pick<Ground,'surface'>&{tiles?:{get(key:string):(Pick<Tile,'x'|'z'|'plants'|'props'>&Partial<Pick<Tile,'buildings'|'ground'>>)|undefined}}

// A stage faces positive z, with room for the kites and five rows of dancers.
export const plot={side:7,back:6,front:7} as const
export const reach=36
const step=2,level=.6
const spots:[number,number][]=[]
for(let x=-reach;x<=reach;x+=step)for(let z=-reach;z<=reach;z+=step)if(x*x+z*z<=reach*reach)spots.push([x,z])
spots.sort((a,b)=>a[0]**2+a[1]**2-b[0]**2-b[1]**2)

/** How far a tree or bush keeps the plot from its trunk. Grass and flowers may stay. */
export const crown=(height:number)=>height<.75?0:Math.min(3,.5+height*.2)
// A utility cover sits in the paving. A raised cover or a post still takes space.
export function flushCover([kind,x,y,z]:Tile['props'][number],height:(x:number,z:number)=>number){
  return kind==='cover'&&Math.abs(y-height(x,z))<=.03
}

/** Whether a segment enters the plot, with a metre to pass. */
export function crosses([ax,az,bx,bz]:Way,x:number,z:number,room=1){
  let from=0,to=1
  for(const [a,b,lo,hi] of [[ax,bx,x-plot.side-room,x+plot.side+room],[az,bz,z-plot.back-room,z+plot.front+room]]){
    if(a===b){if(a<lo||a>hi)return false;continue}
    const p=(lo-a)/(b-a),q=(hi-a)/(b-a)
    from=Math.max(from,Math.min(p,q));to=Math.min(to,Math.max(p,q))
  }
  return from<=to
}

/**
 * The nearest level meadow around a lawn with room for a whole event, clear of
 * trees, street furniture and walking routes. Water, roads, rails and buildings
 * are never open meadow. Null when there is none. Yields while the ground or the
 * routes are still loading, and between small batches of ground to keep a frame short.
 */
export function* clearing(ground:Land,ways:Ways,x:number,z:number):Generator<undefined,Spot|null,undefined>{
  const far=reach+Math.max(plot.side,plot.back,plot.front)+3
  const corners=[-far,far].flatMap(i=>[-far,far].map(k=>[x+i,z+k] as const))
  while(corners.some(([u,v])=>ground.surface(u,v).missing))yield
  let routes=ways(x,z,far)
  while(!routes){yield;routes=ways(x,z,far)}
  const things:[number,number,number][]=[]
  for(const key of new Set(corners.map(([u,v])=>cellKey(u,v)))){
    const tile=ground.tiles?.get(key)
    for(const [u,,v,height] of tile?.plants??[]){
      const r=crown(height)
      if(r&&Math.abs(u-x)<far&&Math.abs(v-z)<far)things.push([u,v,r])
    }
    for(const prop of tile?.props??[]){
      const [,u,,v]=prop
      if(Math.abs(u-x)<far&&Math.abs(v-z)<far&&!flushCover(prop,(a,b)=>ground.surface(a,b).y))things.push([u,v,1])
    }
  }
  const heights=new Map<number,number>()
  const height=(i:number,k:number)=>{
    const key=i*1024+k
    let y=heights.get(key)
    if(y===undefined){
      const p=ground.surface(x+i,z+k)
      heights.set(key,y=p.blocked||p.kind!=='meadow'?NaN:p.y)
    }
    return y
  }
  let batch=0
  spot:for(const [i,k] of spots){
    if(heights.size-batch>400){batch=heights.size;yield}
    const px=x+i,pz=z+k,y=height(i,k)
    if(Number.isNaN(y))continue
    if(things.some(([u,v,r])=>Math.abs(u-px)<plot.side+r&&v-pz>-plot.back-r&&v-pz<plot.front+r))continue
    if(routes.some((way:Way)=>crosses(way,px,pz)))continue
    for(let a=-plot.side;a<=plot.side;a++)for(let b=-plot.back;b<=plot.front;b++)
      if(!(Math.abs(height(i+a,k+b)-y)<=level))continue spot
    return {x:px,y,z:pz}
  }
  return null
}
