import {getItem,preferences,savePreference,type Settings} from './preferences.js'
import type {Today} from '../render/helsinki.js'
import {Dialogs,pageKey} from './dialogs.js'
import {Sightings} from './sightings.js'

export function earlyPages(today:Today,update:(s:Settings,key:string)=>void){
  const settings=preferences()
  const dialogs:Dialogs=new Dialogs({
    today,settings,notebook:new Sightings(getItem('notebook')),hasMetro:true,
    setting(name,value){
      if(!savePreference(settings,name,value,today))return
      update(settings,name)
    }
  })
  return {dialogs,pageKey}
}
