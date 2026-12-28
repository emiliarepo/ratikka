import type {Matrix4} from 'three'
import type {StreetPerson} from './index.js'
import type {Part} from './kit.js'

const bags=[0xfaf8ec,0xf6c72e,0xb87a46,0x307664,0xe6d4ad]
export function purchase(id:number){return (Math.imul(id,0x9e3779b1)>>>16)%12}

export function shopping(p:StreetPerson){
  p.routine='shopping'
  const item=purchase(p.id)
  p.hands=item===0||item===1?undefined:item<5?{right:[.35,.86,-.09],left:[-.35,.86,-.09]}:
    item%2?{right:[.35,.86,-.09]}:{left:[-.35,.86,-.09]}
}

export function errands(part:Part){
  const box=part(64,({box})=>box(0xffffff,0,0,0,1,1,1))
  const steel=0x5d686b,red=0xe63326
  return (base:Matrix4,p:StreetPerson,time:number)=>{
    switch(p.routine){
      case 'shopping':{
        const item=purchase(p.id)
        if(item<2)break
        for(const side of [-1,1]){
          if(side<0?!p.hands?.left:!p.hands?.right)continue
          const x=side*.35,ink=bags[(item+side+((p.id>>>5)%5))%5]
          if(item===10){
            box(base,0xc79962,x,.7,-.09,0,0,0,.24,.25,.95)
            box(base,0xeee7d9,x,.7,-.09,0,0,0,.245,.255,.07)
            continue
          }
          box(base,ink,x,.55,-.09,0,0,0,.24,.4,.37)
          for(const s of [-1,1])box(base,ink,x,.8,-.09+s*.048,s*-.72,0,0,.028,.17,.025)
          if(item===11){
            box(base,0x436d29,x,.91,-.17,0,0,0,.035,.43,.035)
            for(const s of [-1,1])box(base,0x619635,x,1.04,-.17+s*.09,s*.87,0,0,.13,.29,.085)
          }
        }
        break
      }
      case 'poles':
        for(const hand of [p.hands?.left,p.hands?.right])if(hand){
          box(base,steel,hand[0],.55,hand[2]+.18,.38,0,0,.028,1.18,.028)
          box(base,red,hand[0],1,hand[2],.38,0,0,.048,.22,.048)
        }
        break
      case 'pulkka':
        box(base,red,0,.08,1.14,0,0,0,.48,.12,.87)
        for(const side of [-1,1])box(base,red,side*.22,.15,1.14,0,0,0,.04,.16,.86)
        box(base,steel,.13,.51,.5,-Math.atan2(.44,.78),0,-Math.atan2(.26,Math.hypot(.78,.44)),.024,Math.hypot(.78,.44,.26),.024)
        break
      case 'kick':
        for(const side of [-1,1]){
          box(base,steel,side*.22,.045,-.26,0,0,0,.048,.06,1.65)
          box(base,red,side*.22,.53,-.39,0,0,0,.04,.98,.04)
        }
        box(base,steel,0,1,-.39,0,0,0,.62,.045,.045)
        box(base,0xd39853,0,.45,-.66,0,0,0,.49,.065,.43)
        break
      case 'sweep':case 'shovel':{
        const snow=p.routine==='shovel',z=-.63+.19*Math.sin(time*3)
        box(base,0xbc8e58,0,.69,z+.19,.29,0,0,.043,1.35,.043)
        if(!snow)box(base,steel,0,.11,z,-.36,0,0,.48,.2,.09)
        else{
          // Six thin strips follow the curve up from the steel cutting edge.
          box(base,steel,0,.014,z-.2,0,0,0,.5,.016,.045)
          for(let i=0;i<6;i++){
            const angle=(i+.5)*Math.PI/12
            box(base,red,0,.23-.215*Math.cos(angle),z-.19+.215*Math.sin(angle),-angle,0,0,.5,.014,.061)
          }
        }
      }
    }
  }
}
