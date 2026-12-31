import {tuckAway} from '../../core/tuck.js'
import {bikeDots} from './bikes.js'
import {mapColours} from './palette.js'
import type {Pose} from '../../core/route.js'
import type {ActiveRun} from '../../travel/service.js'
import type {MetroData,MetroDirection} from '../../travel/metro/data.js'
import type {accessPoints} from '../../stations/parts/entrances/index.js'
import type {Hit,StopNode,MetroHit} from './lettering.js'
import {checkRoutes,networkFrom,context as canvasContext,type Bounds,type XY,type Projection,type Span,type Location,type MapStop,type MapData,type MapRoute} from './data.js'
import {clamp} from '../../core/route.js'
import {atlas,coverage} from './atlas.js'
import {gestures,controls} from './input.js'
import {linePath,stroke,networkLayer,drawnLines,clean,badgeIndex,type DrawnLine} from './network.js'
import {lettering,dot} from './lettering.js'
import {along,spreadStops,stopGap,under} from './spread.js'
import {LineLabels,type Place} from './line-labels.js'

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
  // Thousands of points that only an open map needs.
  tuckAway([...tracks,...services],['path'])
  return {entrances,get paths(){return tracks.filter((_,i)=>i%2===0).map(t=>t.path)},services}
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
  /** How far the streets have come: here, read, drawn. */
  onReached?:(step:string)=>void
}
export interface MapShow {
  key?:string; point?:Location|null; frame?:'local'|'line'|'keep'; selection?:MapSelection|null
  /** Draw every line on offer around the chosen one, with stops to tap. */
  network?:boolean
}
export interface MapState {
  dock?:{x:number;z:number}
  delivery?:{x:number;z:number}
  key?:string; live?:boolean; clock?:number
  player?:Pick<Pose,'x'|'z'|'tx'|'tz'>|null
  traffic?:readonly ActiveRun[]
  metro?:readonly MetroTrain[]
  /** The vehicle that the selection stays on. */
  follow?:string
}
/** A Metro train. It can be seen but not chosen. */
export interface MetroTrain {line:string;pose:Mark}
type Mark=Pick<Pose,'x'|'z'|'tx'|'tz'>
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

