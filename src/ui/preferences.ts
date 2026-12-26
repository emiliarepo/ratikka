import {finite,record} from '../core/rc.js'
import {coarsePointer,recommended,validLevel} from '../render/levels.js'
import {isAppearance,type Appearance} from './appearance.js'
import type {Season,Weather} from '../render/weather.js'
import type {ControlSettings} from './controls.js'
import type {ScoreSettings} from '../audio/score.js'

export type Settings=ScoreSettings & ControlSettings & {
  notebookNotes:boolean
  appearance:Appearance
  season:Season;weather:Weather;live:boolean;time:number|null;graphics:number
  fps:boolean;minimap:boolean;fov:number;reduced:boolean
  contrast:boolean
  muted:boolean;effects:number;calls:boolean;voices:boolean;captions:boolean;speech:number;inspectors:boolean
}
const flags=['muted','invert','contrast','reduced','touch','fps','gamepad','padInvert','padSwap','calls','voices','captions','live','inspectors','notebookNotes','minimap'] as const
const sizes=['fov','volume','effects','music','speech','sensitivity','padSpeed'] as const
export function preference(out:Settings,name:string,value:unknown):boolean {
  if(name==='appearance'&&isAppearance(value)){out.appearance=value;return true}
  if(typeof value==='boolean')for(const key of flags)if(name===key){out[key]=value;return true}
  if(finite(value))for(const key of sizes)if(name===key){out[key]=value;return true}
  if(name==='time'&&(value===null||finite(value)&&value>=0&&value<7*86400)){out.time=value;return true}
  if(name==='graphics'&&validLevel(value)){out.graphics=value;return true}
  if(name==='season'&&(value==='spring'||value==='summer'||value==='autumn'||value==='winter')){out.season=value;return true}
  if(name==='weather'&&(value==='clear'||value==='clouds'||value==='overcast'||value==='mist'||value==='rain'||value==='snow')){out.weather=value;return true}
  if(name==='journeys'&&(value==='off'||value==='sparse'||value==='often')){out.journeys=value;return true}
  return false
}

export const getItem=(k:string):unknown=>{try{const raw=localStorage.getItem('ratikka.v1.'+k);return raw===null?null:JSON.parse(raw)}catch{return null}}
export const putItem=(k:string,v:unknown)=>{try{localStorage.setItem('ratikka.v1.'+k,JSON.stringify(v));return true}catch{return false}}
function readPreferences(qa:boolean){
  const defaults:Settings={
    calls:true,voices:true,captions:true,speech:.88,
    graphics:recommended,fov:66,muted:false,
    volume:.68,effects:1,music:.67,journeys:'sparse',sensitivity:1,invert:false,contrast:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
    touch:coarsePointer,fps:false,season:'summer',weather:'clouds',time:null,live:!qa,appearance:'system',inspectors:true,notebookNotes:true,minimap:true
  }
  const settings={...defaults}
  const savedPreferences=getItem('preferences')
  if(record(savedPreferences)){
    for(const [name,value] of Object.entries(savedPreferences))preference(settings,name,value)
    // Older editions saved every setting together. Anything but their defaults
    // was picked by the player, so it stays.
    if(!('live' in savedPreferences)&&(settings.season!==defaults.season||settings.weather!==defaults.weather))settings.live=false
  }
  return settings
}

// Both startup and play read the same object, even if storage is unavailable.
let current:Settings|undefined
export function preferences(qa=false){return current??=readPreferences(qa)}

export function savePreference(settings:Settings,name:string,value:unknown,today:Pick<Settings,'season'|'weather'>){
  if(!preference(settings,name,value))return false
  if(name==='season'||name==='weather')settings.live=false
  if(name==='live'&&settings.live){
    settings.time=null
    Object.assign(settings,{season:today.season,weather:today.weather})
  }
  if(name==='graphics')putItem('steady',null)
  putItem('preferences',settings)
  if(name==='reduced')document.documentElement.classList.toggle('reduce',settings.reduced)
  return true
}
