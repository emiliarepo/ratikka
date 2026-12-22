import type {procession} from './etela.js'
export type Anchor=Parameters<typeof procession>[0]
type FigureActor=Anchor|NonNullable<ReturnType<typeof procession>>

import {accessories,adultScale,wardrobe} from './sattuma.js'
import {cargo,reachFor} from './etela.js'
import {transform,sides,V,type Part} from '../people/kit.js'
import {isStreetRole,streetProps} from './street.js'
import {kamppiProps,danceBeat} from './kamppi.js'
import {mod,smooth} from '../../core/route.js'

const white=0xffffff,ink=0x202838,cream=0xffefd0
const palette=[0xcc543c,0x275779,0x26857e,0xe29e32,0xad4260]
const skins=[0xe9ad85,0x9c5e40,0xffcb9a,0xe5a77b,0xf5bd92]
const hairs=[0x4c3429,0x251d1e,0xba793e,0x432d24,0xe6b35a]

// Feet on y=0, facing -Z. Rigid details share one instance per moving part.
export function figures(part:Part){
  const props=accessories(part),{phones,shopping,foil,dial}=kamppiProps(part)
  const body=part(5,({loft,ball,box})=>{
    loft(white,[[.75,.194,.155],[.78,.197,.16],[1,.17,.138],[1.22,.21,.15],[1.28,.19,.12],[1.34,.09,.08]])
    ball(white,0,1.25,.102,.164,.1,.104)
    box(0xe4dbce,0,1.004,-.146,.014,.45,.014)
    for(const s of sides)box(0xb7b4af,.11*s,.91,-.12,.014,.14,.02,0,-s*.55,s*.46)
  })
  const lower=part(5,({rod,ball})=>{
    for(const s of sides){
      const x=.105*s,z=.043*s
      ball(0x756e68,x,.005,z-.045,.119,.005,.172)
      const knee=new V(x,.44,z*.54-.037)
      rod(0x32405a,new V(x,.09,z),knee,.071,.08)
      rod(0x32405a,knee,new V(x*.85,.85,0),.081,.095)
      ball(0x32405a,knee.x,knee.y,knee.z,.08,.08,.08)
      ball(ink,x,.086,z-.04,.087,.072,.149)
      ball(0xc9c7bc,x,.03,z-.045,.091,.031,.153)
    }
  })
  const head=part(5,({ball,box})=>{
    ball(white,0,.1,0,.103,.133,.107)
    ball(white,0,.081,-.099,.02,.025,.02)
    for(const s of sides)ball(0xa34b45,s*.012,.045,-.096,.016,.005,.006,0,0,s*.31)
    for(const s of sides){
      ball(white,.102*s,.087,0,.016,.028,.02)
      ball(0x39251d,.04*s,.109,-.097,.011,.01,.006)
      box(0x673f30,s*.041,.134,-.094,.038,.007,.008,0,-s*.33)
    }
  })
  const hair=part(5,({ball})=>{
    ball(white,0,.18,.012,.115,.08,.119)
    ball(white,0,.113,.063,.109,.106,.07)
    ball(white,-.044,.17,-.064,.067,.04,.05,0,0,.39)
  })
  const trim=part(3,({ball,box})=>{
    ball(white,0,1.311,0,.155,.069,.154)
    box(white,-.074,1.157,-.171,.087,.313,.033,.08,0,-.17)
  })
  const specs=part(2,({box,ball})=>{
    box(ink,0,.12,-.106,.17,.011,.01)
    for(const s of sides)ball(0x334451,s*.046,.107,-.101,.039,.028,.011,0,-s*.3)
  })
  const ponytail=part(2,({ball})=>{
    ball(white,0,.182,.128,.071,.072,.076)
    ball(white,0,.081,.144,.065,.132,.064,-.21)
  })
  const cap=part(5,({loft,ball})=>{
    loft(white,[[.154,.121,.126],[.184,.124,.128],[.23,.106,.107],[.269,.051,.056]])
    ball(white,0,.274,0,.039,.037,.039)
  })
  const vest=part(4,({loft})=>{
    loft(0xe2f530,[[.77,.217,.18],[1.03,.198,.17],[1.235,.226,.173],[1.31,.148,.125]])
    for(const y of [.83,.93])loft(0xe1e7de,[[y,.221,.184],[y+.044,.218,.183]])
  })
  const sleeve=part(20,({loft,ball})=>{
    loft(white,[[-.298,.062,.062],[0,.077,.077]],8)
    ball(white,0,0,0,.077,.077,.077)
  })
  const hand=part(10,({ball})=>{
    ball(white,0,-.045,0,.048,.083,.05)
    ball(white,0,-.019,-.045,.032,.043,.028)
  })
  const finger=part(3,({ball})=>ball(white,0,-.138,-.019,.016,.076,.018))
  const ears=part(2,({rod})=>{
    for(const s of sides){
      const a=new V(.038*s,.224,0),b=new V(.16*s,.362,0),c=new V(.132*s,.144,0)
      rod(white,a,b,.018);rod(white,b,c,.018);rod(white,c,a,.014)
    }
  },'lamp')
  const bag=part(3,({box,ball,rod})=>{
    box(white,0,.39,0,.44,.66,.29)
    for(const s of sides){
      for(const k of sides)ball(ink,s*.163,.055,k*.103,.046,.054,.042)
      rod(0xafb6b9,new V(s*.091,.699,0),new V(s*.091,.996,0),.014)
      box(0xb9c9c4,s*.143,.389,-.151,.019,.592,.01)
    }
    box(ink,0,.996,0,.222,.036,.038)
    box(cream,.044,.588,-.154,.115,.066,.01,0,0,-.22)
  })
  const model=part(1,({box,rod})=>{
    box(0x0b7552,0,0,0,.665,.162,.148)
    box(0xffcf47,0,.082,0,.678,.025,.16)
    box(ink,0,-.074,0,.641,.039,.133)
    for(const s of sides){
      for(let j=-3;j<=3;j++)box(0x172b3b,j*.09,.027,s*.076,.073,.071,.009)
      box(0x202937,s*.334,.025,0,.01,.073,.125)
      box(cream,s*.337,-.031,0,.011,.02,.107)
      rod(ink,new V(0,.09,0),new V(s*.104,.176,0),.009)
    }
    box(ink,0,.176,0,.227,.014,.027)
  })

  const carry=cargo(part,bag),street=streetProps(part)
  return (actor:FigureActor,t:number,sinceBell:number,season:string)=>{
    const {role,i,x,y,z,yaw}=actor
    const outfit=wardrobe(role,season)
    const waving=role==='wave',lit=role==='ears'||role==='sleepy',toy=role==='model'
    const watching=role==='watcher'||role==='child'
    const small=role==='child'||waving||lit||toy,scale=small?.69+i%3*.034:adultScale(i)
    const local=isStreetRole(role)
    const person=local?(role.charCodeAt(0)+role.length+i)%5:watching?(Math.floor(Math.abs(x)/8)+i)%5:i
    const skin=skins[person],coat=outfit.coat??palette[person],phase=t*1.72+i*2.7
    const guide=role==='guide',visitor=role==='visitor'||outfit.traveller,old=role==='grandad'
    const pulse=smooth((Math.sin(t*1.3-i*.36)+.55)*2)
    const response=waving&&sinceBell>=0?smooth((sinceBell-i*.072)*5)*smooth((4-sinceBell)*2):0
    const feet=transform(null,x,y,z,0,yaw,0,scale,scale,scale)
    if(role!=='ferry')lower(feet)
    const bounce=response*.054*Math.sin(phase*5)
    const disco=role==='disco',clock=role==='clock',escape=role==='escape'
    const dance=disco?danceBeat(i,t):0,sway=dance*Math.sin(t*Math.PI*2)
    const cycle=clock||escape?mod(t,6):0
    const lowerHand=!escape?0:i===2?1-smooth((cycle-.6)/1.1)+smooth(cycle-5):
      smooth((cycle-3.7)/.5)*smooth((4.9-cycle)/.5)
    const point=clock?smooth(cycle*2)*smooth((5.5-cycle)*2):0
    const base=disco?transform(feet,.13*sway,0,0,0,.28*sway,.16*sway):response?transform(feet,0,bounce,0,0,0,bounce*.52):feet
    const load=carry(actor,base,t)??street(role,i,base,t)
    body(base,coat)
    if(waving)vest(base)
    if(watching||local&&season==='winter'||old||lit||outfit.scarf||role==='escort')trim(base,old?0xe7ba6a:cream)
    const size=small?1.32:1
    const face=transform(base,0,1.344,0,watching?.42+.1*Math.sin(phase):role==='sleepy'?-.61+.11*Math.cos(phase):old?-.3:load?.pitch??outfit.pitch??.12,
      guide?-.45*(1-pulse):visitor?.51*pulse:load?.turn??.17*Math.sin(phase),.05*Math.sin(phase),size,size,size)
    head(face,skin)
    if(clock&&i===2)dial(base,white,0,1.05,-.16)
    if(disco&&i<3)phones(face)
    if(escape&&i===1){
      const gust=smooth((cycle-.6)/1.2)-smooth((cycle-4.9)/1.1)
      const bunch=smooth((cycle-2.5)/1.2)-smooth((cycle-4.9)/1.1)
      const drift=.1*Math.sin(t*4)
      foil(base,0xc3e6ff,.27+.58*gust,1.46+.36*Math.sin(Math.PI*gust),-.34,0,0,drift,1.5,1.5,1.5)
      for(const side of sides)foil(base,side<0?0xff4169:0xffb91c,.27+.58*bunch,1.46,-.34,0,0,side*.44+drift)
    }
    hair(face,old?0xd4cfc5:hairs[person])
    if(local&&person===2||old||guide&&i===1)specs(face)
    if(local&&person===3||role==='escort'||guide&&i===2)ponytail(face,hairs[person])
    if(local&&person===1||small||old||outfit.grower||role==='ferry'&&i===1)cap(face,old?0x564f47:palette[(i+2)%5])
    if(lit)ears(face,Math.sin(phase)>.15?0xffba57:0xff638e)
    props(role,base,face,i,t,season)
    if(visitor)for(const s of sides)bag(base,s<0?0x168781:0xf99729,s*.364,0,-.185)
    if(toy)model(base,white,0,1.134,-.465,0,.08*Math.sin(phase),.09*Math.sin(phase))
    for(const s of sides){
      const palm=escape&&s===(i===1?1:-1)?new V(s*.27,1.46-.61*lowerHand,-.34):s===1?load?.right:load?.left
      const grip=s===1&&outfit.grip
      let reach=.1+.06*Math.sin(phase+s),bend=.22,out=.136,elbow=.02
      if(role==='child'&&s===1){
        reach=.25+1.94*pulse
        bend=.22
        out=.22
      }else if(disco){
        out+=dance*(1.55+s*.76*Math.sin(t*Math.PI*2))
        elbow+=dance*(.86+.44*Math.cos(t*Math.PI*4))
        if(i===3&&s===1){out=.47;elbow=.07}
      }else if(clock&&s===(i===1?1:-1)){
        out+=point*(i===2?1.32*smooth((cycle-1.6)*3)*smooth((3.4-cycle)*2):1.55+.48*Math.sin(t*2))
        bend=.04
      }else if(guide&&s===1){
        reach=.25+1.24*pulse;bend=.35-.19*pulse;out=.18
      }else if(waving&&(s===1||response>0)){
        const active=s===1?.76+.24*pulse:response
        out+=active*(1.52+.44*response)
        elbow=active*(1.12+.55*Math.sin(phase*(2+i*.08)))
      }else if(role==='ferry'&&'stride' in actor){
        reach+=.53*actor.stride*Math.sin(actor.gait)
      }else if(grip){
        reach=grip.reach;bend=grip.bend;out=0
      }else if(toy||outfit.grower){
        reach=.54;bend=1.19;out=.04
      }else if(visitor){
        reach=-.42;bend=1.98;out=.53
      }else if(old&&s===1){
        reach=1.14;bend=.24;out=.18
      }else if(role==='ears'&&s===-1){
        out=1.92;elbow=1.46+.15*Math.sin(phase)
      }
      const shoulder=grip?transform(base,.201,1.24,0,0,grip.yaw):null
      const arms=palm&&reachFor(base,s,palm)
      const upper=arms?arms[0]:shoulder?transform(shoulder,0,0,0,reach):transform(base,.201*s,1.24,0,reach,0,s*out)
      const fore=arms?arms[1]:transform(upper,0,-.286,0,bend,0,s*elbow)
      sleeve(upper,coat)
      sleeve(fore,coat,0,0,0,0,0,0,.9,.88,.9)
      hand(fore,skin,0,-.263,0)
      if(disco&&i===3&&s===1)shopping(fore,white,0,-.31,0,-reach-bend,0,-out-elbow)
      if((guide||role==='child')&&s===1||clock&&s===(i===1?1:-1))finger(fore,skin,0,-.263,0)
    }
  }
}
