import {icon} from '../ui/glyphs.js'
import {colour} from '../kartta/palette.js'
import {playableLines,reverse,atPlatform,matches,type Direction} from './model.js'

function button(label:string,action?:()=>void){
  const b=document.createElement('button')
  b.type='button'
  b.textContent=label
  if(action)b.onclick=action
  return b
}

function disc(line:string){
  const span=document.createElement('span')
  span.className='route-disc'
  span.style.background=colour(line)
  span.textContent=line
  return span
}

function directory<T extends Direction>(directions:readonly T[],current:T|null,choose:(d:T|null)=>void,platform?:string){
  const dialog=document.createElement('dialog')
  dialog.className='line-book'
  dialog.setAttribute('aria-labelledby','line-heading')
  const header=document.createElement('header'),heading=document.createElement('h2')
  heading.id='line-heading'
  heading.textContent=platform||'Choose a line'
  const close=button('',()=>dialog.close())
  close.setAttribute('aria-label','Close line list')
  close.innerHTML=icon('close')
  header.append(heading,close)
  dialog.append(header)
  const search=document.createElement('input')
  if(!platform){
    search.type='search'
    search.setAttribute('aria-label','Find a line or stop')
    search.placeholder='Line number, stop or destination'
    search.autocomplete='off'
    search.spellcheck=false
    dialog.append(search)
  }
  dialog.onkeydown=e=>e.stopPropagation()
  dialog.onclose=()=>dialog.remove()
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const box=dialog.getBoundingClientRect()
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close()
  }
  const list=document.createElement('div')
  list.className='line-list'
  dialog.append(list)
  function select(d:T|null){
    dialog.close()
    choose(d)
  }
  const rows=directions.map(d=>{
    const row=button('',()=>select(d))
    row.value=d.key
    row.dataset.key=d.key
    row.setAttribute('aria-pressed',String(d.key===current?.key))
    const names=document.createElement('span'),small=document.createElement('small')
    names.textContent=d.destination
    small.textContent='From '+d.stops[0].name
    names.append(small)
    row.append(disc(d.line),names)
    if(d.key===current?.key)row.insertAdjacentHTML('beforeend',icon('check'))
    return {d,row}
  })
  function render(){
    const visible=search.value.trim()?rows.filter(({d})=>matches(d,search.value)):rows
    list.replaceChildren()
    for(const ride of [true,false]){
      const group=visible.filter(({d})=>d.ride===ride)
      if(!group.length)continue
      const title=document.createElement('h3')
      title.textContent=ride?'Playable lines':'Map only'
      list.append(title,...group.map(({row})=>row))
    }
    if(!visible.length){
      const empty=document.createElement('p')
      empty.textContent='No lines found. Try a stop name or line number.'
      empty.setAttribute('role','status')
      list.append(empty)
    }
    list.scrollTop=0
  }
  if(!platform){
    const overview=button('Whole network',()=>select(null))
    overview.className='line-network'
    overview.insertAdjacentHTML('afterbegin',icon('map'))
    dialog.append(overview)
    search.oninput=render
    search.onkeydown=e=>{
      if(e.isComposing)return
      if(e.key==='ArrowDown'||e.key==='Enter'){
        e.preventDefault()
        const first=list.querySelector('button')
        if(e.key==='ArrowDown')first?.focus()
        else first?.click()
      }
    }
  }
  list.onkeydown=e=>{
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return
    const buttons=Array.from(list.querySelectorAll('button'))
    const index=buttons.findIndex(b=>b===document.activeElement)
    e.preventDefault()
    if(index===0&&e.key==='ArrowUp'&&!platform)search.focus()
    else buttons[index+(e.key==='ArrowUp'?-1:1)]?.focus()
  }
  render()
  document.body.append(dialog)
  dialog.showModal()
  if(!platform&&matchMedia('(pointer:fine)').matches)search.focus({preventScroll:true})
}

export function lineBar<T extends Direction>(root:HTMLElement,directions:readonly T[],current:T|null,choose:(d:T|null)=>void,live=false){
  const lines=playableLines(directions)
  const open=()=>directory(directions,current,choose)
  root.className='line-bar'
  const strip=document.createElement('div'),face=document.createElement('div')
  strip.className='line-strip'
  face.className='line-facing'
  root.replaceChildren(strip,face)
  const quick=lines.slice(0,3)
  if(current?.ride&&!quick.includes(current.line))quick[2]=current.line
  const label=document.createElement('b')
  label.textContent='Line'
  strip.append(label)
  for(const line of quick){
    const d=current?.line===line&&current.ride?current:directions.find(row=>row.line===line&&row.ride)
    if(!d)continue
    const b=button('',()=>choose(d))
    b.append(disc(line))
    b.setAttribute('aria-label','Line '+line)
    b.setAttribute('aria-pressed',String(d.key===current?.key))
    strip.append(b)
  }
  const all=button('All lines',open)
  all.setAttribute('aria-haspopup','dialog')
  all.insertAdjacentHTML('beforeend',icon('down'))
  strip.append(all)
  const field=button('',open)
  field.className='line-choice'
  field.id=live?'find-dir':'route-dir'
  field.value=current?.key??''
  field.setAttribute('aria-haspopup','dialog')
  const sign=document.createElement('span'),small=document.createElement('small'),strong=document.createElement('strong')
  small.textContent=current?(current.ride?'From ':'Map only · ')+current.stops[0].name:'City map'
  strong.textContent=current?'→ '+current.destination:'Whole network'
  sign.append(small,strong)
  if(current&&!current.ride)field.append(disc(current.line))
  field.append(sign)
  field.insertAdjacentHTML('beforeend',icon('down'))
  face.append(field)
  const opposite=current&&reverse(directions,current)
  if(opposite){
    const swap=button('')
    if(!live&&current.ride)swap.dataset.do='swap'
    else swap.onclick=()=>choose(opposite)
    swap.title='Reverse direction'
    swap.setAttribute('aria-label',swap.title)
    swap.className='line-swap'
    swap.innerHTML=icon('swap')
    face.append(swap)
  }
}

export function connections<T extends Direction>(directions:readonly T[],row:{code:string,dir:T,name:string},choose:(d:T)=>void){
  const routes=atPlatform(directions,row.code)
  if(routes.length<2)return null
  const bar=button('At this stop',()=>directory(routes,row.dir,d=>{if(d)choose(d)},row.name))
  bar.className='connections'
  bar.setAttribute('aria-haspopup','dialog')
  const lines=[...new Set([row.dir.line,...routes.map(d=>d.line)])]
  for(const line of lines.slice(0,4))bar.append(disc(line))
  if(lines.length>4)bar.append('+'+(lines.length-4))
  bar.insertAdjacentHTML('beforeend',icon('down'))
  return bar
}
