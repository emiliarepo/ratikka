import {mapColours} from './palette.js'
import type {Pose} from '../../core/route.js'
import type {ActiveRun} from '../../travel/service.js'
import type {MetroData,MetroDirection} from '../../travel/metro/data.js'
import type {accessPoints} from '../../stations/parts/entrances/index.js'
import type {Hit,StopNode,MetroHit} from './lettering.js'
import {checkRoutes,networkFrom,context as canvasContext,type XY,type Projection,type Span,type Location,type MapStop,type MapData,type MapRoute} from './data.js'
import {clamp} from '../../core/route.js'
import {atlas,coverage} from './atlas.js'
import {gestures,controls} from './input.js'
import {linePath,stroke,networkLayer,drawnLines,clean,badgeIndex,type DrawnLine} from './network.js'
import {lettering,dot} from './lettering.js'

type Approach=Readonly<ReturnType<typeof accessPoints>[number]&{physicalPortal?:{streetName?:string}}>
// Nearby landmarks in the surface atlas, keyed by entrance node, not exit letter.
const streets:Record<string,string>={
  n4050038154:'A Bloc · Otaniementie / Otnäsvägen',
  n4104851062:'Tietotie 4 / Datavägen 4',
  n4107557023:'Keilaniementori',
  n4107580282:'Keilaportti',
  n4107580278:'Keilasatama',
  n4107581091:'Keilaranta',
  n4107592801:'Sotkatie 11',
  n4169114696:'Gyldénintie 2a',
  n4709018766:'Lauttis · Kauppaneuvoksentie / Otavantie',
  n12045265830:'Helsinginkatu / Pengerkatu',
  n12045265841:'Helsinginkatu',
  n269301672:'Hämeentie / Helsinginkatu',
  n249348929:'Helsinginkatu / Hämeentie',
  n249348934:'Hämeentie',
  n733672112:'Ukko-Pekan porras / Ukko-Pekkas trappstig',
  n1110673069:'Hermannin rantatie (pohjoinen) / Hermanstads strandväg (norr)',
  n1721173720:'Hermannin rantatie (etelä) / Hermanstads strandväg (söder)',
  n2399857026:'Itämerenkatu / Itämerenkuja',n4734044267:'Itämerenkuja',
  n14258325022:'Fredrikinkatu',n256267084:'Narinkkatori',
  n189437356:'Asema-aukio',n1369465775:'Kaivopiha',
  n4435014124:'Vuorikatu',n2246154380:'Vilhonkatu',
  n6901808975:'Helmakuja · raised deck',
  n189412266:'Toinen linja',n189415882:'Siltasaarenkatu (Hakaniementori)'
}

// Passenger service starts and ends between alignment samples. Keep the
// approach and run-out tracks out of every presentation of the network.
export function passengerPath({points,stops}:MetroDirection){
  const first=stops[0].s,last=stops[stops.length-1].s
  let j=1
  const locations=stops.map(({s}):XY=>{
    while(j<points.length-1&&points[j][0]<s)j++
    const [a,x,,z]=points[j-1],[b,u,,v]=points[j],t=(s-a)/(b-a)
    return [x+(u-x)*t,z+(v-z)*t]
  })
  const path=[locations[0],...points.filter(([s])=>s>first&&s<last).map(([,x,,z]):XY=>[x,z]),locations[locations.length-1]]
  return {path,locations}
}

