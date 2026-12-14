// A 24-unit pen grid shared by trackside hints, the menu and touch controls.
const glyphs={
  bird:'M2 7q7 1 10 7Q15 6 22 5q-7 4-9 13h-2Q9 11 2 7Z',
  drive:'M5 18V8C5 5.2 6.7 4 9 4h6c2.3 0 4 1.2 4 4v10q0 1-1 1H6q-1 0-1-1ZM5 13h14M8 16h1m6 0h1M9 19l-2.5 3m8.5-3 2.5 3M12 4l4-2H8',
  ride:'M6 4.5a2 2 0 1 1 4 0 2 2 0 1 1-4 0ZM6 9l2 5q.5 1 2 1h6l3 5M3 9l2 7q.5 2 3 2h6m-5 0v3H6m3 0h3m-2-12 3 2h4',
  walk:'M12 4a1.8 1.8 0 1 0 3.6 0A1.8 1.8 0 1 0 12 4ZM5 13l1.5-3.5L12 7l4 4 3.7 1M12 7l-2 7 4.6 2.6L16 22m-6-8-1 4-4.5 4',
  settings:'M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11M9 4v4m4-2a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-8 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9.1 9a3 3 0 1 1 4.7 2.5c-1.6 1-1.8 1-1.8 2.4m0 3.2v.1',
  arrow:'M3.5 12H20m-6.5-6.5L20 12l-6.5 6.5',
  back:'M20 12H4m6.5-6.5L4 12l6.5 6.5',
  next:'m9 5 7 7-7 7',
  down:'m6 9 6 6 6-6',
  swap:'M4 8h16l-4-4m4 12H4l4 4',
  close:'m5 5 14 14m0-14L5 19',
  speaker:'M3 9h4l5-4v14l-5-4H3Zm13 0q3 3 0 6m2.8-9q6 6 0 12',
  mute:'M3 9h4l5-4v14l-5-4H3Zm13 0 6 6m0-6-6 6',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6v6l4 2',
  continue:'M3.5 10a8.6 8.6 0 1 1 1 6M3 4v6h6m3-3v5l3 2',
  pin:'M12 22C10 19 4.5 14 4.5 9.5a7.5 7.5 0 1 1 15 0C19.5 14 14 19 12 22ZM15 9.5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  map:'M3 5.5 9 3l6 2.5L21 3v15.5L15 21l-6-2.5L3 21ZM9 3v15.5M15 5.5V21',
  lens:'M3 7h4l1.7-3h6.6L17 7h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  cabin:'M3 18V8q0-4 4-4h10q4 0 4 4v10ZM3 14h18M10 17v-1h4v1M6 20l-1 2m13-2 1 2',
  full:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5',
  pause:'M7 5v14m10-14v14',
  play:'M7 4v16l13-8Z',
  bell:'M9 19a3 3 0 0 0 6 0M5 14l-2 2h18l-2-2v-3q0-7-7-7t-7 7ZM11 3h2M3 5 5 3m14 0 2 2',
  door:'M3 21V6q0-3 3-3h12q3 0 3 3v15ZM12 3v18M6 7h3v6H6Zm9 0h3v6h-3Z',
  alight:'M11 4H4v16h7m-1-8h11m-4-4 4 4-4 4',
  board:'M13 4h7v16h-7M3 12h12m-4-4 4 4-4 4',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2m10-10h-2M4 12H2M5 5l1 1m12 12 1 1m0-14-1 1M6 18l-1 1',
  cloud:'M6 18a4.25 4.25 0 0 1-.2-8.5A6.6 6.6 0 0 1 18.7 11 3.6 3.6 0 0 1 18 18Z',
  forward:'M4 6v12l8-6Zm9 0v12l8-6Z',
  reset:'M20 8l-1-1a8.5 8.5 0 1 0 .4 9.3M20 3v6h-6',
  check:'m4 12 5 5L20 6',
  key:'M2 5h20v14H2Zm4 4h.3m3.7 0h.3m3.7 0h.3m3.7 0h.3M6 12h.3m3.7 0h.3m3.7 0h.3m3.7 0h.3M8 15h8',
  stop:'M3 12h18M12 3v18',
  edit:'M4 21l1-5L18 3l3 3L8 19Zm11-15 3 3',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v6M12 7v.25'
}
export function icon(name){
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(name==='pause'?4:1.75)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[name]+'"/></svg>'
}

export function button(action,label,glyph=action,style='tool'){
  return '<button type="button" class="'+style+'" data-do="'+action+'" title="'+label+'" aria-label="'+label+'">'+
    icon(glyph)+(style.includes('text')?'<span>'+label+'</span>':'')+'</button>'
}
export const el=id=>document.getElementById(id)
export function write(id,value){
  const node=el(id)
  if(node&&node.textContent!==String(value))node.textContent=value
}
export function pressed(el,value){
  if(el.getAttribute('aria-pressed')!==String(value))el.setAttribute('aria-pressed',String(value))
}
export const present=(node,show)=>{if(node.hidden===show)node.hidden=!show}
export const badge='<span class="line-no" id="hud-route"></span>'
export const fields=(choices,value)=>choices.map(([id,label])=>'<option value="'+id+'" '+(String(id)===String(value)?'selected':'')+'>'+label+'</option>').join('')
export const scale=(name,min,max,step,value)=>'<input aria-label="'+name+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" data-setting="'+name+'">'
