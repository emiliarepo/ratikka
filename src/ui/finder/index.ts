import {trainNames,trainStock} from '../../vehicles/train-type.js'
import {interchange} from '../../vehicles/commuter/transfers.js'
import {connectingStop} from '../lines/model.js'
import type {Session,StartOptions} from '../../travel/session.js'
import type {ActiveRun} from '../../travel/service.js'
import type {CityMap,MapSelection,MetroLine} from '../map/index.js'
import type {FinderDirection,FinderStage,Selection,SearchRow,StopRow,VehicleRow,Pin} from './model.js'
import {lineBar,connections} from '../lines/index.js'
import {catalogue,vehicles,search,landing,rideOptions,fold} from './model.js'
import {clock,lineKey} from '../../core/route.js'
import {icon,requireNode} from '../art.js'
import {colour} from '../map/network.js'

export interface FinderPages {
  g:Session
  stage:FinderStage
  page:HTMLElement
  screen:HTMLElement
  map:CityMap
  live:boolean
  update:()=>void
  planMetro:(line:MetroLine,index:number,clock:number)=>void
  app:{playing:boolean;start:(options:StartOptions)=>Promise<unknown>}
}

const esc=(s:unknown)=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const direction=(d:FinderDirection)=>d.line+' → '+d.destination
const title=(row:Selection)=>row.entry?(row.dir.vehicle?trainNames[trainStock(row.dir.line)]+' ':'Tram ')+row.number+' → '+row.dir.destination:row.name
const platform=(row:StopRow)=>row.platform&&interchange(row.code)?'Platform '+row.platform:''
// Stops on both sides of a street share a name, so a row says where its line goes.
const subtitle=(row:SearchRow,filter?:FinderDirection|null)=>row.entry?(row.entry.stop>=0?'At ':'Next · ')+row.stop.name:
  [filter?'':'→ '+row.dir.destination,platform(row)].filter(Boolean).join(' · ')

