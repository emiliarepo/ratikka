import {icon} from '../ui/art.js'
import {colour} from '../kartta/network.js'
import {playableLines,reverse,atPlatform} from './model.js'

function button(label,action){
  const b=document.createElement('button')
  b.type='button'
  b.textContent=label
  b.onclick=action
  return b
}
function disc(line){
  const span=document.createElement('span')
  span.className='route-disc'
  span.style.background=colour(line)
  span.textContent=line
  return span
}
const endpoints=d=>d.stops[0].name+' → '+d.stops.at(-1).name
const label=d=>d.line+' → '+d.destination+(d.ride?' · Playable':' · Map only')

function directory(directions,current,choose,platform){
  const dialog=document.createElement('dialog')
  dialog.className='line-book'
  dialog.setAttribute('aria-label','All lines')
  dialog.innerHTML='<header><strong>All lines</strong></header><div class="line-list"></div>'
  if(platform){
    dialog.firstChild.firstChild.textContent=platform
    dialog.setAttribute('aria-label','Routes at '+platform)
  }
  const close=button('Close',()=>dialog.close())
  dialog.firstChild.append(close)
  dialog.onkeydown=e=>e.stopPropagation()
  dialog.onclose=()=>dialog.remove()
  const list=dialog.lastChild
  function select(d){
    dialog.close()
    choose(d)
  }
  if(!platform)list.append(button('Show the whole network',()=>select(null)))
  for(const ride of [true,false]){
    if(!directions.some(d=>d.ride===ride))continue
    const heading=document.createElement('h3')
    heading.textContent=ride?'Playable':'Map only'
    list.append(heading)
    for(const d of directions.filter(d=>d.ride===ride)){
      const row=button('',()=>select(d))
      row.setAttribute('aria-pressed',String(d===current))
      const names=document.createElement('span'),small=document.createElement('small')
      names.textContent='→ '+d.destination
      small.textContent=endpoints(d)
      names.append(small)
      row.append(disc(d.line),names)
      if(d===current)row.insertAdjacentHTML('beforeend',icon('check'))
      list.append(row)
    }
  }
  document.body.append(dialog)
  dialog.showModal()
}

export function lineBar(root,directions,current,choose,live=false){
  const lines=playableLines(directions)
  root.className='line-bar'
  root.innerHTML='<div class="line-strip"><b>Line</b></div><div class="line-facing"></div>'
  const strip=root.firstChild,face=root.lastChild
  const quick=lines.slice(0,3)
  if(current?.ride&&!quick.includes(current.line))quick[2]=current.line
  for(const line of quick){
    const b=button('',()=>choose(current?.line===line&&current.ride?current:directions.find(d=>d.line===line&&d.ride)))
    b.append(disc(line))
    b.setAttribute('aria-label','Line '+line)
    b.setAttribute('aria-pressed',String(current?.line===line&&current.ride))
    strip.append(b)
  }
  const all=button('All lines',()=>directory(directions,current,choose))
  all.setAttribute('aria-haspopup','dialog')
  all.insertAdjacentHTML('beforeend',icon('down'))
  strip.append(all)
  const select=document.createElement('select')
  select.id=live?'find-dir':'route-dir'
  select.setAttribute('aria-label','Line and direction')
  select.add(new Option('All directions',''))
  for(const d of directions)select.add(new Option(label(d),d.key))
  select.value=current?.key??''
  select.onchange=()=>choose(directions.find(d=>d.key===select.value))
  const field=document.createElement('label')
  const sign=document.createElement('span'),small=document.createElement('small'),strong=document.createElement('strong')
  small.textContent=current?(current.ride?'From ':'Map only · ')+current.stops[0].name:'City map'
  strong.textContent=current?'→ '+current.destination:'All directions'
  sign.append(small,strong)
  if(current&&!current.ride)field.append(disc(current.line))
  field.append(sign,select)
  field.insertAdjacentHTML('beforeend',icon('down'))
  face.append(field)
  const opposite=current&&reverse(directions,current)
  if(opposite){
    const swap=button('',()=>choose(opposite))
    if(!live&&current.ride){swap.dataset.do='swap';swap.onclick=null}
    swap.title='Reverse direction'
    swap.setAttribute('aria-label',swap.title)
    swap.innerHTML=icon('swap')
    face.append(swap)
  }
}

export function connections(directions,row,choose){
  const routes=atPlatform(directions,row.code)
  if(routes.length<2)return null
  const bar=button('At this stop',()=>directory(routes,row.dir,choose,row.name))
  bar.className='connections'
  bar.setAttribute('aria-haspopup','dialog')
  const lines=[...new Set([row.dir.line,...routes.map(d=>d.line)])]
  for(const line of lines.slice(0,4))bar.append(disc(line))
  if(lines.length>4)bar.append('+'+(lines.length-4))
  bar.insertAdjacentHTML('beforeend',icon('down'))
  return bar
}
