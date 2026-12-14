export type Appearance='system'|'light'|'dark'

export function isAppearance(value:unknown):value is Appearance{
  return value==='system'||value==='light'||value==='dark'
}

interface SchemeDevice {
  readonly matches:boolean
  addEventListener(type:'change',listener:()=>void):void
  removeEventListener(type:'change',listener:()=>void):void
}

type Theme=Exclude<Appearance,'system'>

function paint(current:Theme){
  const root=document.documentElement
  root.dataset.theme=current
  const chrome=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if(chrome)chrome.content=current==='dark'?'#0c2024':'#102e32'
}

export function appearance(initial:Appearance,device:SchemeDevice,render:(theme:Theme)=>void=paint){
  let choice=initial,active:Theme|undefined
  function apply(){
    const current=choice==='system'?(device.matches?'dark':'light'):choice
    if(active===current)return
    active=current
    render(current)
  }
  device.addEventListener('change',apply)
  apply()
  return {
    set(next:Appearance){choice=next;apply()},
    dispose(){device.removeEventListener('change',apply)}
  }
}
