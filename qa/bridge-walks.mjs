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

// Keep the centre trace and mirror samples across the usable width. Never
// push a player's centre into a parapet just to inspect the full strip.
export function lateralSamples(left,right,radius){
  const centre=(left+right)/2
  const usable=(right-left)/2-radius-.03
  if(usable<=0)return [centre]
  const n=Math.ceil(usable/.65)
  return Array.from({length:2*n+1},(_,i)=>centre+usable*(i-n)/n)
}

export async function audit(web,{width=false}={}){
  const load=name=>import(pathToFileURL(resolve(web,name)))
  const [{Ground,hydrate},{fitBridges},{frame},{length,profile,section},{radius}]=await Promise.all([
    load('core/spatial.js'),load('bridges/fit.js'),load('bridges/frame.js'),load('bridges/profile.js'),load('core/walls.js')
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
      const centre=(lane.a+lane.b)/2
      const offsets=width?lateralSamples(lane.a,lane.b,radius):[centre]
      for(const lateral of offsets){
        const deck=section(bridge,s,lateral)
        const [x,y,z]=inner(lateral,deck.y)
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
        if(result.status==='deck-not-walkable'&&deck.blocked&&ground.surface(x,z,y).object===bridge){
          // The source bridge profile marks parapet, pier or bench setback.
          result.status='profile-exclusion'
        }
        results.push({bridge:bridge.name,way:bridge.way,end,lane:lane.kind,centre,lateral,start,finish,...result})
      }
    }
  }
  return results
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const args=process.argv.slice(2)
  const results=await audit(args.find(x=>!x.startsWith('--'))??'web',{width:args.includes('--width')})
  console.log(JSON.stringify({results},null,2))
}
