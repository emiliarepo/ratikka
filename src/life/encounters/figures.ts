import type {procession} from './etela.js'
export type Anchor=Parameters<typeof procession>[0]
type FigureActor=Anchor|NonNullable<ReturnType<typeof procession>>

import type {Matrix4} from 'three'
import {accessories,adultScale,wardrobe} from './sattuma.js'
import {cargo} from './etela.js'
import {castId,childHeight,fitted,scaled,standing,tallness,type Company,type Member} from './company.js'
import type {Dress,Spot,StreetPerson} from '../people/index.js'
import {transform,sides,V,type Part} from '../people/kit.js'
import {streetProps} from './street.js'
import {kamppiProps,danceBeat} from './kamppi.js'
import {mod,smooth} from '../../core/route.js'

const ink=0x202838,cream=0xffefd0,white=0xffffff
const small=new Set(['child','wave','ears','sleepy','model'])

/** The palm of an arm that swings from the shoulder and bends at the elbow, in the frame of the props. */
function palmOf(side:number,reach:number,bend:number,out:number,elbow:number):Spot{
  const upper=transform(null,.201*side,1.24,0,reach,0,side*out)
  const {x,y,z}=new V(0,-.3,0).applyMatrix4(transform(upper,0,-.286,0,bend,0,side*elbow))
  return [x,y,z]
}
const spot=({x,y,z}:{x:number;y:number;z:number}):Spot=>[x,y,z]

