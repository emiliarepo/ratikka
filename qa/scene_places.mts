// Is there room in the city for every staged street scene? Checks each one, then cuts
// its ground out of the city so that the test needs none: node qa/scene_places.mjs CITY
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {Box3,Group,InstancedMesh,Matrix4,Vector3} from 'three'
import {openCity} from './landings.mjs'
import {SIZE,cellKey,contains} from '../web/town/ground/spatial.js'
import {crown,flushCover} from '../web/life/encounters/clearing.js'
import {createSetPieces,landKinds,setPieceSites,type SetPieceSite} from '../web/life/encounters/setpieces.js'
import {audience,luxSites,regionalLights} from '../web/life/encounters/lux.js'
import {watchers} from '../web/life/encounters/winter.js'
import {readBarriers} from '../web/town/streets/roads/record.js'
import {PORTAL,readEnclosures} from '../web/town/streets/fences/record.js'
import {batches} from '../web/life/people/kit.js'
import {pedestrianIndex} from '../web/life/walkers/index.js'

/** West, east, north and south edges in the frame of a scene. */
export type Room=[number,number,number,number]
export interface Space {low:Room;high:Room}
export type Place=Pick<SetPieceSite,'x'|'y'|'z'|'yaw'>
/** The ground of one scene in its own frame, one sample for each metre. */
export interface Patch extends Place {
  id:string;from:[number,number];size:[number,number];kinds:string;heights:number[]
  things:[number,number,number][];ways:[number,number,number,number][];rails:[number,number][]
  /** Fences and guard rails: two ends and the height. */
  fences?:[number,number,number,number,number][]
}
export const out='tests/fixtures/scene-places.json'
/** Metres from the middle of a track to anything that stands beside it. */
const BESIDE=2.6
/** Everything above this height only has to miss the buildings. */
const HEAD=2.3,SLOPE=.2,EDGE=3
const letters=[...landKinds,'water']
/** Everything with a standing audience. A walker looks on from behind it, or a window from close by. */
export const shows=[...luxSites,...regionalLights,...watchers]
const EYES=1.6,BEHIND=7
/** A weather in which a scene plays. An umbrella needs rain. */
export const weatherFor=({weather,dry}:SetPieceSite['gate'])=>weather?.[0]??(dry===false?'rain':'clear')

export function spaces(){
  const group=new Group(),pool=batches(group),m=new Matrix4(),box=new Box3(),v=new Vector3()
  const cast:{x:number;z:number}[]=[]
  type People=Parameters<typeof createSetPieces>[1]
  const people:People={draw(member){cast.push(member);return}}
  const update=createSetPieces(pool.part,people),found=new Map<string,Space>()
  for(const site of setPieceSites){
    const {gate}=site,low:Room=[0,0,0,0],high:Room=[0,0,0,0],c=Math.cos(site.yaw),s=Math.sin(site.yaw)
    const add=(room:Room,x:number,z:number,r=0)=>{
      const u=(x-site.x)*c-(z-site.z)*s,w=(x-site.x)*s+(z-site.z)*c
      room[0]=Math.min(room[0],u-r);room[1]=Math.max(room[1],u+r)
      room[2]=Math.min(room[2],w-r);room[3]=Math.max(room[3],w+r)
    }
    const at={hour:((gate.fromHour??11)+1)%24,season:gate.seasons?.[0]??'summer',weather:weatherFor(gate),wind:1}
    const ground={surface:(x:number,z:number)=>({x,y:site.y,z,kind:'pavement',blocked:false,tile:''})}
    for(let t=0;t<site.timeline.duration;t+=.25){
      pool.reset();cast.length=0
      update(site,ground,at,t,p=>p.x!==site.x||p.z!==site.z)
      pool.flush()
      for(const p of cast)for(const room of [low,high])add(room,p.x,p.z,.45)
      for(const mesh of group.children)if(mesh instanceof InstancedMesh&&mesh.visible){
        if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,m)
          const own=mesh.geometry.boundingBox!,corners=[0,1,2,3,4,5,6,7].map(n=>
            v.set(n&1?own.max.x:own.min.x,n&2?own.max.y:own.min.y,n&4?own.max.z:own.min.z).applyMatrix4(m).clone())
          box.setFromPoints(corners)
          for(const q of corners){add(high,q.x,q.z);if(box.min.y<site.y+HEAD)add(low,q.x,q.z)}
        }
      }
    }
    found.set(site.id,{low,high})
  }
  pool.dispose()
  return found
}

