import {clean} from './map/network.js'
import {LAYERS,type Kind,type Phase,type TroubleCase} from '../travel/trouble/index.js'
import type {Prompt} from './prompt.js'

const metres=(m:number)=>Math.ceil(m/20)*20+' m'
const numbers=['no','one','two','three','four','five','six','seven']
const name=({route}:TroubleCase,stop:number)=>clean(route.stops[stop]?.name??'')
/** How fast a driver may pass a closed stop and a signal at stop, in km/h. */
const PAST_STOP=15,PAST_SIGNAL=10

const calls:Readonly<Record<Kind,(trouble:TroubleCase,phase:Phase)=>string|undefined>>={
  wire(t,phase){
    const {stop}=t.trouble
    if(phase==='told')return `Control centre: the wire has no power between ${name(t,stop)} and ${name(t,stop+1)}. Get up to speed and roll through.`
    if(phase==='eased')return 'Control centre: we found a fuse. It was in the drawer marked “Not fuses”.'
  },
  closed(t,phase){
    if(phase==='told')return `Control centre: do not stop at ${name(t,t.trouble.stop+1)}. The bench has been painted. It is not ready to talk about it. Ring and pass at ${PAST_STOP} km/h.`
  },
  friend(t,phase){
    if(phase==='on')return 'A passenger is holding door 3. A friend is just coming. The friend has been just coming since 2019. Open the doors and wait, or ring the bell.'
    if(phase==='over'&&t.ending==='waited')return 'The friend is on board. Nobody mentions 2019.'
    if(phase==='over'&&t.ending==='left')return 'The passenger lets go of the door. The door says nothing.'
  },
  cake(t,phase){
    if(phase==='on')return `There is a cake on board. ${LAYERS} layers. It has a ticket to ${name(t,t.trouble.stop+2)}. Power and brake in small touches.`
  },
  signal(t,phase){
    if(phase==='told')return `Control centre: a temporary signal before ${name(t,t.trouble.stop+1)} is stuck at stop. It has been temporary since 2014. Stop in front of it and call us.`
    if(phase==='asked')return 'Control centre: one moment. We are asking the signal.'
    if(phase==='eased')return `Control centre: it will not discuss it. Pass at ${PAST_SIGNAL} km/h. Do not look at it.`
  }
}
/** What the driver hears when a trouble moves on, or nothing when there is nothing to add. */
export const troubleCall=(trouble:TroubleCase,phase:Phase)=>calls[trouble.trouble.kind](trouble,phase)

export interface Order {readonly text:string;/** It matters more than the departure time. */readonly first:boolean}
/** The short order that stays on the sign until it is carried out. */
export function troubleOrder(trouble:TroubleCase,s:number):Order|undefined{
  const {phase,trouble:{kind,stop}}=trouble,left=metres(trouble.left(s))
  if(phase==='ahead'||phase==='over')return
  if(kind==='wire')return phase==='eased'?undefined:{text:phase==='told'?'Power ends in '+left:'No power for '+left,first:false}
  if(kind==='closed')return {text:`Pass ${name(trouble,stop+1)} at ${PAST_STOP} km/h`,first:phase==='on'}
  if(kind==='cake')return {text:`Cake · ${trouble.layers} of ${LAYERS} layers`+(trouble.leans?' · leaning':''),first:false}
  if(kind==='friend')return {text:phase==='on'?'Open and wait, or ring':`Friend here in ${Math.ceil((trouble.friend??0)/5)*5} s`,first:true}
  return {text:phase==='told'?'Signal at stop in '+left:phase==='eased'?`Pass the signal at ${PAST_SIGNAL} km/h`:phase==='asked'?'Wait for an answer':'Call the control centre',first:phase!=='told'}
}
/** The action the trouble offers through the one prompt. */
export function troublePrompt(trouble:TroubleCase,s:number,speed:number):Prompt|undefined{
  const offer=trouble.offer(s,speed)
  return offer==='bell'?{action:'bell',label:'Ring the bell'}:offer==='call'?{action:'transfer',label:'Call control centre'}:undefined
}

/** One line for the report at the end of the shift. */
export function troubleReport(t:TroubleCase){
  const {ending,kmh,layers,trouble:{kind,stop,from,to}}=t
  switch(ending){
    case 'rolled':return `Rolled ${Math.round(to-from)} m without power, never below ${kmh} km/h. The wire has not apologised.`
    case 'stranded':return 'Stopped under a dead wire. The passengers looked at each other, briefly.'
    case 'passed':return `Passed ${name(t,stop+1)} at ${kmh} km/h${t.rang?'':' without ringing'}. `+(kmh>PAST_STOP?'The paint is now on both sides of the bench.':
      t.rang?'The people at the stop nodded. The bench is drying.':'The bench was startled.')
    case 'stopped':return `Stopped at ${name(t,stop+1)} anyway. Somebody is now part of the bench.`
    case 'waited':return 'Waited for the friend. They did not say thank you, but they thought it.'
    case 'left':return 'Left without the friend. They are still just coming.'
    case 'delivered':return layers===LAYERS?'The cake arrived with all seven layers. It has asked for the same driver on the way back.':
      layers?`The cake arrived with ${numbers[layers]} layer${layers===1?'':'s'}. The rest is on seat 14 and is doing well.`:'The cake arrived as an idea. Seat 14 is not available.'
    case 'permitted':return `Passed the signal at ${kmh} km/h, with permission. `+(kmh>PAST_SIGNAL?'It felt the wind.':'It stands by its decision.')
    case 'ran':return 'Passed the signal without asking. It has noticed.'
    case 'missed':return kind==='friend'?`The friend was at ${name(t,stop)}. The tram was not, for long.`:
      kind==='cake'?`The cake is still at ${name(t,stop)}. It had a ticket.`:undefined
    default:return undefined
  }
}
