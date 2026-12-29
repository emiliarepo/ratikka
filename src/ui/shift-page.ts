import {EARLY,LATE,type DriverShift,type ShiftResult,type Wait} from '../travel/driver-shift.js'
import {clock} from '../core/route.js'
import {icon} from './art.js'
import {head} from './head.js'
import {troubleReport,type Order} from './trouble.js'

export interface FinishedShift {readonly shift:DriverShift;readonly previous:number|null}

export function tripsLabel(trips:number,seconds:number){
  const minutes=Math.round(seconds/60),hours=Math.floor(minutes/60)
  return trips+(trips===1?' trip · ':' trips · ')+(hours?hours+' h ':'')+minutes%60+' min'
}

export const waits:Readonly<Record<Wait,string>>={
  platform:'Waiting for a free platform',signal:'Waiting for the signal',traffic:'Waiting for traffic'
}

/** One short line for the driver: when to leave, or how the timetable is going. */
export function shiftStatus(shift:DriverShift,now:number,wait?:Wait,order?:Order){
  const {departure,lateness,legs,trip}=shift
  const state=order?.first?order.text:departure!==undefined&&now<departure?'Leave '+clock(departure):wait?waits[wait]:order?.text??(
    lateness>LATE?Math.round(lateness/60)+' min late':lateness<-EARLY?'Early':'On time')
  return (legs.length>1?'Trip '+(trip+1)+'/'+legs.length+' · ':'')+state
}

// Passenger feedback, filed under whatever went worst.
const feedback:Readonly<Record<'perfect'|'time'|'smooth'|'doors'|'speed',readonly (readonly [string,string])[]>>={
  perfect:[['Ei huomautettavaa. Yritin kyllä.','Nothing to report. I did try.'],
    ['Kahvi pysyi kupissa. Epäilyttävää.','My coffee stayed in the cup. Suspicious.'],
    ['Nyökkäsin kuljettajalle. En tee sitä usein.','I nodded at the driver. I don’t do that often.']],
  time:[['Ehdin lukea koko Hesarin. Myös kuolinilmoitukset.','I read the whole paper. Obituaries included.'],
    ['Odotin. Sitten odotin lisää. Tuttu tunne.','I waited. Then I waited more. A familiar feeling.'],
    ['Aikataulu oli lähinnä ehdotus.','The timetable was more of a suggestion.']],
  smooth:[['Korvapuustini on nyt ikkunassa.','My cinnamon bun is now on the window.'],
    ['Istuin tuntemattoman syliin. Emme puhuneet siitä.','I sat in a stranger’s lap. We did not discuss it.'],
    ['Seisoin koko matkan. En omasta tahdostani.','I stood the whole way. Not by choice.']],
  doors:[['Näin pysäkkini. Se oli kaunis.','I saw my stop go by. It was beautiful.'],
    ['Ovi pysyi kiinni. Kunnioitan sen päätöstä.','The door stayed shut. I respect its decision.'],
    ['Aioin jäädä pois. Jäin kuitenkin kyytiin.','I planned to get off. I stayed on instead.']],
  speed:[['Lokki jäi jälkeen. Se näytti loukkaantuneelta.','We overtook a gull. It looked offended.'],
    ['Perillä ennen kuin ehdin katua lähtöä.','There before I could regret leaving.'],
    ['Maisema vaihtui ennen kuin ehdin katsoa.','The view changed before I could look at it.']]
}
export function passengerRemark({score,onTime,doors,smooth,speed}:ShiftResult,pick:number){
  const parts=[['time',onTime[1]?onTime[0]/onTime[1]:0],['doors',doors[1]?doors[0]/doors[1]:0],['smooth',smooth/100],['speed',speed/100]] as const
  const lines=feedback[score>=95?'perfect':parts.reduce((worst,part)=>part[1]<worst[1]?part:worst)[0]]
  return lines[Math.floor(pick/60)%lines.length]
}

/** What the driver says about the share of the coffee that is still in the cup. */
export const coffeeArrived=(left:number)=>left>.995?'all the coffee arrived':left>.8?'most of the coffee arrived':left>.4?'half the coffee arrived':'the desk drank the coffee'

export function shiftPage({shift,previous}:FinishedShift){
  const result=shift.result(),{score,onTime,doors,smooth,speed,signals,coffee}=result,{legs}=shift
  const [fi,en]=passengerRemark(result,legs[0].depart[0])
  const best=previous===null||score>previous
  const lines=[...new Set(legs.map(leg=>leg.line))].join(' and ')
  const rows:readonly (readonly [string,string,number])[]=[
    ['On time',onTime.join(' of ')+' stops',onTime[1]?onTime[0]/onTime[1]:0],['Smoothness',smooth+'% · '+coffeeArrived(coffee),smooth/100],
    ['Doors',doors.join(' of ')+' stops',doors[1]?doors[0]/doors[1]:0],['Speed',speed+'%',speed/100],
    ...signals?[['Signals',signals+' passed at stop',0]] as const:[]]
  const trouble=shift.trouble&&troubleReport(shift.trouble)
  return head('Shift done',{over:`Line ${lines} · ${clock(legs[0].depart[0])}–${clock(legs.at(-1)!.arrive.at(-1)!)}`})+`
    <div class="scroll shift-result" tabindex="0"><p class="score-line"><b>${score}</b><span>${best?previous===null?'First score on this line':'New best · was '+previous:'Best '+previous}</span></p>
    <dl>${rows.map(([name,value,share])=>`<div><dt>${name}</dt><dd>${value}</dd><i style="--share:${share.toFixed(3)}"></i></div>`).join('')}</dl>${trouble?`<p class="trouble"><b>Trouble</b>${trouble}</p>`:''}
    <blockquote><p lang="fi">”${fi}”</p><small>${en}</small></blockquote></div>
    <footer><button class="confirm" data-do="another">Another shift${icon('arrow')}</button></footer>`
}
