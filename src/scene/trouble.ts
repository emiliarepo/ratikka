import {Cab} from '../travel/drive.js'
import type {Seen,TroubleCase} from '../travel/trouble/index.js'
import type {DriverShift} from '../travel/driver-shift.js'
import type {Phase} from '../travel/trouble/index.js'
import type {Session} from '../travel/session.js'
import type {Ground} from '../town/ground/spatial.js'
import type {TemporarySignal} from '../town/streets/signals/index.js'
import type {StreetPerson} from '../life/people/index.js'

interface Parts {
  game:Session
  life:{stories?:import('../life/stories.js').Stories;extra:{people:StreetPerson[]}}
  city:{ground:Pick<Ground,'surface'>}
  signals:{temporary?:TemporarySignal}
  winter:{quiet:boolean}
}
/** Metres from the track to a temporary signal, between the tram and the next lane. */
const BESIDE=1.8
/** The last metres of the friend, along the edge of the platform, and how fast they are. */
const RUN=20,PACE=3.4,EDGE=1.9
const FRIEND=9016

/** Does to the tram and the street what the trouble on a shift says. */
export function createTrouble({game,life,city,signals,winter}:Parts){
  let bell=game.lastBellTime,called=false,runner:StreetPerson|undefined
  function run(trouble:TroubleCase|undefined){
    const {people}=life.extra,i=runner?people.indexOf(runner):-1
    if(i>=0)people.splice(i,1)
    runner=undefined
    const left=trouble?.friend
    if(!trouble||left===undefined||left*PACE>RUN)return
    const {side,s}=trouble.route.stops[trouble.trouble.stop]
    const p=trouble.route.pose(s-left*PACE,side*EDGE)
    runner={id:FRIEND,x:p.x,y:city.ground.surface(p.x,p.z,p.y+.3).y,z:p.z,yaw:Math.atan2(-p.tx,-p.tz),speed:PACE,pose:'walk'}
    people.push(runner)
  }
  function apply(trouble:TroubleCase|undefined){
    game.powerless=!!trouble?.dark
    if(game.train instanceof Cab)game.train.jam=trouble?.jammed?.35:0
    // A second surprise can wait until this one is over.
    winter.quiet=!!trouble&&trouble.phase!=='over'
    run(trouble)
    if(trouble?.trouble.kind!=='signal'||trouble.phase==='ahead')signals.temporary=undefined
    else signals.temporary??=trouble.route.pose(trouble.trouble.from,BESIDE)
  }
  return {
    /** The driver calls the control centre. */
    call(){called=true},
    /** One frame of a shift. Returns the new phase when something happened, and the seconds it cost. */
    update({trouble,trip}:DriverShift,dt:number,held:boolean):{news?:Phase;lost:number}{
      const {train}=game,rang=game.lastBellTime!==bell
      bell=game.lastBellTime
      if(!trouble||!(train instanceof Cab))return {lost:0}
      const speed=Math.abs(train.speed)
      const seen:Seen={leg:trip,s:train.s,speed,acceleration:train.acceleration,stop:train.dockingStop(),
        doors:train.open?'open':train.doors>0?'closing':'shut',rang,called,held}
      called=false
      const before=trouble.phase
      const lost=trouble.lost(dt,speed),news=trouble.update(dt,seen)
      apply(trouble)
      if(before==='ahead'&&news&&news!=='over')life.stories?.action('fault',game.clock)
      if(news==='over'&&trouble.ending==='ran')game.passSignal()
      return {news,lost}
    },
    clear(){apply(undefined);called=false}
  }
}
