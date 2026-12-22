// Is there room in the city for every staged street scene? Checks each one, then cuts
// its ground out of the city so that the test needs none: node qa/scene_places.mjs CITY
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {Box3,Group,InstancedMesh,Matrix4,Vector3} from 'three'
import {openCity} from './landings.mjs'
import {cellKey,contains} from '../web/town/ground/spatial.js'
import {crown} from '../web/life/encounters/clearing.js'
import {createSetPieces,landKinds,setPieceSites,type SetPieceSite} from '../web/life/encounters/setpieces.js'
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
}
export const out='tests/fixtures/scene-places.json'
/** Metres from the middle of a track to anything that stands beside it. */
const BESIDE=2.6
/** Everything above this height only has to miss the buildings. */
const HEAD=2.3,SLOPE=.2,EDGE=3
const letters=[...landKinds,'water']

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
    const at={hour:((gate.fromHour??11)+1)%24,season:gate.seasons?.[0]??'summer',weather:gate.weather?.[0]??'clear',wind:1}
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

type City=ReturnType<typeof openCity>
type Index=ReturnType<typeof pedestrianIndex>
const lines=new WeakMap<object,Map<string,[number,number][]>>()
/** Points of the tracks around a place, two metres apart. */
function near(routes:City['routes'],x:number,z:number){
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
/** Look at the ground of a scene at any place. */
export function cut({ground,routes}:City,index:Index,id:string,{high}:Space,place:Place):Patch{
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
    for(const [,u,,v] of t.props){const [a,b]=own(u,v);if(inside(a,b))things.push([round(a),round(b),.5])}
  }
  const ways=index.ways(x,z,reach).map(([a,b,p,q]):[number,number,number,number]=>{const [i,k]=own(a,b),[m,n]=own(p,q);return [round(i),round(k),round(m),round(n)]})
    .filter(([a,b,p,q])=>Math.max(a,p)>from[0]&&Math.min(a,p)<from[0]+size[0]&&Math.max(b,q)>from[1]&&Math.min(b,q)<from[1]+size[1])
  const rails:Patch['rails']=[]
  for(const [u,v] of near(routes,x,z)){const [a,b]=own(u,v);if(inside(a,b))rails.push([round(a),round(b)])}
  return {id,x,y,z,yaw,from,size,kinds,heights,things,ways,rails}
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
export function openIndex(folder:string){
  const index=pedestrianIndex()
  index.append((JSON.parse(gunzipSync(readFileSync(resolve(folder,'walkers.rc'))).toString()) as {loops:Parameters<Index['append']>[0]}).loops)
  return index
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
  if(bad){console.log(`${bad} scenes have no room. The fixture stays as it was.`);process.exitCode=1}
  else writeFileSync(out,`[\n${patches.map(p=>JSON.stringify(p)).join(',\n')}\n]\n`)
}
