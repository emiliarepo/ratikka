import {button,icon,type IconName} from './art.js'

type PauseDisplay={kind:'shortcuts';touch:boolean}|{kind:'labeled'}
type PauseRows=Readonly<{
  display:PauseDisplay
  changeTrip:boolean
  choices?:Readonly<{seats:boolean;takeControls:boolean;bird:boolean;night?:boolean}>
  diagram?:boolean
  home?:'plain'
}>

/** Shared action order, with the caller still owning its menu and navigation. */
export function pauseNavigation({display,changeTrip,choices,diagram,home}:PauseRows){
  const row=(action:string,label:string,glyph:IconName,key='')=>display.kind==='labeled'
    ?button(action,label,glyph,'text')
    :`<button type="button" data-do="${action}">${icon(glyph)}<span>${label}</span>${key&&!display.touch?'<kbd>'+key+'</kbd>':''}</button>`
  return '<div class="scroll"><nav class="options">'+
    row('back','Resume','play','Esc / P')+
    (changeTrip?row('trip','Change trip','map','M'):'')+
    (diagram?row('metro','Stops and times','metro'):'')+row('settings','Settings','settings')+
    (choices?.seats?row('seats','Choose a seat','ride','K'):'')+
    (choices?.takeControls?row('take','Take the controls','cabin','Q'):'')+
    (choices?.bird?'<div class="pair">'+row('bird','Bird','bird','G')+row('photo','Photo','lens','N')+'</div>':'')+
    (choices?.night?row('night','A night in 15 seconds','clock'):'')+
    (display.kind==='shortcuts'?row('notebook','Spotter’s notebook','notebook'):'')+
    row('help','Controls','key')+
    row('home',home==='plain'?'Return to menu':'Save and return to menu','alight')+
    '</nav></div>'
}