export function metroLayer(data:MetroData,points:readonly Approach[],contains:(x:number,z:number)=>boolean){
  const stations=new Map(data.stations.map(s=>[s.id,s]))
  const entrances=points.flatMap(({station,entrance,label,x,z,bearing,physicalPortal})=>{
    const stop=stations.get(station)
    if(!stop||(!physicalPortal&&!stop.entrances.some(e=>e.id===entrance))||!contains(x,z))return []
    const {fi,sv}=stop
    // Kaivopiha is a playable approach to Citycenter, not the actual B
    // door on Kaivokatu itself. Keep door identities separate from map copy.
    const towards=!physicalPortal&&station==='1000103'&&entrance==='n1369465775'
    const street=towards?'Kaivopiha / Brunnsgården':physicalPortal?.streetName??streets[entrance]??''
    const name='M '+fi+(towards?' · '+street+' · ↑ '+label:' '+label+(street?' · '+street:''))
    return [{station,entrance,label,towards,x,z,bearing,fi,sv,street,name}]
  })
  const directions=data.directions.concat(data.vuosaariDirections??[])
  const tracks=directions.map(d=>{
    const {path,locations}=passengerPath(d)
    const stops=d.stops.map(({code,station},i):MapStop&{covered:boolean;station:string}=>{
      const {fi:name,sv:name_sv}=stations.get(station)!,[x,z]=locations[i]
      return {code,name,name_sv,x,z,covered:contains(x,z),station}
    })
    return {path,stops,id:d.id}
  })
  const services=tracks.flatMap((track,i)=>{
    const d=directions[i]
    const lines=[...new Set(d.trips.map(t=>t.line))].sort()
    // Local corridors can have one-way relief trips. The picker needs a return direction.
    return lines.filter(line=>data.vuosaariDirections?line===(i<2?'M2':'M1'):!data.easternBranch||data.directions.every(dir=>dir.trips.some(t=>t.line===line))).map(line=>{
      // Westbound services terminating at Tapiola have no western boarding calls.
      const last=d.id===1?Math.max(...d.trips.filter(t=>t.line===line).map(t=>t.departures.length)):track.stops.length
      const stops=track.stops.slice(0,last)
      const path=last===track.stops.length?track.path:passengerPath({...d,stops:d.stops.slice(0,last)}).path
      const firstBoarding=d.id===0&&data.vuosaariDirections?
        stops.length-Math.max(...d.trips.filter(t=>t.line===line).map(t=>t.departures.length)):0
      return {...track,path,stops,line,...(firstBoarding?{firstBoarding}:{}),key:line+'-'+track.id,destination:stops.at(-1)!.name}
    })
  })
  return {entrances,paths:tracks.filter((_,i)=>i%2===0).map(t=>t.path),services}
}
export type MetroLine=ReturnType<typeof metroLayer>['services'][number]
export type MetroEntrance=Readonly<ReturnType<typeof metroLayer>['entrances'][number]>

export interface MapSelection extends Location {key?:string; index?:number}
export interface StopSelection extends Location {key:string; index:number}
export interface MapOptions extends MapData {
  /** The rows of the line choice. The whole network draws exactly these. */
  offered:()=>readonly (Parameters<typeof drawnLines>[0][number]&{ride:boolean})[]
  /** Pixels hidden under a panel that floats over the map. */
  covered?:()=>{left:number;bottom:number}
  onPick?:(point:Location)=>void
  onOutside?:()=>void
  onDeck?:(x:number,z:number)=>boolean
  onStop?:(point:StopSelection)=>void
  onTram?:(entry:ActiveRun)=>void
}
export interface MapShow {
  key?:string; point?:Location|null; frame?:'local'|'line'|'keep'; selection?:MapSelection|null
  /** Draw every line on offer around the chosen one, with stops to tap. */
  network?:boolean
}
export interface MapState {
  key?:string; live?:boolean; clock?:number
  player?:Pick<Pose,'x'|'z'|'tx'|'tz'>|null
  traffic?:readonly ActiveRun[]
}
export interface MapMark extends Location {dir?:{key:string;line:string}; entry?:ActiveRun}
interface Train {x:number;y:number;p:Pose;t:ActiveRun}
export type CityMap=ReturnType<typeof createMap>

export const gold='#ffcd4c',marker='#102e32',rim='#fffdf6'

function scale(c:CanvasRenderingContext2D,{k,h}:Projection,left:number){
  const {ink,paper}=mapColours()
  const base=10**Math.floor(Math.log10(92/k))
  const metres=([5,2,1].find(i=>i*base*k<=92)??1)*base
  c.save();c.translate(left+16,h-30)
  c.font='600 12px Finlandica,sans-serif';c.textAlign='left'
  for(const halo of [true,false]){
    const label=metres>=1000?metres/1000+' km':metres+' m'
    c.lineWidth=3;c.strokeStyle=paper;c.fillStyle=ink
    const text=halo?'strokeText':'fillText'
    c[text](label,0,-8)

    linePath(c,[[0,-3],[0,0],[metres*k,0],[metres*k,-3]])
    stroke(c,halo?paper:ink,halo?4:1.6)
  }
  c.restore()
}

