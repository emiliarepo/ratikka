import {el} from '../../ui/art.js'
import {caption} from '../../ui/caption.js'
import {tell} from '../../ui/title.js'
import {cameras} from '../lens.js'
import {roof,type Light} from './cast.js'
import {createCurling} from './curling.js'
import {findHost,type App,type Host} from './host.js'
import {createLokki} from './lokki.js'
import {createSauna} from './sauna.js'

export type Word='sauna'|'lokki'|'curling'
interface Act {update(dt:number,light:Light,host:Host|undefined):void;dispose():void}
export const greetings:Record<Word,readonly [on:string,off:string]>={
  sauna:['Löyly on kohta valmis. · The sauna is nearly ready.','Kiuas on sammutettu. · The stove is out.'],
  lokki:['Katolla on matkustaja ilman lippua. · There is a passenger without a ticket on the roof.','Lokki jäi pois. · The gull has alighted.'],
  curling:['Hyvää peliä. · Good curling.','Kivi on taas ajoneuvo. · The stone is a vehicle again.'],
}

/** What some words do when they are typed during a journey. Nothing here exists before the first of them,
 * and nothing of a word is left once it is typed again. */
export function createAntics(app:App){
  const on=new Map<Word,Act>()
  const say=(fi:string,en:string,seconds=4)=>{if(app.settings.captions)caption(fi+' · '+en,seconds)}
  function notice(text:string){
    const node=el('speech-caption')
    if(node)node.hidden=true
    tell(text,3600)
  }
  function frame(dt:number,light:Light){
    const host=findHost(app)
    roof.value=app.metro?1e6:-1e6
    for(const act of on.values())act.update(Math.min(dt,.1),light,host)
  }
  const make=(word:Word):Act=>word==='sauna'?createSauna(app):word==='lokki'?createLokki(app,say):createCurling(app,say)
  function stop(word:Word){
    on.get(word)?.dispose()
    on.delete(word)
    if(!on.size)app.stage.act.also=undefined
  }
  /** The first letter of this one also changes the camera. */
  function returnCamera(){
    const {metro,stage,game}=app
    if(metro){
      const views=['cab','saloon','exterior'] as const
      if(!metro.journey.walking)metro.choose(views[(views.indexOf(metro.view as typeof views[number])+2)%3])
    }else if(game.walking)stage.lens.next(game)
    else stage.lens.choose(game,cameras[(cameras.findIndex(v=>v===game.view)+cameras.length-1)%cameras.length])
  }
  return {
    on,
    toggle(word:Word){
      if(word==='curling')returnCamera()
      const [begun,ended]=greetings[word]
      if(on.has(word)){
        stop(word)
        return notice(ended)
      }
      if(!findHost(app))return notice('Täällä ei ole mitään kyydissä. · Nothing to ride here. Board first.')
      on.set(word,make(word))
      app.stage.act.also=frame
      notice(begun)
    },
    /** The bell of a vehicle that has none of its own. */
    water(){(on.get('sauna') as ReturnType<typeof createSauna>|undefined)?.pour()},
    reset(){for(const word of [...on.keys()])stop(word)},
  }
}
export type Antics=ReturnType<typeof createAntics>