type City=Pick<ReturnType<typeof openCity>,'ground'|'routes'>
type Index=ReturnType<typeof pedestrianIndex>
const lines=new WeakMap<object,Map<string,[number,number][]>>()
/** Points of the tracks around a place, two metres apart. */
export function near(routes:City['routes'],x:number,z:number){
  let cells=lines.get(routes)
  if(!cells){
    lines.set(routes,cells=new Map())
    for(const route of Object.values(routes))for(let s=0;s<route.length;s+=2){
      const p=route.pose(s),key=cellKey(p.x,p.z),list=cells.get(key)
      if(list)list.push([p.x,p.z])
      else cells.set(key,[[p.x,p.z]])
    }
  }
  const at=cells
  return [...new Set([-50,50].flatMap(i=>[-50,50].map(k=>cellKey(x+i,z+k))))].flatMap(key=>at.get(key)??[])
}
type Fence=readonly [x:number,z:number,u:number,v:number,height:number]
/** Look at the ground of a scene at any place. */
export function cut({ground,routes}:City,index:Index,id:string,{high}:Space,place:Place,barriers:readonly Fence[]=[]):Patch{
  const {x,y,z,yaw}=place,c=Math.cos(yaw),s=Math.sin(yaw)
  const from:[number,number]=[Math.floor(high[0])-EDGE,Math.floor(high[2])-EDGE],size:[number,number]=[Math.ceil(high[1])+EDGE-from[0]+1,Math.ceil(high[3])+EDGE-from[1]+1]
  const own=(u:number,v:number)=>[(u-x)*c-(v-z)*s,(u-x)*s+(v-z)*c] as const,round=(n:number)=>Math.round(n*100)/100
  const reach=Math.hypot(Math.max(-from[0],from[0]+size[0]),Math.max(-from[1],from[1]+size[1]))
  const tiles=[...new Set([-reach,reach].flatMap(i=>[-reach,reach].map(k=>cellKey(x+i,z+k))))].flatMap(key=>ground.tiles.get(key)??[])
  let kinds=''
  const heights:number[]=[]
  for(let k=0;k<size[1];k++)for(let i=0;i<size[0];i++){
    const a=from[0]+i,b=from[1]+k,u=x+a*c+b*s,v=z-a*s+b*c,p=ground.surface(u,v,y+.5)
    const house=tiles.some(t=>t.buildings.some(o=>o.rings.some(r=>contains(u,v,r[0]))))
    const n=letters.indexOf(p.kind)
    kinds+=house?'#':p.kind==='water'?'~':p.blocked||p.missing||n<0?'!':String.fromCharCode(97+n)
    heights.push(p.kind==='water'?0:Math.round((p.y-y)*100))
  }
  const inside=(u:number,v:number)=>u>from[0]&&v>from[1]&&u<from[0]+size[0]&&v<from[1]+size[1]
  const things:Patch['things']=[]
  for(const t of tiles){
    for(const [u,,v,h] of t.plants){const [a,b]=own(u,v),r=crown(h);if(r&&inside(a,b))things.push([round(a),round(b),round(Math.min(r,1.5))])}
    for(const prop of t.props){
      const [,u,,v]=prop,[a,b]=own(u,v)
      if(inside(a,b)&&!flushCover(prop,(i,k)=>ground.surface(i,k).y))things.push([round(a),round(b),.5])
    }
  }
  const ways=index.ways(x,z,reach).map(([a,b,p,q]):[number,number,number,number]=>{const [i,k]=own(a,b),[m,n]=own(p,q);return [round(i),round(k),round(m),round(n)]})
    .filter(([a,b,p,q])=>Math.max(a,p)>from[0]&&Math.min(a,p)<from[0]+size[0]&&Math.max(b,q)>from[1]&&Math.min(b,q)<from[1]+size[1])
  const rails:Patch['rails']=[]
  for(const [u,v] of near(routes,x,z)){const [a,b]=own(u,v);if(inside(a,b))rails.push([round(a),round(b)])}
  const fences:Patch['fences']=barriers.map(([a,b,p,q,h]):[number,number,number,number,number]=>{const [i,k]=own(a,b),[m,n]=own(p,q);return [round(i),round(k),round(m),round(n),h]})
    .filter(([a,b,p,q])=>Math.max(a,p)>from[0]&&Math.min(a,p)<from[0]+size[0]&&Math.max(b,q)>from[1]&&Math.min(b,q)<from[1]+size[1])
  return {id,x,y,z,yaw,from,size,kinds,heights,things,ways,rails,...(fences.length?{fences}:{})}
}
/** What is wrong with a place, or nothing. */
export function faults({low,high}:Space,water:boolean,{from,size,kinds,heights,things,ways,rails}:Patch):string[]{
  const found=new Set<string>()
  for(let k=0;k<size[1];k++)for(let i=0;i<size[0];i++){
    const u=from[0]+i,v=from[1]+k,n=k*size[0]+i,kind=kinds[n]
    const within=(r:Room,edge:number)=>u>=r[0]-edge&&u<=r[1]+edge&&v>=r[2]-edge&&v<=r[3]+edge
    if(within(high,.5)&&kind==='#')found.add('a building')
    if(!within(low,.5))continue
    if(water){if(kind!=='~')found.add('land');continue}
    if(kind==='~')found.add('water')
    else if(kind==='!')found.add('ground that is not open')
    else if(within(low,0)&&Math.abs(heights[n])>SLOPE*100)found.add('ground that is higher or lower')
  }
  if(water)return [...found]
  if(things.some(([u,v,r])=>u>low[0]-r&&u<low[1]+r&&v>low[2]-r&&v<low[3]+r))found.add('a tree or street furniture')
  if(rails.some(([u,v])=>u>low[0]-BESIDE&&u<low[1]+BESIDE&&v>low[2]-BESIDE&&v<low[3]+BESIDE))found.add('a tram track')
  for(const [a,b,c,d] of ways)for(let n=0;n<=60;n++){
    const u=a+(c-a)*n/60,v=b+(d-b)*n/60
    if(u>low[0]&&u<low[1]&&v>low[2]&&v<low[3])found.add('a walking route')
  }
  return [...found]
}
/** The ground from a show to somebody who walks past behind its audience. */
export const view=(depth:number):Space=>({low:[-2,2,-1,depth+BEHIND],high:[-3,3,-1,depth+BEHIND]})
/** What is wrong with the audience of a show, or nothing. */
export function unseen(depth:number,{from,size,kinds,heights,things,ways,rails,fences=[],...place}:Patch):string[]{
  const found=new Set<string>(),people:{u:number;v:number;y:number}[]=[]
  const at=(u:number,v:number)=>{
    const a=Math.max(0,Math.min(size[0]-1.001,u-from[0])),b=Math.max(0,Math.min(size[1]-1.001,v-from[1])),i=Math.floor(a),k=Math.floor(b),n=k*size[0]+i
    const h=heights,s=a-i,t=b-k
    return {y:((h[n]*(1-s)+h[n+1]*s)*(1-t)+(h[n+size[0]]*(1-s)+h[n+size[0]+1]*s)*t)/100,kind:kinds[Math.round(b)*size[0]+Math.round(a)]}
  }
  const c=Math.cos(place.yaw),s=Math.sin(place.yaw)
  audience(place,depth,{surface(x,z){
    const u=(x-place.x)*c-(z-place.z)*s,v=(x-place.x)*s+(z-place.z)*c,p=at(u,v),n=p.kind.charCodeAt(0)-97
    return {x,z,y:place.y+p.y,kind:letters[n]??'',blocked:!letters[n],tile:''}
  }},a=>people.push({u:(a.x-place.x)*c-(a.z-place.z)*s,v:(a.x-place.x)*s+(a.z-place.z)*c,y:a.y-place.y}),0)
  if(people.length<3)found.add('somebody without open ground')
  const eye={u:0,v:depth+BEHIND,y:at(0,depth+BEHIND).y+EYES}
  for(const {u,v,y} of people){
    if(things.some(([a,b])=>Math.hypot(a-u,b-v)<.6))found.add('a tree or street furniture')
    if(rails.some(([a,b])=>Math.hypot(a-u,b-v)<BESIDE))found.add('a tram track')
    for(const [a,b,p,q] of ways)for(let n=0;n<=60;n++)if(Math.hypot(a+(p-a)*n/60-u,b+(q-b)*n/60-v)<.6)found.add('a walking route')
    // From the walker's eyes to the shoes.
    for(let n=1;n<40;n++){
      const t=n/40,p=eye.u+(u-eye.u)*t,q=eye.v+(v-eye.v)*t
      if(at(p,q).y>eye.y+(y+.1-eye.y)*t)found.add('ground that hides their feet')
    }
    for(const [a,b,p,q,h] of fences){
      const du=u-eye.u,dv=v-eye.v,e=p-a,f=q-b,cross=du*f-dv*e
      if(!cross)continue
      const t=((a-eye.u)*f-(b-eye.v)*e)/cross,n=((a-eye.u)*dv-(b-eye.v)*du)/cross
      if(t>0&&t<1&&n>=0&&n<=1&&at(eye.u+du*t,eye.v+dv*t).y+h>eye.y+(y+.1-eye.y)*t)found.add('a fence that hides their feet')
    }
  }
  return [...found]
}
export function openIndex(folder:string){
  const index=pedestrianIndex()
  index.append((JSON.parse(gunzipSync(readFileSync(resolve(folder,'walkers.rc'))).toString()) as {loops:Parameters<Index['append']>[0]}).loops)
  return index
}

