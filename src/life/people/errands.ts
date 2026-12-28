import type {Matrix4} from 'three'
import type {StreetPerson} from './index.js'
import type {Part} from './kit.js'

export function errands(part:Part){
  const box=part(64,({box})=>box(0xffffff,0,0,0,1,1,1))
  const steel=0x5d686b,red=0xe63326
  return (base:Matrix4,p:StreetPerson,time:number)=>{
    switch(p.routine){
      case 'shopping':
        for(const side of [-1,1]){
          const x=side*.35
          box(base,side<0?0xd4a15b:0x328c75,x,.55,-.09,0,0,0,.24,.4,.37)
          for(const s of [-1,1])box(base,0x754727,x,.8,-.09+s*.048,s*-.72,0,0,.028,.17,.025)
          box(base,side<0?0x65943b:0xe7be77,x,.78,.01,-.3,0,0,.15,.17,.12)
        }
        break
      case 'poles':
        for(const hand of [p.hands?.left,p.hands?.right])if(hand){
          box(base,steel,hand[0],.55,hand[2]+.18,.38,0,0,.028,1.18,.028)
          box(base,red,hand[0],1,hand[2],.38,0,0,.048,.22,.048)
        }
        break
      case 'pulkka':
        box(base,red,0,.08,1.14,0,0,0,.48,.12,.87)
        for(const side of [-1,1])box(base,red,side*.22,.15,1.14,0,0,0,.04,.16,.86)
        box(base,steel,.13,.51,.5,.5,0,.31,.024,.93,.024)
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
        box(base,snow?red:steel,0,.11,z,-.36,0,0,.48,.2,snow?.29:.09)
      }
    }
  }
}
