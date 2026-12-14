import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {landingWalk} from './bridge-walks.mjs'

const way='w637973481'
// Two walk edges outside the roadway, and the separated cycle strip on the
// west side. Keep the fixture narrow rather than treating tram/road space as
// a pedestrian lane.
const bands=[['west walk',[-7.8,-7.15,-6.5]],['west cycle',[-4.8,-4.15,-3.5]],['east walk',[6.5,7.15,7.8]]]

export function compareDeck(rendered,physical,owner,limit=.04){
  if(physical.object!==owner)return {status:'different-level'}
  if(!rendered)return {status:'unrendered-deck'}
  const difference=physical.y-rendered.y
  return {status:Math.abs(difference)>limit?'height-disagreement':'matched',difference}
}

export function spanWalk(ground,start,end,owner){
  const first=ground.surface(start.x,start.z,start.y)
  if(first.object!==owner||first.blocked)return {status:'start-blocked',at:start}
  const p={x:first.x,y:first.y,z:first.z}
  const dx=end.x-start.x,dz=end.z-start.z
  const n=Math.ceil(Math.hypot(dx,dz)/.15)
  for(let i=1;i<=n;i++){
    const x=start.x+dx*i/n,z=start.z+dz*i/n
    const next=ground.surface(x,z,p.y)
    if(next.object!==owner||!ground.move(p,x-p.x,z-p.z))
      return {status:next.object===owner?'blocked':'different-level',at:{x,y:next.y,z}}
  }
  return {status:'connected'}
}

export async function audit(web){
  const read=name=>JSON.parse(readFileSync(resolve(web,'city',name+'.json')))
  const packed=name=>JSON.parse(gunzipSync(readFileSync(resolve(web,'city',name+'.rc'))))
  const load=name=>import(pathToFileURL(resolve(web,name)))
  const [{Ground,hydrate},{section},{indexMesh}]=await Promise.all([
    load('core/spatial.js'),load('bridges/profile.js'),load('core/triangles.js')
  ])
  const meta=read('city'),paths=packed('paths')
  const crossing=paths.crossings.find(c=>c.way===way)
  if(!crossing?.faces?.length)throw new Error('Missing packed Junonkatu face fixture')
  const ground=new Ground(meta,paths,section)
  const rendered=indexMesh(crossing)
  const [x,z,tx,tz,len,y0,y1,rise]=crossing.axis
  function pose(s,q){
    const t=Math.max(0,Math.min(1,s/len))
    return {x:x+tx*s-tz*q,z:z+tz*s+tx*q,y:y0+(y1-y0)*t+4*t*(1-t)*rise}
  }
  function ensure({x,z}){
    for(const dx of [-.6,0,.6])for(const dz of [-.6,0,.6]){
      const key=Math.floor((x+dx)/meta.tileSize)+'_'+Math.floor((z+dz)/meta.tileSize)
      if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(packed('tiles/'+key)))
    }
  }

  const results=[]
  for(const [band,offsets] of bands)for(const lateral of offsets){
    const counts={},first={},lower={checked:0,wrongDeck:0}
    let worst=0
    const n=Math.ceil((len-2)/.15)
    for(let i=0;i<=n;i++){
      const s=1+(len-2)*i/n,p=pose(s,lateral)
      ensure(p)
      const physical=ground.surface(p.x,p.z,p.y),visible=rendered(p.x,p.z,p.y)
      const {status,difference}=compareDeck(visible,physical,crossing)
      counts[status]=(counts[status]??0)+1
      if(status!=='matched'&&!first[status])first[status]={...p,s,physical:physical.y,visible:visible?.y}
      if(difference!==undefined)worst=Math.max(worst,Math.abs(difference))
      const lagoon=ground.surface(p.x,p.z,p.y-2.25)
      lower.checked++
      if(lagoon.object===crossing)lower.wrongDeck++
    }
    const landings=[0,1].map(end=>{
      const start=pose(end?len-1:1,lateral),finish=pose(end?len+3:-3,lateral)
      for(let i=0;i<=8;i++)ensure(pose((end?len-1:1)+(end?1:-1)*i*.5,lateral))
      return {end,...landingWalk(ground,start,finish,crossing)}
    })
    const mid=[pose(1,lateral),pose(len-1,lateral)]
    const spans=mid.map((start,i)=>spanWalk(ground,start,mid[1-i],crossing))
    results.push({band,lateral,counts,first,worst,lower,spans,landings})
  }
  return {way,results}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(JSON.stringify(await audit(process.argv[2]??'web'),null,2))
