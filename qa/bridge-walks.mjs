import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const road = /asphalt|pavement|concrete|setts|paved|crossing|stairs|platform|^walk$|^cycle$|^bridge$/
const at=(inset,d,x,y,z,tx,tz)=>({x:x+tx*d*inset,y,z:z+tz*d*inset})
function summarize(s){
  const {x,z,kind,y,blocked,tile,source}=s
  return {x,z,kind,y,blocked,tile,source}
}

// Exercise the same movement gate a player crosses, without permitting a
// snap onto a separate deck, or counting the lower ground as the sidewalk.
export function landingWalk(ground,start,end,expectedDeck){
  const first=ground.surface(start.x,start.z,start.y)
  const last=ground.surface(end.x,end.z,start.y)
  const observed={from:summarize(first),to:summarize(last)}
  if(first.object!==expectedDeck||first.blocked)return {...observed,status:'deck-not-walkable'}
  const p={x:first.x,y:first.y,z:first.z}
  const dx=end.x-start.x,dz=end.z-start.z
  const steps=Math.ceil(Math.hypot(dx,dz)/.15)
  for(let i=1;i<=steps;i++){
    const x=start.x+dx*i/steps,z=start.z+dz*i/steps
    const next=ground.surface(x,z,p.y)
    if(next.kind==='water')return {...observed,firstBreak:summarize(next),status:'water-or-unpacked'}
    if(next.object&&next.object!==expectedDeck&&Math.abs(next.y-p.y)>.25)
      return {...observed,firstBreak:summarize(next),status:'other-level'}
    if(!ground.move(p,x-p.x,z-p.z))return {...observed,firstBreak:summarize(next),status:next.blocked?'blocked':'height-or-wall'}
  }
  if(last.object===expectedDeck)return {...observed,status:'never-left-deck'}
  p.x=end.x;p.z=end.z
  for(let i=1;i<=steps;i++){
    const x=end.x-dx*i/steps,z=end.z-dz*i/steps
    const next=ground.surface(x,z,p.y)
    if(!ground.move(p,x-p.x,z-p.z))return {...observed,firstBreak:summarize(next),status:'return-blocked'}
  }
  if(last.kind==='granite'||last.kind==='curb')return {...observed,status:'hard-material-transition'}
  if(!road.test(last.kind))return {...observed,status:'unmatched-material'}
  return {...observed,status:'connected'}
}

export async function audit(web){
  const load=name=>import(pathToFileURL(resolve(web,name)))
  const [{Ground,hydrate},{fitBridges},{frame},{length,profile,section}]=await Promise.all([
    load('core/spatial.js'),load('bridges/fit.js'),load('bridges/frame.js'),load('bridges/profile.js')
  ])
  const packed=name=>JSON.parse(gunzipSync(readFileSync(resolve(web,'city',name+'.rc'))))
  const meta=JSON.parse(readFileSync(resolve(web,'city/city.json')))
  const paths=packed('paths')
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const ground=new Ground(meta,paths,section)
  const tileSize=meta.tileSize
  const ensure=(x,z)=>{
    const key=Math.floor(x/tileSize)+'_'+Math.floor(z/tileSize)
    if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(packed('tiles/'+key)))
  }
  const results=[]
  for(const bridge of paths.bridges)for(const end of [0,1]){
    const len=length(bridge),distance=Math.min(1,len*.2)
    const s=end?len-distance:distance
    const inner=frame(bridge,s),edge=frame(bridge,end?len:0)
    for(const lane of profile(bridge,s).strips){
      if(lane.kind!=='walk'&&lane.kind!=='cycle')continue
      const lateral=(lane.a+lane.b)/2
      const [x,y,z]=inner(lateral,section(bridge,s,lateral).y)
      const [a,,b]=edge(lateral)
      const dx=a-x,dz=b-z,d=Math.hypot(dx,dz)
      if(!d)throw new Error('Degenerate bridge landing '+bridge.way)
      const start={x,y,z},finish=at(2.5,distance,a,y,b,dx/d,dz/d)
      for(let f=0;f<=1;f+=.05){
        const X=x+(finish.x-x)*f,Z=z+(finish.z-z)*f
        for(const ox of [-.6,0,.6])for(const oz of [-.6,0,.6])ensure(X+ox,Z+oz)
      }
      ensure(finish.x,finish.z)
      const result=landingWalk(ground,start,finish,bridge)
      results.push({bridge:bridge.name,way:bridge.way,end,lane:lane.kind,lateral,start,finish,...result})
    }
  }
  return results
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const results=await audit(process.argv[2]??'web')
  console.log(JSON.stringify({results},null,2))
}
