export type Way='up'|'down'|'left'|'right'
interface Box {left:number;right:number;top:number;bottom:number}

const gap=(a:number,b:number,c:number,d:number)=>Math.max(0,c-b,a-d)

/** The closest box in one direction. A box in the same row or column comes before a nearer one that is off to the side. */
export function neighbour(from:Box,boxes:readonly Box[],way:Way){
  let best=-1,score=Infinity
  const upright=way==='up'||way==='down'
  boxes.forEach((b,i)=>{
    const ahead=way==='up'?from.top-b.bottom:way==='down'?b.top-from.bottom:way==='left'?from.left-b.right:b.left-from.right
    if(ahead<-3)return
    const aside=upright?gap(from.left,from.right,b.left,b.right):gap(from.top,from.bottom,b.top,b.bottom)
    if(!upright&&aside)return
    const middle=upright?Math.abs(from.left+from.right-b.left-b.right)/2:0
    const value=ahead+aside*2+middle*.05
    if(value<score){score=value;best=i}
  })
  return best
}

export function tabStops(root:HTMLElement){
  return Array.from(root.querySelectorAll<HTMLElement>('button,input,select,summary,a[href],[tabindex="0"]'))
    .filter(n=>n.getClientRects().length&&!n.matches(':disabled,[aria-disabled=true]'))
}

/** Move the focus inside a page of head, scrolling middle and footer. Hidden rows of the middle come before the footer. */
export function step(page:HTMLElement,way:Way){
  const nodes=tabStops(page).filter(n=>!n.matches('canvas'))
  const active=document.activeElement
  const current=active instanceof HTMLElement&&nodes.includes(active)?active:null
  if(!current){
    // A page opens on its title. The first press reaches its first control, not Back or Close.
    (nodes.find(n=>!n.closest('header'))??nodes[0])?.focus()
    return nodes.length>0
  }
  const middle=page.querySelector('.scroll')
  const region=(n:Element)=>middle?.contains(n)?1:middle&&middle.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_PRECEDING?0:2
  const own=region(current),delta=way==='down'?1:-1
  const order=way==='left'||way==='right'?[own]:[own,own+delta,own+2*delta]
  for(const id of order){
    const group=nodes.filter(n=>n!==current&&region(n)===id)
    const box=current.getBoundingClientRect()
    // A row scrolled under the footer still leads to the footer.
    const from=id===own?box:{left:box.left,right:box.right,top:delta>0?-1e5:1e5,bottom:delta>0?-1e5:1e5}
    const i=neighbour(from,group.map(n=>n.getBoundingClientRect()),way)
    if(i<0)continue
    group[i].focus({preventScroll:true})
    group[i].scrollIntoView({block:'nearest'})
    return true
  }
  return false
}