export class Finder{
  readonly pages:FinderPages
  readonly g:Session
  readonly directions:FinderDirection[]
  readonly stops:StopRow[]
  cars:VehicleRow[]=[]
  selected:Selection|null=null
  previous:(Pin & {name:string})|null=null
  filter:FinderDirection|null=null
  constructor(pages:FinderPages){
    this.pages=pages
    this.g=pages.g
    this.directions=catalogue(pages.stage)
    this.stops=this.directions.flatMap(d=>d.stops)
  }
  open(header:string){
    const {page,map,screen}=this.pages,g=this.g
    this.selected=null
    this.cars=vehicles(this.directions,g)
    page.innerHTML=header+`
      <div id="route-bar"></div><div class="finder-tools">
        <div class="drop"><input type="search" id="find-place" autocomplete="off" aria-label="Find a stop or tram" placeholder="Stop, code, line or tram"></div>
          <div class="drop"><select id="find-kind" aria-label="Result type">
            <option value="">All</option><option value="stop">Stops</option><option value="tram">Trams</option>
          </select>${icon('down')}</div>
        <div class="finder-links">
          <button id="find-me">${icon('pin')}<span id="here"></span></button>
          ${this.previous?'<button id="find-return">'+icon('reset')+'Previous location</button>':''}
        </div>
      </div>
      <div class="scroll" id="find-list"></div>
      <div id="stop-lines"></div>
      <footer id="find-detail" aria-live="polite"></footer>`
    screen.className='mapped'
    requireNode('atlas').hidden=false
    if(matchMedia('(pointer:coarse)').matches){
      const toggle=document.createElement('button')
      toggle.id='map-sheet'
      toggle.setAttribute('aria-controls','route-bar find-list')
      const expand=(open:boolean)=>{
        screen.classList.toggle('folded',!open)
        toggle.setAttribute('aria-expanded',String(open))
        toggle.innerHTML=(open?'More map':'Find a stop')+icon('down')
      }
      toggle.onclick=()=>expand(screen.classList.contains('folded'))
      const heading=page.querySelector('header')
      if(!heading)throw Error('Missing map header')
      heading.append(toggle)
      expand(true)
    }
    const input=requireNode('find-place',HTMLInputElement)
    if(map.entrances().length){
      input.placeholder=this.directions.some(d=>d.vehicle)?'Stop, tram, train or metro':'Stop, tram or metro'
      input.setAttribute('aria-label',input.placeholder)
      requireNode('find-kind',HTMLSelectElement).add(new Option('Metro','metro'))
    }
    this.filter=null
    this.bar(this.directions.find(d=>d.key===lineKey(g.routes,g.key)))
    input.oninput=()=>this.list()
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing)requireNode('find-list').querySelector('button')?.click()
    }
    requireNode('find-kind',HTMLSelectElement).onchange=()=>this.list()
    requireNode('find-me').onclick=()=>{
      this.filter=null
      this.bar(this.directions.find(d=>d.key===lineKey(g.routes,g.key)))
      map.show({key:lineKey(g.routes,g.key),frame:'local',point:g.pose})
      this.list()
    }
    const previous=this.previous
    if(previous)requireNode('find-return').onclick=()=>this.pick(previous)
    map.show({key:lineKey(g.routes,g.key),frame:'local',point:g.pose})
    this.list()
    this.pages.update()
  }
  bar(current:FinderDirection|null|undefined){
    lineBar(requireNode('route-bar'),this.directions,current??null,d=>{
      this.filter=d
      this.bar(d)
      this.pages.map.line(d?.line??'all',d?.key)
      this.list()
      requireNode('find-dir').focus({preventScroll:true})
    })
  }
  list(){
    this.selected=null
    const kind=requireNode('find-kind',HTMLSelectElement).value
    const query=requireNode('find-place',HTMLInputElement).value
    const words=fold(query).split(/\s+/).filter(Boolean)
    const entrances=(kind==='metro'||!kind&&!this.filter)?this.pages.map.entrances().filter(e=>{
      const alias=fold([e.fi,e.sv,e.street,'metro entrance'].join(' '))
      return words.every(w=>w==='m'||(w.length===1?fold(e.label)===w:alias.includes(w)))
    }):[]
    const rows=kind==='metro'?[]:search(kind==='tram'?this.cars:kind==='stop'?this.stops:[...this.cars,...this.stops],
      query,this.filter?.key,this.g.pose)
    const list=requireNode('find-list')
    list.replaceChildren()
    list.scrollTop=0
    this.pages.map.mark(null)
    requireNode('stop-lines').replaceChildren()
    requireNode('find-detail').innerHTML='<p>Walking is available on safe ground in the detailed city.</p>'
    const addEntrances=()=>{
      if(!entrances.length)return
      const heading=document.createElement('h3')
      heading.textContent='Metro entrances'
      list.append(heading)
      for(const e of entrances){
        const b=document.createElement('button')
        b.className='find-row';b.dataset.id=e.entrance
        b.innerHTML='<span class="line-no" style="background:#e43e13">M</span>'+
          '<span><strong>'+esc(e.fi)+' '+esc(e.towards?'↑ '+e.label:e.label)+'</strong><small>'+
          esc([e.street,e.sv].filter(Boolean).join(' · '))+'</small></span>'+icon('walk')
        b.onclick=()=>this.pick(e,b)
        list.append(b)
      }
    }
    if(words.length)addEntrances()
    if(!rows.length&&!entrances.length)list.textContent='No matches. Try another direction or a stop code.'
    let last:string|undefined
    for(const row of rows){
      const group=row.entry?'Trams in service':'Stops'
      if(group!==last){
        const label=document.createElement('h3')
        label.textContent=last=group
        list.append(label)
      }
      const b=document.createElement('button')
      const note=subtitle(row,this.filter)
      b.className='find-row'
      b.dataset.id=row.entry?.run.uid??row.code
      b.innerHTML=`<span class="line-no" style="background:${colour(row.dir.line)}">${esc(row.dir.line)}</span>
        <span><strong>${esc(title(row))}</strong>${note?`<small>${esc(note)}</small>`:''}</span>
        ${row.entry?icon('drive'):row.covered?icon('walk'):'<small>Map only</small>'}`
      b.onclick=()=>this.pick(row,b)
      list.append(b)
    }
    if(!words.length)addEntrances()
  }
  tap(p:MapSelection|{entry:ActiveRun}){
    if('entry' in p){
      const car=this.cars.find(c=>c.entry===p.entry)
      if(car)this.pick(car)
      return
    }
    const row=this.stops.find(s=>s.dir.key===p.key&&s.index===p.index)
    this.pick(row??this.pages.map.entrances().find(e=>e.x===p.x&&e.z===p.z)??{...p,name:'Map pin'})
  }
  async pick(row:Selection,button?:HTMLButtonElement){
    const {map}=this.pages,g=this.g,detail=requireNode('find-detail')
    this.selected=row
    requireNode('find-place',HTMLInputElement).blur()
    requireNode('find-list').querySelector('[aria-pressed]')?.removeAttribute('aria-pressed')
    const entrance=map.entrances().find(e=>e===row)
    const id=entrance?.entrance??row.entry?.run.uid??row.code
    if(id)button??=Array.from(requireNode('find-list').querySelectorAll('button')).find(b=>b.dataset.id===id)
    button?.setAttribute('aria-pressed','true')
    button?.scrollIntoView({block:'nearest'})
    if(row.dir)this.bar(row.dir)
    map.mark(row)
    const label=row.entry?(row.dir.vehicle?'Board '+trainNames[trainStock(row.dir.line)]+' ':'Board tram ')+row.number:row.dir?.metro?'Plan a ride':'Walk here'
    detail.innerHTML='<strong>'+esc(title(row))+'</strong><p></p><button class="confirm" disabled>'+label+icon('arrow')+'</button>'
    const status=detail.querySelector('p'),go=detail.querySelector('button')
    if(!status||!go)throw Error("Missing map detail controls")
    const shared=row.code?connections(this.directions,row,d=>{
      this.filter=d
      this.bar(d)
      this.list()
      const stop=connectingStop(d.stops,row.code)
      if(stop)this.pick(stop)
      requireNode('find-dir').focus({preventScroll:true})
    }):null
    requireNode('stop-lines').replaceChildren(...(shared?[shared]:[]))
    if(!row.entry&&row.dir?.metro){
      const line=row.dir.metro
      status.textContent=subtitle(row)
      go.disabled=false
      go.onclick=()=>this.pages.planMetro(line,row.index,g.clock)
      return
    }
    status.textContent='Checking the ground…'
    let point:Awaited<ReturnType<typeof landing>>=null
    if(!row.entry){
      try{point=await landing(row,g)}
      catch{status.textContent='City data unavailable. Try again.';go.hidden=true;return}
      // A checked street approach already has a precise landing and bearing.
      if(point&&entrance)point=entrance
      if(!point){
        status.textContent='Map only · No safe walking spot here'
        go.hidden=true
        return
      }
    }
    status.textContent=row.entry?subtitle(row):row.code?[direction(row.dir),platform(row)].filter(Boolean).join(' · '):'On foot · '+clock(g.clock)
    go.disabled=false
    go.onclick=async()=>{
      if(this.selected!==row||!this.pages.live)return
      const save=g.save()
      const options:StartOptions|null=row.entry?rideOptions(g,row):{mode:'walk',key:row.dir?.ride?row.dir.key:row.key??g.key,
        point,time:g.clock,meters:g.meters,parked:save?.parked,displaced:save?.parked?save.displaced:null}
      if(!options){status.textContent='This service is no longer available.';go.disabled=true;return}
      const previous={...g.pose,key:g.key,name:'Previous location'}
      await this.pages.app.start(options)
      if(this.pages.app.playing)this.previous=previous
    }
  }
}
