import {icon} from './glyphs.js'
export {icon}

export type IconName=Parameters<typeof icon>[0]
export function button(action:string,label:string,glyph:IconName,style='tool'){
  return '<button type="button" class="'+style+'" data-do="'+action+'" title="'+label+'" aria-label="'+label+'">'+
    icon(glyph)+(style.includes('text')?'<span>'+label+'</span>':'')+'</button>'
}
export const el=(id:string)=>document.getElementById(id)
export function requireNode(id:string):HTMLElement
export function requireNode<T extends HTMLElement>(id:string,kind:new()=>T):T
export function requireNode(id:string,kind:new()=>HTMLElement=HTMLElement){
  const node=el(id)
  if(!(node instanceof kind))throw new Error('Missing or invalid control #'+id)
  return node
}
export function write(id:string,value:string|number){
  const node=el(id)
  if(node&&node.textContent!==String(value))node.textContent=String(value)
}
export function pressed(el:Element,value:boolean){
  if(el.getAttribute('aria-pressed')!==String(value))el.setAttribute('aria-pressed',String(value))
}
export const present=(node:HTMLElement,show:boolean)=>{if(node.hidden===show)node.hidden=!show}
export const badge='<span class="line-no" id="hud-route"></span>'
export const fields=(choices:readonly (readonly [string|number,string])[],value:string|number)=>choices.map(([id,label])=>'<option value="'+id+'" '+(String(id)===String(value)?'selected':'')+'>'+label+'</option>').join('')
export const scale=(name:string,min:number,max:number,step:number,value:number)=>'<input aria-label="'+name+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" data-setting="'+name+'">'