export function train(c:CanvasRenderingContext2D,x:number,y:number,p:Pose,k:number){
  c.save();c.translate(x,y);c.rotate(Math.atan2(p.tz,p.tx))
  const w=clamp(34*k,13,94),h=clamp(3*k,7,10)
  c.beginPath();c.roundRect(-w/2,-h/2,w,h,h/2)
  stroke(c,rim,3);c.fillStyle=marker;c.fill()
  c.beginPath();c.arc(w/2-h/2,0,h*.26,0,Math.PI*2);c.fillStyle=gold;c.fill()
  c.restore()
}

function compass(c:CanvasRenderingContext2D,left:number){
  const {ink,paper,needle}=mapColours()
  c.save();c.translate(left+32,40)
  c.fillStyle=paper;c.strokeStyle=ink;c.lineWidth=.85
  c.beginPath();c.arc(0,0,14,0,Math.PI*2);c.fill();c.stroke()
  c.textAlign='center';c.font='700 12px Finlandica,sans-serif'
  c.lineWidth=3;c.strokeStyle=paper;c.strokeText('N',0,-20);c.fillStyle=ink;c.fillText('N',0,-20)
  for(let i=0;i<4;i++){
    const length=i%2?17:19
    linePath(c,[[0,-length],[3.6,-3.6],[0,0],[-3.6,-3.6]])
    c.closePath();c.fillStyle=i?ink:needle;c.fill()
    linePath(c,[[0,-length],[0,0],[-3.6,-3.6]])
    c.closePath();c.fillStyle=paper;c.fill()
    stroke(c,i?ink:needle,.8)
    c.rotate(Math.PI/2)
  }
  c.restore()
}

function decks(c:CanvasRenderingContext2D,{screen,k}:Projection,spans:Span[]){
  if(k<.035)return
  for(const {points,left,right,kind} of spans){
    if(kind==='passage')continue
    const edge=(d:number)=>points.map(([x,,z,tx,tz])=>screen(x-tz*d,z+tx*d))
    linePath(c,[...edge(-left),...edge(right).reverse()])
    c.closePath();stroke(c,mapColours().deckEdge,2)
    c.fillStyle=mapColours().deck;c.fill()
  }
}

