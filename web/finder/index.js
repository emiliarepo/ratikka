import {lineBar,connections} from '../linjat/index.js'
import {catalogue,vehicles,search,landing,rideOptions} from './model.js'
import {clock} from '../core/route.js'
import {icon,el} from '../ui/art.js'
import {colour} from '../kartta/network.js'

const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const direction=d=>d.line+' → '+d.destination
const title=row=>row.entry?'Tram '+row.number+' → '+row.dir.destination:row.name
const subtitle=row=>row.entry?(row.entry.stop>=0?'At ':'Next · ')+row.stop.name:
  [row.code,row.name_sv,row.platform&&'Platform '+row.platform].filter(Boolean).join(' · ')

export class Finder{
  constructor(pages){
    this.pages=pages
    this.g=pages.g
    this.directions=catalogue(pages.stage)
    this.stops=this.directions.flatMap(d=>d.stops)
  }
  open(header){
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
    el('atlas').hidden=false
    if(matchMedia('(pointer:coarse)').matches){
      const toggle=document.createElement('button')
      toggle.id='map-sheet'
      toggle.setAttribute('aria-controls','route-bar find-list')
      const expand=open=>{
        screen.classList.toggle('folded',!open)
        toggle.setAttribute('aria-expanded',String(open))
        toggle.innerHTML=(open?'More map':'Find a stop')+icon('down')
      }
      toggle.onclick=()=>expand(screen.classList.contains('folded'))
      page.querySelector('header').append(toggle)
      expand(true)
    }
    const input=el('find-place')
    this.filter=null
    this.bar(this.directions.find(d=>d.key===g.key))
    input.oninput=()=>this.list()
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing)el('find-list').querySelector('button')?.click()
    }
    el('find-kind').onchange=()=>this.list()
    el('find-me').onclick=()=>{
      this.filter=null
      this.bar(this.directions.find(d=>d.key===g.key))
      map.show({key:g.key,frame:'local',point:g.pose})
      this.list()
    }
    if(this.previous)el('find-return').onclick=()=>this.pick(this.previous)
    map.show({key:g.key,frame:'local',point:g.pose})
    this.list()
    this.pages.update()
  }
  bar(current){
    lineBar(el('route-bar'),this.directions,current,d=>{
      this.filter=d
      this.bar(d)
      this.pages.map.line(d?.line??'all',d?.key)
      this.list()
      el('find-dir').focus({preventScroll:true})
    },true)
  }
  list(){
    this.selected=null
    const kind=el('find-kind').value
    const rows=search(kind==='tram'?this.cars:kind==='stop'?this.stops:[...this.cars,...this.stops],
      el('find-place').value,this.filter?.key,this.g.pose)
    const list=el('find-list')
    list.replaceChildren()
    list.scrollTop=0
    this.pages.map.mark(null)
    el('stop-lines').replaceChildren()
    el('find-detail').innerHTML='<p>Walking is available on safe ground in the detailed city.</p>'
    if(!rows.length)list.textContent='No matches. Try another direction or a stop code.'
    let last
    for(const row of rows){
      const group=row.entry?'Trams in service':'Stops'
      if(group!==last){
        const label=document.createElement('h3')
        label.textContent=last=group
        list.append(label)
      }
      const b=document.createElement('button')
      b.className='find-row'
      b.dataset.id=row.entry?.run.uid??row.code
      b.innerHTML=`<span class="line-no" style="background:${colour(row.dir.line)}">${esc(row.dir.line)}</span>
        <span><strong>${esc(title(row))}</strong><small>${esc(subtitle(row))}</small></span>
        ${row.entry?icon('drive'):row.covered?icon('walk'):'<small>Map only</small>'}`
      b.onclick=()=>this.pick(row,b)
      list.append(b)
    }
  }
  tap(p){
    const row=p.entry?this.cars.find(c=>c.entry===p.entry):
      this.stops.find(s=>s.dir.key===p.key&&s.index===p.index)
    if(p.entry&&!row)return
    this.pick(row??{...p,name:'Map pin'})
  }
  async pick(row,button){
    const {map}=this.pages,g=this.g,detail=el('find-detail')
    this.selected=row
    el('find-place').blur()
    el('find-list').querySelector('[aria-pressed]')?.removeAttribute('aria-pressed')
    const id=row.entry?.run.uid??row.code
    button??=id&&[...el('find-list').children].find(b=>b.dataset.id===id)
    button?.setAttribute('aria-pressed','true')
    button?.scrollIntoView({block:'nearest'})
    if(row.dir)this.bar(row.dir)
    map.mark(row)
    const label=row.entry?'Board tram '+row.number:'Walk here'
    detail.innerHTML='<strong>'+esc(title(row))+'</strong><p></p><button class="confirm" disabled>'+label+icon('arrow')+'</button>'
    const status=detail.querySelector('p'),go=detail.querySelector('button')
    const shared=connections(this.directions,row,d=>{
      this.filter=d
      this.bar(d)
      this.list()
      this.pick(d.stops.find(s=>s.code===row.code))
      el('find-dir').focus({preventScroll:true})
    })
    el('stop-lines').replaceChildren(...(shared?[shared]:[]))
    status.textContent='Checking the ground…'
    let point
    if(!row.entry){
      try{point=await landing(row,g)}
      catch{status.textContent='City data unavailable. Try again.';go.hidden=true;return}
      if(!point){
        status.textContent='Map only · No safe walking spot here'
        go.hidden=true
        return
      }
    }
    status.textContent=row.entry?subtitle(row):row.code?row.code+' · '+direction(row.dir):'On foot · '+clock(g.clock)
    go.disabled=false
    go.onclick=async()=>{
      if(this.selected!==row||!this.pages.live)return
      const save=g.save()
      const options=row.entry?rideOptions(g,row):{mode:'walk',key:row.dir?.ride?row.dir.key:row.key??g.key,
        point,time:g.clock,meters:g.meters,parked:save.parked,displaced:save.parked?save.displaced:null}
      if(!options){status.textContent='This service is no longer available.';go.disabled=true;return}
      const previous={...g.pose,key:g.key,name:'Previous location'}
      await this.pages.app.start(options)
      if(this.pages.app.playing)this.previous=previous
    }
  }
}