export function train(c:CanvasRenderingContext2D,x:number,y:number,p:Pick<Pose,'tx'|'tz'>,k:number){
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

export function createMap(container:HTMLElement,{meta,routes:all,network:raw,offered,covered,onPick,onStop,onTram,onOutside,onDeck,onReached}:MapOptions){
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
  base.setAttribute('aria-hidden','true')
  live.setAttribute('role','button')
  live.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown ArrowLeft ArrowRight Home Enter')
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
  let interactive=false,trains:Train[]=[]
  let key=Object.keys(routes)[0],line=routes[key].line,shown=false,disposed=false,fitted=true,moving=false,dirty=true,frame=0
  let delivery:MapState['delivery'],dock:MapState['dock']
  let pendingFocus:[number,number,number]|null=null,badge:XY|null=null,unnumbered:string[]=[],player:MapState["player"]=null
  let underground:readonly MetroTrain[]=[],follow:string|undefined,crowded=false
  let traffic:readonly ActiveRun[]=[],selection:MapSelection|null=null,nodes:StopNode[]=[],hits:Hit[]=[]
  let metro:ReturnType<typeof metroLayer>|undefined,metroHits:MetroHit[]=[]
  const service=(id?:string|null)=>metro?.services.find(m=>m.key===id)
  const lineOf=(id:string)=>service(id)?.line??routes[id].line
  const view={x:0,z:0,w:0,h:0,k:.1,dpr:1,screen}
  const area=coverage(meta.cells)
  const coveredAt=(x:number,z:number)=>area.contains(x,z)||!!onDeck?.(x,z)
  const lines=networkLayer(network,coveredAt)
  const anchors=new WeakMap<object,XY|null>()
  const labelled=new LineLabels(),signSides=new WeakMap<MetroEntrance,XY>()
  const nowhere:readonly Place[]=[]
  const plainly=(p:Place):XY=>screen(p.x,p.z)
  let places=nowhere,placeAt=plainly
  function anchor(source:object,count:number,at:(i:number)=>XY,stops:MapStop[]):Place|undefined{
    let point=anchors.get(source)
    if(point===undefined){
      const index=badgeIndex(count,at,stops,coveredAt)
      point=index<0?null:at(index)
      anchors.set(source,point)
    }
    return point?{id:-1,lines:[line],members:[],x:point[0],z:point[1],across:[0,0]}:undefined
  }
  const bridges=new Map(Object.values(routes).flatMap(r=>r.bridgeRanges.map(b=>[b.points,b] as const)))
  const land=atlas(meta,()=>invalidate(),onReached)
  const input=gestures(live,view,interact,tap,fit,()=>[view.w+left,view.h-low])
  const panel=controls(root,input.step,fit,()=>{if(player)focus(player.x,player.z)})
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
    const selected=service(key)
    const points=selected?[...selected.path]:routes[key].stops.map(s=>[s.x,s.z])
    if(!points.length)points.push([west,north],[east,south])
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
    const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...zs),b=Math.max(...zs)
    const margin=clamp(w*.104,32,146),extra=Math.max(0,76-margin)
    view.k=Math.min((w-2*margin-extra)/(r-l),(h-Math.min(152,h*.4))/(b-t),4.5)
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
    root.style.setProperty('--map-x',(w+left)/2+'px')
    root.style.setProperty('--map-y',(h-low)/2+'px')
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
  /** Where the player has moved the map, or nothing if it still shows what it chose itself. */
  const seen=()=>fitted?undefined:{x:view.x,z:view.z,k:view.k}
  function look({x,z,k}:{x:number;z:number;k:number}){
    input.stop();pendingFocus=null
    Object.assign(view,{x,z,k:clamp(k,.015,4.5)})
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
    const name=hits.find(({r})=>u>=r[0]&&u<=r[2]&&v>=r[1]&&v<=r[3])?.n
    const {stop:n,near}=name?under([...nodes,name],u,v,8).stop?under(nodes,u,v,8):{stop:name}:under(nodes,u,v)
    if(near&&view.k<1){
      input.step(2,u,v)
      return
    }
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
    const labels=lettering(c,view,[[0,0,left,h],[left,0,left+63,70],[left,h-59-low,left+222,h],[0,h-low,w,h],[w-62,h-(player?195:151)-low,w,h]])
    const active=service(key)
    const route=routes[key]
    let paths:XY[][],stops:MapStop[],number:Place|undefined
    if(active){
      paths=[active.path.map(([x,z])=>screen(x,z))]
      stops=active.stops
      number=anchor(active,active.path.length,i=>active.path[i],stops)
    }else{
      const step=Math.max(1,Math.floor(4/k/route.step)),points:XY[]=[]
      for(let i=Math.ceil(route.first/route.step);i<=route.last/route.step;i+=step){
        points.push(screen(route.points.x(i),route.points.z(i)))
      }
      const last=route.pose(route.last)
      points.push(screen(last.x,last.z))
      paths=[points];stops=route.stops
      const first=Math.ceil(route.first/route.step)
      number=anchor(route,Math.floor(route.last/route.step)-first+1,i=>[route.points.x(first+i),route.points.z(first+i)],stops)
    }
    decks(c,view,[...bridges.values()])
    const bikes=bikeDots(c,screen,w,h,k)
    const rows=wide?drawn():[],others=rows.length?lines.overview(c,view,line,rows,moving):[]
    if(metro&&!active&&!wide&&k>=.2){
      c.save()
      const tracks=metro.paths.map(path=>path.map(([x,z])=>screen(x,z)))
      for(const track of tracks){linePath(c,track);stroke(c,paper,5)}
      c.setLineDash([7,4])
      for(const track of tracks){linePath(c,track);stroke(c,colour('M'),3)}
      c.restore()
    }
    const width=clamp(w*.005,4,7)
    for(const points of paths){
      labels.reserve(points)
      linePath(c,points);stroke(c,paper,width+4);stroke(c,colour(line),width)
    }
    const visible:StopNode[]=[]
    stops.forEach(({x,z,name},index)=>{
      const [u,v]=screen(x,z),end=!index||index===stops.length-1
      // A ring train ends where it starts, so its terminus needs one name.
      if(end&&index&&stops[0].name===name&&Math.hypot(stops[0].x-x,stops[0].z-z)<200)return
      if(!coveredAt(x,z)||u< -8||u>w+8||v< -8||v>h+8)return
      const priority=end?5:name.startsWith('Hakaniemi')||name==='Korkeasaari'?3:1
      visible.push({key,x,z,u,v,index,end,name:clean(name),priority})
    })
    const spots=place(visible,rows)
    nodes=[...spots.own,...spots.stations,...spots.near]
    if(player)labels.protect(...screen(player.x,player.z),18)
    const chosen=metro?.entrances.find(e=>e.x===selection?.x&&e.z===selection.z)
    if(selection&&!chosen)labels.protect(...screen(selection.x,selection.z),12)

    for(const route of others)if(rows.some(r=>r.rail&&r.line===route.line))labels.reserve(route.points)
    // A number or a name looks for another place. It never covers a stop.
    for(const {u,v} of nodes)labels.protect(u,v,5)
    const every=rows.length?lines.labelPlaces(rows,line):nowhere
    if(every!==places){places=every;labelled.reset()}
    // A tram label stands across the lanes of its lines, wherever those are drawn now.
    const lanesOf=new Map(others.toReversed().map(r=>[r.line,r.points]))
    placeAt=p=>{
      if(!p.members.length||!/^\d/.test(p.lines[0]))return screen(p.x,p.z)
      let x=0,y=0
      for(const {line,index} of p.members){const at=lanesOf.get(line)![index];x+=at[0];y+=at[1]}
      return [x/p.members.length,y/p.members.length]
    }
    const lanes=others.flatMap(({points})=>along(points,([x,y])=>x>0&&x<w&&y>0&&y<h,10).map(({at})=>at))
    const fits=(pad:number)=>(r:Bounds,stem:readonly Bounds[])=>labels.clear(r,pad)&&stem.every(s=>labels.clear(s,0))
    const frame={
      gap:clamp(Math.min(w-left,h-low)*.7,240,480),small:w<480,
      at(p:Place){
        const at=placeAt(p)
        return at[0]>left+8&&at[0]<w-8&&at[1]>8&&at[1]<h-low-8?at:undefined
      },
      take:labels.take,
      hides:([l,t,r,b]:Bounds)=>lanes.some(([x,y])=>x>l-2&&x<r+2&&y>t-2&&y<b+2)
    }
    // One that is there may touch a stop. A new one looks for room to last.
    labelled.keep(w>410?number:undefined,{...frame,fits:fits(-3)})
    badge=labelled.shown.find(l=>l.place===number)?.at??null
    labels.stops(spots.own,line,true)
    metroHits=metro&&!active?labels.metro(metro.entrances,signSides,chosen):[]
    hits=labels.hits
    for(const room of [9,2])labelled.add(places,{...frame,fits:fits(room)})
    for(const room of [9,2])labelled.rest(places,{...frame,fits:fits(room)})
    const seen=([x,y]:XY)=>x>left+20&&x<w-20&&y>20&&y<h-low-20
    unnumbered=k<.045?[]:[...lanesOf].filter(([line,points])=>
      !labelled.shown.some(l=>l.place.lines.includes(line))&&along(points,seen).length>2).map(([line])=>line)
    for(const metro of [true,false]){
      const points=spots.stations.filter(s=>(s.line[0]==='M')===metro)
      if(points.length)labels.stops(points,points[0].line,true)
    }
    if(k>=.25)labels.stops(spots.near,line,false,mapColours().leader)
    else for(const n of spots.near){labels.stem(n);dot(c,n.u,n.v,2.3,paper,mapColours().leader,1.2)}
    for(const route of others)if(!rows.some(r=>r.rail&&r.line===route.line))labels.reserve(route.points)
    if(!active&&route)labels.bridges(route.bridgeRanges)
    labels.bikes(bikes)
    labels.geography(land)
    scale(c,{...view,h:h-low},left)
    compass(c,left)
  }
  /** Every stop to draw: those of the chosen line, the stations of other railways, and the
   * other tram stops from the zoom where they fit. Stops that would touch move apart. */
  function place(own:StopNode[],rows:readonly DrawnLine[]){
    const {w,h,k}=view,all:(StopNode&{line:string;group:'own'|'stations'|'near'})[]=own.map(n=>({...n,line,group:'own',priority:n.priority+10}))
    const known=new Set<string>()
    // Some stops serve one direction only, so the way back counts too.
    const back=k<.045?[]:drawnLines(Object.entries(network.routes).flatMap(([id,r])=>
      id!==key&&rows.some(row=>!row.rail&&row.line===r.line&&row.key!==id)?[{key:id,line:r.line}]:[]),network,[])
    for(const row of [...rows.filter(row=>row.line!==line&&(row.rail||k>=.045)),...back])row.stops.forEach(({x,z,name},index)=>{
      const [u,v]=screen(x,z)
      if(!coveredAt(x,z)||u<left-8||u>w+8||v<-8||v>h+8)return
      if(row.rail){
        // I and P call at the same stations, and so do M1 and M2 until Itäkeskus.
        const id=(row.line[0]==='M'?'M':'S')+name
        if(known.has(id))return
        known.add(id)
      }
      const end=row.rail&&(!index||index===row.stops.length-1)
      all.push({key:row.key,line:row.line,group:row.rail?'stations':'near',x,z,u,v,index,end,name:clean(name),priority:end?2:row.rail?1:0})
    })
    const placed=spreadStops(all,stopGap(k))
    return {own:placed.filter(n=>n.group==='own'),stations:placed.filter(n=>n.group==='stations'),near:placed.filter(n=>n.group==='near')}
  }
  function draw(now=performance.now()){
    frame=0
    const {w,h,k}=view
    if(!shown||!w||!h)return
    if(player&&badge&&!crowded){
      const [x,y]=screen(player.x,player.z)
      // Once. Vehicles move many times a second, and none of that may draw the streets again.
      if(Math.hypot(x-badge[0],y-badge[1])<30)dirty=crowded=true
    }
    if(dirty){paint();dirty=false}
    g.clearRect(0,0,w,h)
    if(labelled.draw(g,w<480,mapColours().paper,now,input.still(),placeAt))invalidate(false)
    const car=follow===undefined?undefined:traffic.find(t=>t.uid===follow),at=car&&routes[car.key]?.pose(car.s)
    if(selection&&at)Object.assign(selection,{x:at.x,z:at.z})
    const selected=selection?.index==null?selection:(service(selection.key||key)??routes[selection.key||key])?.stops[selection.index]??selection
    if(selected&&coveredAt(selected.x,selected.z)){
      const moved=nodes.find(n=>n.x===selected.x&&n.z===selected.z)
      const [x,y]=moved?[moved.u,moved.v]:screen(selected.x,selected.z)
      if(metroHits.some(hit=>hit.point.x===selected.x&&hit.point.z===selected.z)){
        dot(g,x,y,4,gold,marker,1.5)
      }else{
        dot(g,x,y,13,'#ffcd4c55',marker,1.2);dot(g,x,y,8,gold,rim,2)
        dot(g,x,y,3,marker)
      }
    }
    const pos=player&&screen(player.x,player.z)
    trains=[]
    const mark=(p:Mark,own:boolean)=>{
      const [x,y]=screen(p.x,p.z)
      if(x<left-50||y<-50||x>w+50||y>h-low+50)return
      if(pos&&Math.hypot(pos[0]-x,pos[1]-y)<20)return
      if(!interactive&&k<.4&&nodes.some(n=>Math.hypot(n.u-x,n.v-y)<12))return
      if(labelled.shown.some(({box:[l,t,r,b]})=>x>l-5&&x<r+5&&y>t-3&&y<b+3))return
      // Full markers of every line would hide the map while the whole region is on screen.
      if(!own&&k<.06){dot(g,x,y,2.2,marker,rim,1);return}
      train(g,x,y,p,k)
      return {x,y}
    }
    for(const {line:other,pose} of underground)
      if((other===line||interactive&&wide)&&coveredAt(pose.x,pose.z))mark(pose,other===line)
    for(const t of traffic){
      const route=routes[t.key],own=route?.line===line
      if(!route||!own&&!(interactive&&wide))continue
      const p=route.pose(t.s)
      if(!coveredAt(p.x,p.z)&&!route.bridgeAt(t.s))continue
      const shown=mark(p,own)
      if(shown)trains.push({...shown,p,t})
    }
    if(delivery){
      const [x,y]=screen(delivery.x,delivery.z)
      g.save()
      dot(g,x,y,10,'#c73c29',rim,2)
      g.fillStyle=rim;g.font='bold 14px sans-serif';g.textAlign='center'
      g.fillText('!',x,y+5)
      g.restore()
    }
    if(dock){
      const [x,y]=screen(dock.x,dock.z)
      const r=pos&&Math.hypot(pos[0]-x,pos[1]-y)<20?23:12
      dot(g,x,y,r,'#ffdf1233',marker,5)
      dot(g,x,y,r,'transparent','#ffdf12',3)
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
    shown=true;root.style.display='block';key=id;line=lineOf(id);selection=sel
    if(mode!=='keep')pendingFocus=null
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
      // The next look draws every line anew, and until then their points only take memory.
      lines.release()
      placeAt=plainly
    })
  }
  function update(state:MapState){
    interactive=!!state.live
    crowded&&=player?.x===state.player?.x&&player?.z===state.player?.z
    const located=!!player,changed=state.key!=null&&key!==state.key
    if(state.key!=null&&changed){key=state.key;line=lineOf(key)}
    delivery=state.delivery
    dock=state.dock
    player=state.player??null;traffic=state.traffic??[]
    underground=state.metro??[];follow=state.follow
    panel.classList.toggle('located',!!player)
    invalidate(changed||located!==!!player)
  }
  /** New places of the vehicles. The streets stay as they are. */
  function move(vehicles:readonly ActiveRun[],trains:readonly MetroTrain[]){
    traffic=vehicles;underground=trains
    invalidate(false)
  }
  function destroy(){hide();disposed=true;observer.disconnect();scheme.disconnect();land.close();root.remove()}
  function setMetro(data:MetroData,points:readonly Approach[]){
    metro=metroLayer(data,points,coveredAt)
    invalidate()
    return metro.services
  }
  function entrances():readonly MetroEntrance[]{return metro?.entrances??[]}
  return {show,hide,update,move,focus,seen,look,fit,resize,destroy,setMetro,entrances,stops:():readonly StopNode[]=>nodes,/** Lines in view without room for their number, from the zoom where stops show. */ unnumbered:():readonly string[]=>unnumbered,services:():readonly MetroLine[]=>metro?.services??[]}
}
