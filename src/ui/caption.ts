import {el} from './art.js'

let clear:ReturnType<typeof setTimeout>|undefined
/** A line someone says, in the captions' own place. It takes the place of a notice. */
export function caption(text:string,seconds=4){
  const node=el('speech-caption'),notice=el('notice')
  if(!node)return
  clearTimeout(clear)
  if(notice)notice.hidden=true
  // Each language keeps to its own line when both do not fit on one.
  node.replaceChildren(...text.split(' · ').flatMap((part,i,all)=>{
    const span=document.createElement('span')
    span.textContent=i<all.length-1?part+'\u00a0·':part
    return i?[' ',span]:[span]
  }))
  const shown=node.textContent
  node.hidden=false
  clear=setTimeout(()=>{if(node.textContent===shown){node.textContent='';node.hidden=true}},seconds*1000)
}
