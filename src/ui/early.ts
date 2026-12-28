import {getItem,preferences,savePreference,type Settings} from './preferences.js'
import type {Today} from '../render/helsinki.js'
import {Dialogs,pageKey} from './dialogs.js'
import {Score} from '../audio/score.js'
import {tell,type MenuControls} from './title.js'
import {watchMenuPad,menuAction} from './gamepad/index.js'
import {Sightings} from './sightings.js'

export function earlyPages(today:Today,title:MenuControls,back:()=>void,update:(s:Settings,key:string)=>void,lastSessions?:string){
  const settings=preferences()
  const score=new Score(settings)
  let context:AudioContext|undefined
  const dialogs:Dialogs=new Dialogs({
    today,settings,lastSessions,score,notebook:new Sightings(getItem('notebook')),hasMetro:true,
    setting(name,value){
      if(!savePreference(settings,name,value,today))return
      score.configure()
      update(settings,name)
    }
  })
  const early={dialogs,pageKey,
    preview(track?:string){
      if(settings.muted||!settings.volume||!settings.music)return tell('Turn up music and master volume to listen.')
      try{
        context??=new AudioContext()
        score.attach(context)
        void context.resume().catch(()=>tell('Audio is unavailable in this browser.'))
        score.preview(track)
        dialogs.scoreButtons()
      }catch{tell('Audio is unavailable in this browser.')}
    },
    dispose(){stop();score.dispose();void context?.close()}
  }
  const stop=watchMenuPad(action=>{
    if(settings.gamepad!==false&&document.getElementById('load')?.hidden)menuAction({title,pages:early.dialogs,back},action)
  })
  return early
}