export function createMap(container:HTMLElement,{meta,routes:all,network:raw,offered,covered,onPick,onStop,onTram,onOutside,onDeck}:MapOptions){
  const network=networkFrom(raw)
  // Trains that only pass have no stops to choose.
  const compiled=Object.fromEntries(Object.entries(all).filter(([,r])=>!r.passing&&!r.of))
  checkRoutes(compiled)
  const routes:Record<string,MapRoute>=compiled
  const root=document.createElement('div')
  root.style.cssText='position:absolute;inset:0;overflow:hidden;isolation:isolate;display:none;background:var(--paper);user-select:none;'
  const makeCanvas=()=>{
    const el=document.createElement('canvas')
    el.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab'
    root.append(el);return el
  }
  const base=makeCanvas(),live=makeCanvas(),c=canvasContext(base),g=canvasContext(live)
  live.tabIndex=0;live.setAttribute('aria-label','Route map')
  const credit=document.createElement('a')
  credit.href='../data.html'
  credit.target='_blank'
  credit.rel='noopener'
  credit.style.cssText='position:absolute;color:var(--ink);background:var(--map-credit);padding:2px 4px;border-radius:4px;font:600 12px Finlandica,sans-serif;text-decoration:none'
  credit.textContent='© OpenStreetMap contributors · HSL'
  credit.setAttribute('aria-label','OpenStreetMap, HSL and municipal sources, licences and data downloads')
  root.append(credit)
  container.append(root)
  let left=0,low=0,wide=false
  let interactive=false,trains:Train[]=[],direction:string|null|undefined=null
  let key=Object.keys(routes)[0],layer=routes[key].line,shown=false,disposed=false,fitted=true,moving=false,dirty=true,frame=0
  let pendingFocus:[number,number,number]|null=null,badge:XY|null=null,numbers:XY[]=[],player:MapState["player"]=null
  let traffic:readonly ActiveRun[]=[],selection:MapSelection|null=null,nodes:StopNode[]=[],hits:Hit[]=[]
  let metro:ReturnType<typeof metroLayer>|undefined,metroHits:MetroHit[]=[]
  const service=(id?:string|null)=>metro?.services.find(m=>m.key===id)
  const lineOf=(id:string)=>service(id)?.line??routes[id].line
  const view={x:0,z:0,w:0,h:0,k:.1,dpr:1,screen}
  const area=coverage(meta.cells)
  const coveredAt=(x:number,z:number)=>area.contains(x,z)||!!onDeck?.(x,z)
  const lines=networkLayer(network,coveredAt)
  const anchors=new WeakMap<object,XY|null>()
  function anchor(source:object,count:number,at:(i:number)=>XY,stops:MapStop[]){
    let point=anchors.get(source)
    if(point===undefined){
      const index=badgeIndex(count,at,stops,coveredAt)
      point=index<0?null:at(index)
      anchors.set(source,point)
    }
    return point?screen(...point):null
  }
  const bridges=new Map(Object.values(routes).flatMap(r=>r.bridgeRanges.map(b=>[b.points,b] as const)))
  const land=atlas(meta,()=>invalidate())
  const input=gestures(live,view,interact,tap,fit,()=>[view.w+left,view.h-low])
  const panel=controls(root,input.step,fit)
  const observer=new ResizeObserver(resize)
  observer.observe(container)
  const scheme=new MutationObserver(()=>invalidate())
  scheme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
  document.fonts.ready.then(()=>invalidate())
  function screen(x:number,z:number):XY{
    return [(x-view.x)*view.k+view.w/2,(z-view.z)*view.k+view.h/2]
  }
  function invalidate(map=true){
    if(!shown||disposed)return
    dirty||=map
    if(!frame)frame=requestAnimationFrame(draw)
  }
  function interact(active=false){
    fitted=false;moving=active
    const [l,t,r,b]=area.bounds
    // Keep the middle of the visible part, not of the canvas, inside the city.
    const dx=left/2/view.k,dz=low/2/view.k
    view.x=clamp(view.x+dx,l,r)-dx;view.z=clamp(view.z-dz,t,b)+dz
    invalidate()
  }
  function fit(){
    input.stop();moving=false;fitted=true;pendingFocus=null
    const w=view.w-left,h=view.h-low
    if(w<=0||h<=0)return
    const [west,north,east,south]=area.bounds
    const selected=service(direction??key)
    const points=layer==='all'?drawn().flatMap(r=>r.shape):selected?[...selected.path]:
      !direction||direction===key?routes[key].stops.map(s=>[s.x,s.z]):
      network.routes[direction].shape.filter(([x,z])=>area.contains(x,z))
    if(!points.length)points.push([west,north],[east,south])
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
    const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...zs),b=Math.max(...zs)
    // The whole network needs no room for stop names, so it can fill the map.
    const margin=layer==='all'?20:clamp(w*.104,32,146),extra=Math.max(0,76-margin)
    view.k=Math.min((w-2*margin-extra)/(r-l),(h-Math.min(layer==='all'?84:152,h*.4))/(b-t),4.5)
    view.x=(l+r)/2+(extra-left)/(2*view.k);view.z=(t+b)/2+low/(2*view.k)
    invalidate()
  }
  // A line without trips has no number to choose beside the map.
  const drawn=()=>drawnLines(offered().filter(d=>!wide||d.ride),network,metro?.services??[])
  function resize(){
    if(!shown)return
    const w=root.clientWidth,h=root.clientHeight,dpr=Math.min(devicePixelRatio,2)
    const cover=covered?.()??{left:0,bottom:0}
    const changed=w!==view.w||h!==view.h||dpr!==view.dpr||cover.left!==left||cover.bottom!==low
    if(!w||!h||!changed&&base.width)return
    Object.assign(view,{w,h,dpr})
    left=cover.left;low=cover.bottom
    credit.style.left=left+13+'px';credit.style.bottom=low+5+'px';panel.style.bottom=low+14+'px'
    for(const canvas of [base,live]){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
      const context=canvasContext(canvas)
      context.scale(dpr,dpr);context.lineJoin=context.lineCap='round'
    }
    if(pendingFocus)focus(...pendingFocus)
    else if(changed&&fitted)fit()
    invalidate()
  }
  function focus(x:number,z:number,metres=900){
    input.stop()
    if(!view.w||!view.h){pendingFocus=[x,z,metres];return}
    pendingFocus=null
    view.k=clamp(Math.min(view.w-left,view.h-low)/metres,.015,4.5)
    view.x=x-left/2/view.k;view.z=z+low/2/view.k
    interact()
  }
  function tap(u:number,v:number){
    if(dirty){cancelAnimationFrame(frame);draw()}
    if(interactive){
      const car=trains.map(({x,y,p,t})=>{
        const along=(u-x)*p.tx+(v-y)*p.tz,across=(v-y)*p.tx-(u-x)*p.tz
        return {t,d:Math.hypot(across,Math.max(0,Math.abs(along)-clamp(34*view.k,13,94)/2+4))}
      }).sort((a,b)=>a.d-b.d)[0]
      if(car?.d<13){onTram?.(car.t);return}
    }
    const entrance=metroHits.find(({r})=>u>=r[0]&&u<=r[2]&&v>=r[1]&&v<=r[3])?.point
    if(entrance){
      selection=entrance;onPick?.(entrance);invalidate(false);return
    }
    const nearest=nodes.map(n=>({n,d:Math.hypot(u-n.u,v-n.v)+(n.key===key?0:5)})).sort((a,b)=>a.d-b.d)[0]
    const hit=hits.find(({r})=>u>=r[0]&&u<=r[2]&&v>=r[1]&&v<=r[3])
    const n=nearest?.d<12?nearest.n:hit?.n||(nearest?.d<19?nearest.n:null)
    if(n){
      const stop={key:n.key,index:n.index,x:n.x,z:n.z}
      selection=stop;onStop?.({...stop})
    }else{
      const x=view.x+(u-view.w/2)/view.k,z=view.z+(v-view.h/2)/view.k
      if(!coveredAt(x,z)){onOutside?.();return}
      selection={x,z};onPick?.({...selection})
    }
    invalidate(false)
  }
  function paint(){
    const {paper,route:colour}=mapColours()
    const {w,h,k}=view
    land.paint(c,view,moving)
    const labels=lettering(c,view,[[0,0,left,h],[left,0,left+63,70],[left,h-59-low,left+222,h],[0,h-low,w,h],[w-62,h-151-low,w,h]])
    const active=service(direction??key)
    const route=routes[key],playable=!!active||!direction||direction===key,line=active?.line??(playable?route.line:layer)
    const stopKey=playable?key:direction??key
    let paths:XY[][],stops:MapStop[],number:XY|null
    if(active){
      paths=[active.path.map(([x,z])=>screen(x,z))]
      stops=active.stops
      number=anchor(active,active.path.length,i=>active.path[i],stops)
    }else if(playable){
      const step=Math.max(1,Math.floor(4/k/route.step)),points:XY[]=[]
      for(let i=Math.ceil(route.first/route.step);i<=route.last/route.step;i+=step){
        const [x,,z]=route.points[i];points.push(screen(x,z))
      }
      const last=route.pose(route.last)
      points.push(screen(last.x,last.z))
      paths=[points];stops=route.stops
      const first=Math.ceil(route.first/route.step)
      number=anchor(route,Math.floor(route.last/route.step)-first+1,i=>{
        const [x,,z]=route.points[first+i]
        return [x,z]
      },stops)
    }else{
      const ref=(direction&&network.routes[direction])||lines.get(line)[0]
      paths=[ref.shape.map(p=>screen(...p))]
      stops=ref.stops.map(([code,name,x,z])=>({code,name,x,z}))
      number=anchor(ref,ref.shape.length,i=>ref.shape[i],stops)
    }
    // Clip only a single uncompiled line. The whole network and every playable
    // line continue across a missing terrain cell.
    decks(c,view,[...bridges.values()])
    const rows=layer==='all'||wide?drawn():[],others=rows.length?lines.overview(c,view,line,rows):[]
    if(metro&&!active&&layer!=='all'&&!wide&&k>=.2){
      c.save()
      const tracks=metro.paths.map(path=>path.map(([x,z])=>screen(x,z)))
      for(const track of tracks){linePath(c,track);stroke(c,paper,5)}
      c.setLineDash([7,4])
      for(const track of tracks){linePath(c,track);stroke(c,colour('M'),3)}
      c.restore()
    }
    const width=clamp(w*.005,4,7)
    if(!playable){c.save();c.clip(area.path(view))}
    for(const points of paths){
      labels.reserve(points)
      linePath(c,points);stroke(c,paper,width+4);stroke(c,colour(line),width)
    }
    if(!playable)c.restore()
    const visible:StopNode[]=[]
    stops.forEach(({x,z,name},index)=>{
      const [u,v]=screen(x,z),end=!index||index===stops.length-1
      // A ring train ends where it starts, so its terminus needs one name.
      if(end&&index&&stops[0].name===name&&Math.hypot(stops[0].x-x,stops[0].z-z)<200)return
      if(!coveredAt(x,z)||u< -8||u>w+8||v< -8||v>h+8)return
      const priority=end?5:name.startsWith('Hakaniemi')||name==='Korkeasaari'?3:1
      visible.push({key:stopKey,x,z,u,v,index,end,name:clean(name),priority})
    })
    nodes=playable||interactive?visible:[]
    if(player)labels.protect(...screen(player.x,player.z),18)
    const chosen=metro?.entrances.find(e=>e.x===selection?.x&&e.z===selection.z)
    if(selection&&!chosen)labels.protect(...screen(selection.x,selection.z),12)

    for(const route of others)if(rows.some(r=>r.rail&&r.line===route.line))labels.reserve(route.points)
    badge=labels.stops(visible,line,playable,w>410||!playable?number:null)
    metroHits=metro&&!active?labels.metro(metro.entrances,chosen):[]
    hits=playable||interactive?labels.hits:[]
    numbers=others.map(route=>route.badges.find(at=>labels.badge(route.line,...at))).filter(at=>!!at)
    // I and P call at the same stations, and so do M1 and M2 until Itäkeskus.
    const stations=new Map<string,StopNode&{line:string}>()
    for(const {key,line:number,stops} of rows.filter(r=>r.rail&&r.line!==line))stops.forEach(({x,z,name},index)=>{
      const [u,v]=screen(x,z),id=(number[0]==='M'?'M':'S')+name
      if(stations.has(id)||labels.taken(u,v)||!coveredAt(x,z)||u< -8||u>w+8||v< -8||v>h+8)return
      const end=!index||index===stops.length-1
      stations.set(id,{line:number,key,x,z,u,v,index,end,name:clean(name),priority:end?2:1})
    })
    for(const prefix of new Set([...stations.keys()].map(id=>id[0]))){
      const points=[...stations].flatMap(([id,s])=>id[0]===prefix?[s]:[])
      labels.stops(points,points[0].line,playable,null)
    }
    if(playable||interactive)nodes.push(...stations.values(),...nearby(rows,line,labels))
    for(const route of others)if(!rows.some(r=>r.rail&&r.line===route.line))labels.reserve(route.points)
    if(!active&&route)labels.bridges(route.bridgeRanges)
    labels.geography(land)
    scale(c,{...view,h:h-low},left)
    compass(c,left)
  }
  /** Stops of the other tram lines: dots from afar, names closer in. */
  function nearby(rows:readonly DrawnLine[],line:string,labels:ReturnType<typeof lettering>){
    const {w,h,k}=view,found:StopNode[]=[],seen=new Set<string>()
    if(!wide||k<.045)return found
    const {paper,leader}=mapColours()
    for(const row of rows)if(!row.rail&&row.line!==line)row.stops.forEach(({x,z,name},index)=>{
      const [u,v]=screen(x,z),id=clean(name)+Math.round(u/14)+' '+Math.round(v/14)
      if(u<left-8||u>w+8||v<-8||v>h+8||seen.has(id)||labels.taken(u,v)||!coveredAt(x,z))return
      seen.add(id)
      found.push({key:row.key,x,z,u,v,index,end:false,name:clean(name),priority:0})
    })
    if(k>=.25)labels.stops(found,line,false,null,leader)
    else for(const {u,v} of found)dot(c,u,v,2.3,paper,leader,1.2)
    return found
  }
  function draw(){
    frame=0
    const {w,h,k}=view
    if(!shown||!w||!h)return
    if(player&&badge){
      const [x,y]=screen(player.x,player.z)
      if(Math.hypot(x-badge[0],y-badge[1])<30)dirty=true
    }
    if(dirty){paint();dirty=false}
    g.clearRect(0,0,w,h)
    const selected=selection?.index==null?selection:(service(selection.key||key)??routes[selection.key||key])?.stops[selection.index]??selection
    if(selected&&coveredAt(selected.x,selected.z)){
      const [x,y]=screen(selected.x,selected.z)
      if(metroHits.some(hit=>hit.point.x===selected.x&&hit.point.z===selected.z)){
        dot(g,x,y,4,gold,marker,1.5)
      }else{
        dot(g,x,y,13,'#ffcd4c55',marker,1.2);dot(g,x,y,8,gold,rim,2)
        dot(g,x,y,3,marker)
      }
    }
    const pos=player&&screen(player.x,player.z)
    trains=[]
    if(traffic.length){
      for(const t of traffic){
        if(!routes[t.key]||(direction?direction!==t.key:layer!=='all'&&routes[t.key].line!==layer))continue
        const p=routes[t.key].pose(t.s),[x,y]=screen(p.x,p.z)
        if(!coveredAt(p.x,p.z)&&!routes[t.key].bridgeAt(t.s))continue
        if(pos&&Math.hypot(pos[0]-x,pos[1]-y)<20)continue
        if(!interactive&&badge&&Math.hypot(x-badge[0],y-badge[1])<24)continue
        if(!interactive&&k<.4&&nodes.some(n=>Math.hypot(n.u-x,n.v-y)<12))continue
        if(numbers.some(([u,v])=>Math.abs(u-x)<17&&Math.abs(v-y)<13))continue
        trains.push({x,y,p,t})
        // Full markers would hide the lines while the whole region is on screen.
        if(layer==='all'&&k<.06)dot(g,x,y,2.2,marker,rim,1)
        else train(g,x,y,p,k)
      }
    }
    if(pos&&player){
      g.save();g.translate(...pos);g.rotate(Math.atan2(player.tx,-player.tz))
      dot(g,0,0,21,'#00705525');dot(g,0,0,14,marker,rim,2)
      linePath(g,[[0,-10],[7,8],[0,5],[-7,8]])
      g.closePath();g.fillStyle=gold;g.fill();g.restore()
    }
  }
  function show({key:id=key,point,frame:mode='line',selection:sel=null,network:all=false}:MapShow={}){
    if(disposed)return
    wide=all
    if(id!==key){direction=null;layer=lineOf(id)}
    shown=true;root.style.display='block';key=id;selection=sel
    if(mode!=='keep'){direction=null;layer=lineOf(key);pendingFocus=null}
    resize()
    if(mode==='local'&&point)focus(point.x,point.z)
    else if(mode!=='keep')fit()
    invalidate()
  }
  function hide(){
    if(!shown)return
    moving=false;shown=false;input.stop();cancelAnimationFrame(frame);frame=0;root.style.display='none'
    // Page switches can reopen the same map synchronously.
    queueMicrotask(()=>{
      if(shown)return
      base.width=live.width=0
      land.release()
    })
  }
  function update(state:MapState){
    interactive=!!state.live
    const changed=!interactive&&state.key!=null&&key!==state.key
    if(changed&&state.key!=null&&layer!=='all'){key=state.key;layer=lineOf(key);direction=null}
    player=state.player??null;traffic=state.traffic??[]
    invalidate(changed)
  }
  function destroy(){hide();disposed=true;observer.disconnect();scheme.disconnect();land.close();root.remove()}
  function line(id:string,dir?:string){
    direction=dir
    if(dir&&(routes[dir]||service(dir)))key=dir
    layer=id;fit()
  }
  function mark(row:MapMark|null){
    selection=row&&{x:row.x,z:row.z}
    if(row?.dir){
      direction=row.dir.key
      layer=row.dir.line
      if(routes[direction]||service(direction))key=direction
    }
    if(row)focus(row.x,row.z,row.entry?460:'entrance' in row?360:650)
    invalidate()
  }
  function setMetro(data:MetroData,points:readonly Approach[]){
    metro=metroLayer(data,points,coveredAt)
    invalidate()
    return metro.services
  }
  function entrances():readonly MetroEntrance[]{return metro?.entrances??[]}
  return {show,hide,update,focus,fit,resize,destroy,line,mark,setMetro,entrances,services:():readonly MetroLine[]=>metro?.services??[]}
}
