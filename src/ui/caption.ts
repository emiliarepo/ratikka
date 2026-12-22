import {el} from './art.js'

let clear:ReturnType<typeof setTimeout>|undefined
/** A line someone says, in the captions' own place. It takes the place of a notice. */
export function caption(text:string,seconds=4){
  const node=el('speech-caption'),notice=el('notice')
  if(!node)return
  clearTimeout(clear)
  if(notice)notice.hidden=true
  node.textContent=text
  node.hidden=false
  clear=setTimeout(()=>{if(node.textContent===text){node.textContent='';node.hidden=true}},seconds*1000)
}