/** The guard rails, fences and garden walls of the tiles around a place. */
export function fencesNear(folder:string,x:number,z:number):Fence[]{
  return [...new Set([-20,20].flatMap(i=>[-20,20].map(k=>cellKey(x+i,z+k))))].flatMap(key=>{
    const file=resolve(folder,'tiles',key+'.rc')
    if(!existsSync(file))return []
    const tile=JSON.parse(gunzipSync(readFileSync(file)).toString()) as {i:number;k:number;barriers?:unknown;enclosures?:unknown},west=tile.i*SIZE,north=tile.k*SIZE
    return [
      ...readBarriers(tile.barriers).map(({points,height})=>({height,points:points.map(([u,v])=>[west+u,north+v])})),
      // The first kind is drawn in the next tile, and a gate stands open.
      ...readEnclosures({x:west,z:north,enclosures:tile.enclosures}).filter(({kind})=>kind&&kind!==PORTAL)
    ].flatMap(({points,height})=>points.slice(1).map(([u,v],n):Fence=>[points[n][0],points[n][1],u,v,height]))
  })
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const folder=process.argv[2]
  if(!folder)throw Error('Usage: node qa/scene_places.mjs CITY')
  const city=openCity(folder),index=openIndex(folder),room=spaces()
  let bad=0
  const patches=setPieceSites.map(site=>{
    city.around(site.x,site.z)
    const space=room.get(site.id)!,patch=cut(city,index,site.id,space,site),wrong=faults(space,!!site.water,patch)
    if(wrong.length)bad++
    console.log(wrong.length?'FAIL':'ok  ',site.id,wrong.join(', '))
    return patch
  })
  for(const show of shows){
    city.around(show.x,show.z)
    const patch=cut(city,index,show.name,view(show.depth),show,fencesNear(folder,show.x,show.z)),wrong=unseen(show.depth,patch)
    if(wrong.length)bad++
    console.log(wrong.length?'FAIL':'ok  ',show.name,wrong.join(', '))
    patches.push(patch)
  }
  if(bad){console.log(`${bad} scenes have no room. The fixture stays as it was.`);process.exitCode=1}
  else writeFileSync(out,`[\n${patches.map(p=>JSON.stringify(p)).join(',\n')}\n]\n`)
}
