import {mod,smooth} from '../../core/route.js'
import {seed,sides,V,type Part} from '../people/kit.js'
import type {Anchor} from './figures.js'

export const simonkatu={code:'H0232',along:-8,from:0,to:24,spacing:1.15,
  cast:[['kamppi',0,0],['kamppi',0,0],['kamppi',0,0],['kamppi',0,0]]} as const

const choices=['escape','clock','disco',null] as const
export function pickMoment<T>(pool:readonly T[],key:string,hour:number){
  let salt=Math.floor(hour*2)
  for(const letter of key)salt=Math.imul(salt,31)+letter.charCodeAt(0)
  return pool[seed(salt)%pool.length]
}

// Keep quiet visits latched too. A new service or a clock jump starts a visit.
export function visitChoice<T>(choose:(key:string,hour:number)=>T){
  let choice:T|undefined,lastKey='',lastHour=0
  return (near:boolean,key:string,hour:number)=>{
    if(!near){choice=undefined;return}
    if(choice===undefined||key!==lastKey||Math.abs(hour-lastHour)>.05)
      choice=choose(key,hour)
    lastKey=key
    lastHour=hour
    return choice
  }
}

export function kamppiVisit(){
  return visitChoice((key,hour)=>hour>=8&&hour<22?pickMoment(choices,key,hour):null)
}

export function kamppiActor(a:Anchor,role:typeof choices[number],time:number){
  if(!role||role==='escape'&&(a.i===0||a.i===3)||role==='clock'&&a.i===3)return
  const t=mod(time,6)
  const turn=role==='clock'&&a.i===1?Math.PI*smooth((t-2)/.8)+Math.PI*smooth((t-5)/.8):0
  return {...a,role,yaw:a.yaw+turn}
}

export function kamppiProps(part:Part){
  const phones=part(3,({ball,box})=>{
    box(0x202838,0,.276,0,.255,.033,.05)
    for(const s of sides){
      box(0x202838,.127*s,.2,0,.03,.17,.05)
      ball(0x202838,.131*s,.1,0,.05,.097,.083)
      ball(0x46ffe5,.16*s,.1,0,.033,.073,.064)
    }
  })
  const shopping=part(1,({box,rod})=>{
    box(0xfb3881,0,-.31,0,.32,.35,.17)
    box(0xffcc37,0,-.33,0,.325,.075,.175)
    for(const s of sides)rod(0x442637,new V(),new V(.11*s,-.15,0),.012)
  })
  const dial=part(1,({rod,box})=>{
    rod(0xe74431,new V(0,0,0),new V(0,0,-.065),.235,.235,24)
    rod(0xffefcb,new V(0,0,-.065),new V(0,0,-.075),.208,.208,24)
    for(const s of sides){
      box(0x202838,s*.175,0,-.08,.04,.016,.01)
      box(0x202838,0,s*.175,-.08,.016,.04,.01)
    }
    box(0x202838,0,.068,-.084,.023,.15,.014)
    box(0x202838,-.048,-.03,-.084,.127,.025,.014,0,0,.56)
  })
  const foil=part(3,({ball,rod})=>{
    rod(0x813663,new V(),new V(0,.82,0),.012)
    ball(0xffffff,0,1.08,0,.245,.31,.23)
    ball(0xffffff,-.085,1.21,-.19,.052,.082,.021)
  },'paint')
  return {phones,shopping,foil,dial}
}

export function danceBeat(i:number,t:number){
  const beat=mod(t,4)*2
  return smooth((beat-(i===3?2:0))*3)*smooth((8-beat)*3)
}
