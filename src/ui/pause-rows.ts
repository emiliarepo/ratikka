import {button,icon,type IconName} from './art.js'
import {cap} from './keys.js'

type PauseDisplay={kind:'shortcuts';touch:boolean}|{kind:'labeled'}
type PauseRows=Readonly<{
  display:PauseDisplay
  planRide:boolean
  choices?:Readonly<{seats:boolean;takeControls:boolean;bird:boolean}>
  map?:'diagram'
  home?:'plain'
}>

/** Shared action order, with the caller still owning its menu and navigation. */
export function pauseNavigation({display,planRide,choices,map,home}:PauseRows){
  const row=(action:string,label:string,glyph:IconName,key='')=>display.kind==='labeled'
    ?button(action,label,glyph,'text')
    :`<button type="button" data-do="${action}">${icon(glyph)}<span>${label}</span>${key&&!display.touch?'<kbd>'+key+'</kbd>':''}</button>`
  return '<div class="scroll"><nav class="options">'+
    row('back','Resume','play','Esc / '+cap('KeyP'))+
    (planRide?row('ride','Plan a ride','drive'):'')+
    row('map',map==='diagram'?'Line diagram':'City map','map',cap('KeyM'))+row('settings','Settings','settings')+
    (choices?.seats?row('seats','Choose a seat','ride',cap('KeyK')):'')+
    (choices?.takeControls?row('take','Take the controls','cabin',cap('KeyQ')):'')+
    (choices?.bird?row('bird','Bird mode','bird',cap('KeyG')):'')+
    row('help','Controls','key')+
    row('home',home==='plain'?'Return to main menu':'Save and return to menu','alight')+
    '</nav></div>'
}
