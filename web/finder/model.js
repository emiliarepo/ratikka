import {numberFor,stopPoint} from '../core/session.js'
import {cellKey,Ground,hydrate} from '../core/spatial.js'
import {file} from '../core/files.js'

export const fold=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()

// One row per boarding direction. Only compiled routes provide running positions.
export function catalogue({network,routes,meta}){
  const cells=new Set(meta.cells),directions=[]
  for(const [key,r] of Object.entries(network.routes)){
    const route=routes[key],last=r.stops.at(-1)
    const dir={key,line:r.line,destination:route?.destination||r.headsign,ride:!!route}
    dir.alias=fold([dir.destination,route?.destinationSV,r.headsign_sv,last[1],last[4]].join(' '))
    dir.stops=(route?.stops||r.stops.map(([code,name,x,z,name_sv])=>({code,name,x,z,name_sv})))
      .map(({code,name,x,z,name_sv,platform},index)=>({
        dir,index,code,name,x,z,name_sv,platform,covered:cells.has(cellKey(x,z)),
        alias:fold([name,name_sv].join(' '))
      }))
    directions.push(dir)
  }
  return directions.sort((a,b)=>a.line.localeCompare(b.line,'fi',{numeric:true}))
}

export function vehicles(directions,g){
  const out=[]
  for(const entry of g.traffic){
    const dir=directions.find(d=>d.key===entry.key)
    if(!dir?.ride||entry.parked||entry.uid===g.controlled||entry.active===false)continue
    const route=g.routes[entry.key],{x,z}=route.pose(entry.s)
    const stop=dir.stops[entry.stop>=0?entry.stop:route.next(entry.s)]
    const number=entry.number??numberFor(entry)
    out.push({dir,entry,x,z,number,stop,alias:fold((entry.stock==='valmet'?'tram valmet ':'tram artic ')+number+' '+stop.alias)})
  }
  return out
}

export function search(rows,query,filter,pose){
  const words=fold(query).replace(/\b([a-z])\s+(?=\d{2,4}\b)/g,'$1').split(/\s+/).filter(Boolean)
  const result=[],platforms=new Map()
  for(const row of rows){
    const {dir,alias,code,entry}=row
    if(filter&&dir.key!==filter)continue
    const line=fold(dir.line),id=fold(code)
    const matches=words.every(w=>{
      if(w===line||entry&&(w==='#'+row.number||w===String(row.number)))return true
      if(/^\d{1,2}[a-z]?$/.test(w))return !entry&&w.startsWith('0')&&id.slice(1).startsWith(w)
      if(/^\d+$/.test(w))return id.slice(1).startsWith(w)||String(row.number)===w
      return id.startsWith(w)||alias.includes(w)||dir.alias.includes(w)
    })
    if(!matches)continue
    const direct=!entry&&words.some(w=>w===id||fold(row.name).startsWith(w)||fold(row.name_sv).startsWith(w))
    const rank=direct?-1:entry?0:1
    const match={row,rank,d:Math.hypot(row.x-pose.x,row.z-pose.z)}
    if(entry)result.push(match)
    else if(!platforms.has(code)||dir.ride&&!platforms.get(code).row.dir.ride)platforms.set(code,match)
  }
  return result.concat([...platforms.values()]).sort((a,b)=>a.rank-b.rank||a.d-b.d).map(r=>r.row)
}

// Validate without evicting scenery under the current player or mutating the session.
export async function landing(row,g,read=async key=>hydrate(await file('tiles/'+key+'.rc'))){
  const route=g.routes[row.dir?.key]
  const p=route?stopPoint(route,row.index):row
  const key=cellKey(p.x,p.z),ground=g.ground
  if(!ground.keys.has(key))return null
  const tile=ground.tiles.get(key)??await read(key)
  const probe=new Ground(ground.meta,{bridges:[],platforms:[]},ground.levels.section)
  probe.levels=ground.levels
  probe.tiles.set(key,tile)
  const origin=probe.surface(p.x,p.z)
  if(origin.kind==='water')return null
  // Prefer a nearby footway over the road or track centre in HSL stop coordinates.
  let fallback
  for(let i=0;i<8*18**2;i++){
    const a=2.39996323*i,r=Math.sqrt(i/8),x=p.x+r*Math.cos(a),z=p.z+r*Math.sin(a)
    if(cellKey(x,z)!==key)continue
    const s=probe.surface(x,z)
    if(s.blocked||!Number.isFinite(s.y)||['tracks','track','ballast','water'].includes(s.kind))continue
    if(![[.38,0],[-.38,0],[0,.38],[0,-.38]].every(([dx,dz])=>probe.move({x,y:s.y,z},dx,dz)))continue
    const spot={x,z,bearing:p.bearing??Math.atan2(p.x-x,z-p.z)}
    if(!['asphalt','cycle','roadsetts','crossing'].includes(s.kind))return spot
    fallback??=spot
  }
  return fallback??null
}

export function rideOptions(g,{entry}){
  const live=g.traffic.find(t=>!t.parked&&t.active!==false&&t.key===entry.key&&
    t.run.uid===entry.run.uid&&t.offset===entry.offset&&t.uid===entry.uid)
  if(!live||g.table.byId.get(live.run.uid)!==live.run)return null
  return {mode:'ride',key:live.key,time:g.clock,s:live.s,rideId:live.run.uid,
    ...(live.stock==='valmet'?{stock:live.stock,number:live.number}:{}),
    offset:live.offset,meters:g.meters,seat:g.seat}
}