// Feet on y=0, facing -Z.
export function figures(part:Part,people:Company){
  const props=accessories(part),{shopping,foil,dial}=kamppiProps(part)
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
  return (actor:FigureActor,t:number,sinceBell:number,season:string,lamps=0)=>{
    const {role,i,x,y,z,yaw}=actor
    const id=actor.id??castId(role,i),child=small.has(role)
    // The cases follow the slope at a size of their own.
    const height=child?childHeight(id):role==='ferry'?adultScale(i)/fitted(1):tallness(id),k=fitted(height)
    const outfit=wardrobe(role,season)
    const phase=t*1.72+i*2.7,pulse=smooth((Math.sin(t*1.3-i*.36)+.55)*2)
    const base=standing(actor,k)
    const me:Member={id,x,y,z,yaw,lamps,...(child?{stage:'child' as const}:{tall:height})}
    const dress:Dress={top:outfit.coat}
    let left:Spot|undefined,right:Spot|undefined
    const set=(side:number,palm:Spot|undefined)=>{if(side<0)left=palm;else right=palm}

    const load=carry(actor,base,t)??street(role,i,base,t)
    if(load){
      if('left' in load&&load.left)left=spot(load.left)
      if('right' in load&&load.right)right=spot(load.right)
      if('turn' in load&&load.turn!==undefined)me.look=[load.turn,(load.pitch??0)+.04]
    }
    switch(role){
      case 'guide':
        right=palmOf(1,.25+1.24*pulse,.35-.19*pulse,.18,.02)
        me.look=[-.45*(1-pulse),.05]
        break
      case 'visitor':
        for(const s of sides)bag(base,s<0?0x168781:0xf99729,s*.364,0,-.185)
        left=[-.364,.99,-.185];right=[.364,.99,-.185]
        me.look=[.51*pulse,.05]
        break
      case 'traveller':
        for(const s of sides)bag(base,s<0?0x168781:0xf99729,s*.364,0,-.185)
        left=[-.364,.99,-.185];right=[.364,.99,-.185]
        me.look=[.17*Math.sin(phase),.24]
        break
      case 'watcher':
        me.look=[.17*Math.sin(phase),.3+.1*Math.sin(phase)]
        break
      case 'child':
        right=palmOf(1,.25+1.94*pulse,.22,.22,.02)
        me.look=[.12*Math.sin(phase),.34+.08*Math.sin(phase)]
        break
      case 'wave':{
        const response=sinceBell>=0?smooth((sinceBell-i*.072)*5)*smooth((4-sinceBell)*2):0
        for(const s of sides)if(s===1||response>0){
          const active=s===1?.76+.24*pulse:response
          set(s,palmOf(s,.1,.22,.136+active*(1.52+.44*response),active*(1.12+.55*Math.sin(phase*(2+i*.08)))))
        }
        me.y+=response*.05*Math.abs(Math.sin(phase*5))
        dress.kind='vest'
        break
      }
      case 'ears':
        left=palmOf(-1,.1,.22,1.92,1.46+.15*Math.sin(phase))
        break
      case 'sleepy':
        me.look=[.06*Math.sin(phase),-.55+.1*Math.cos(phase)]
        me.bow=.05
        break
      case 'model':
        model(base,white,0,1.08,-.4,0,.08*Math.sin(phase),.09*Math.sin(phase))
        left=[-.3,1.02,-.37];right=[.3,1.02,-.37]
        me.look=[.1*Math.sin(phase),-.2]
        break
      case 'grandad':
        me.stage='old'
        right=palmOf(1,1.14,.24,.18,.02)
        me.look=[.2,-.3]
        break
      case 'grower':
        left=[-.25,1.09,-.4];right=[.25,1.09,-.4]
        me.look=[.17*Math.sin(phase),-.13]
        break
      case 'sprinter':
        me.wears='helmet'
        dress.cap=i?0xf25d34:0x36d5ce
        right=[.03,.98,-.4]
        me.look=[.1*Math.sin(phase),-.32]
        break
      case 'ferry':
        if('stride' in actor){
          const {stride,gait}=actor
          me.pose='walk'
          me.speed=1.2
          me.footing={phase:(gait-i*2.7)/5.15*4.48/height,effort:.95*stride}
        }
        break
      case 'disco':dance()
        break
      case 'clock':{
        const cycle=mod(t,6),point=smooth(cycle*2)*smooth((5.5-cycle)*2),s=i===1?1:-1
        set(s,palmOf(s,.1,.04,.136+point*(i===2?1.32*smooth((cycle-1.6)*3)*smooth((3.4-cycle)*2):1.55+.48*Math.sin(t*2)),.02))
        if(i===2)dial(base,white,0,1.05,-.19)
        break
      }
      case 'escape':escape()
        break
    }
    // The first three dance to the same silent song. The fourth joins in with the shopping.
    function dance(){
      const beat=danceBeat(i,t),sway=beat*Math.sin(t*Math.PI*2)
      me.lean=.075*sway
      me.rise=-.035*beat*(1+Math.cos(t*Math.PI*4))
      me.yaw+=.2*sway
      me.look=[.2*sway,.1*beat*Math.cos(t*Math.PI*4)]
      for(const s of sides){
        if(i===3&&s===1){
          right=palmOf(1,.1,.22,.47,.07)
          shopping(base,white,...right)
        }else if(beat>.01){
          // Up from where the arm hangs by itself.
          set(s,palmOf(s,.1,.22,.136+beat*(1.55+s*.76*Math.sin(t*Math.PI*2)),.02+beat*(.86+.44*Math.cos(t*Math.PI*4))))
          me.reach=i===3?1:smooth(beat*3)
        }
      }
      if(i<3)me.wears='headphones'
    }
    function escape(){
      const cycle=mod(t,6),lower=i===2?1-smooth((cycle-.6)/1.1)+smooth(cycle-5):smooth((cycle-3.7)/.5)*smooth((4.9-cycle)/.5)
      const s=i===1?1:-1
      set(s,[s*.27,1.46-.61*lower,-.34])
      if(i!==1)return
      const gust=smooth((cycle-.6)/1.2)-smooth((cycle-4.9)/1.1),bunch=smooth((cycle-2.5)/1.2)-smooth((cycle-4.9)/1.1)
      const drift=.1*Math.sin(t*4)
      foil(base,0xc3e6ff,.27+.58*gust,1.46+.36*Math.sin(Math.PI*gust),-.34,0,0,drift,1.5,1.5,1.5)
      for(const side of sides)foil(base,side<0?0xff4169:0xffb91c,.27+.58*bunch,1.46,-.34,0,0,side*.44+drift)
      me.look=[-.3*gust,.35*gust]
    }
    const worn=role==='ears'||role==='sleepy'?(head:Matrix4,size:number)=>ears(head,Math.sin(phase)>.15?0xffba57:0xff638e,0,0,0,0,0,0,size,size,size):
      role==='traveller'?(head:Matrix4,size:number)=>props(role,base,head,i,t,season,size):undefined
    if(worn)Object.assign(me,{worn,wears:'nothing'} satisfies Partial<StreetPerson>)
    if(role!=='traveller')props(role,base,base,i,t,season)
    if(outfit.scarf||child&&season!=='summer')dress.scarf=cream
    if(left||right)me.hands={...(left?{left:scaled(left,k)}:{}),...(right?{right:scaled(right,k)}:{})}
    people.draw({...me,dress},t)
  }
}
