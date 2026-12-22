import type {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {fitText,signSymbol} from '../../parts/platforms/wayfinding.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import {passage,passageCarry,passageEscalators,passageFloor,type Plan} from '../../parts/access/passage.js'
import {passageFinish} from '../../parts/access/passage-finish.js'
import type {StreetThreshold} from '../../parts/access/street-portal.js'
import {eastLevel as E,kamppiKStair,narinkkaAxis,narinkkaWorld,terminalV} from './east-fit.js'
import {hallMaterials} from './materials.js'

export const nightToe=4,nightHead=16.95
const front=23.45,centre=13.95,opening=1.65,carU=15.96,carV=8.96
const {deck:K,halfWidth:w}=kamppiKStair
export const nightDoor:StreetThreshold={
  point:narinkkaWorld([front,10.48,centre]),outward:Math.atan2(narinkkaAxis.x,-narinkkaAxis.z),halfWidth:opening,
}
const plan=(u:number,v:number):Plan=>{
  const [x,,z]=narinkkaWorld([u,0,v])
  return [x,z]
}
const rise=(u:number)=>E+(10.48-E)*Math.max(0,Math.min(1,(u-19)/(front-19)))
const aisle=4.62,edge=7.49,side=17.36,roof=E+3.76
const steel=0x9d9e9a,dark=0x242735,white=0xf5f2e7,tile=0xbcb4a2
const faces=[-1,1] as const

export function nightEntrance(group:Group,quality:'high'|'light'){
  const art=new Batch(narinkkaWorld),panes=new Batch(narinkkaWorld)
  const detail=new Batch(p=>p),signs=concourseSigns(detail,'Kamppi','Kampen')
  const textures=hallMaterials(narinkkaWorld,'east')
  const flight=(u:number)=>[plan(u,terminalV(u)-w),plan(u,terminalV(u)+w)] as const
  const stair=passage(flight(nightHead),flight(nightToe),E,K,{lanes:[-1,1],skirt:'glass'})
  const passageArt=passageFinish(detail,{stone:tile,ceiling:white,walls:0x626671,way:0x494065},3.65)
  passageArt.finish(stair)
  const motion=passageEscalators(group,[stair],quality)
  const axis=[narinkkaAxis.x,narinkkaAxis.z] as const
  const car=orientedLift({cx:0,cz:0,width:.99,door:.645,depth:1.13,levels:[E,K],upperSide:1,travel:6,
    cab:'Hissi / Hiss',name:'Narinkka 1 · E ↔ K',
    destinations:['E · Narinkka','K · Kaukoliikenne / Fjärrtrafik']},plan(carU,carV),axis)
  group.add(car.group)
  const rect=(a:number,b:number,l:number,r:number)=>{
    const at=(u:number,v:number):Point=>[u,rise(u),v]
    textures.floor.quad(at(a,l),at(b,l),at(b,r),at(a,r),0xc9c5bb)
    textures.ceiling.quad([a,roof,l],[b,roof,l],[b,roof,r],[a,roof,r],0xd5cdbb)
  }
  rect(0,nightHead,aisle,edge)
  rect(nightHead,19,aisle,side)
  rect(19,front,aisle,side)
  art.quad([front,10.48,centre-opening],[front+.94,10.37,centre-opening],
    [front+.94,10.37,centre+opening],[front,10.48,centre+opening],0x919592)
  for(const s of faces){
    const u=s>0?carU+1.13:carU-1.13,y=s>0?E:K
    const a=plan(u+s*.126,carV)
    signs.face(a,[-s*axis[0],-s*axis[1]],y+2.42,1.76,.325,'lift')
    art.box(u,y+2.29,carV,.174,1.55,2.77,0x44464a)
    for(const k of faces)art.box(u,y,carV+k*1.164,.165,2.335,.462,steel)
    art.box(carU,K,carV+s*1.053,2.253,roof-K,.127,dark)
  }
  for(const [a,b] of [[edge,carV-1.01],[carV+1.01,terminalV(nightHead)-w],[terminalV(nightHead)+w,side]]){
    art.box(nightHead,E,(a+b)/2,.15,roof-E,b-a,dark)
    for(let v=a+.03;v<b;v+=.15)art.box(nightHead+.08,E+.09,v,.04,3.54,.12,0x948e81)
  }
  art.box(nightHead,E+3.56,terminalV(nightHead),.32,.37,w*2,white)
  for(const v of [aisle,edge]){
    const len=v===aisle?front:nightHead
    art.box(len*.5,E-.05,v,len,3.92,.1,0x373a40)
    for(let u=.59;u<len;u+=1.17){
      const z=v+(v===aisle?.061:-.061)
      art.box(u,E+.12,z,1.15,3.59,.032,v===aisle?0xd4cfc5:0x646e6d)
      art.box(u,E+.36,z+(v===aisle?.016:-.016),1.155,.044,.032,steel)
    }
  }
  const panels=signPanels<string>((ctx,id,h)=>{
    ctx.fillStyle='#242348';ctx.fillRect(0,0,1024,h)
    ctx.textBaseline='middle'
    if(id==='exit'||id==='west')signSymbol(ctx,'↑',0,0,h)
    ctx.fillStyle='#ffffff';ctx.font='bold '+h*.62+'px Arial'
    const x=id==='entry'?24:h+12
    fitText(ctx,id==='entry'?'Linja-autoasema   Busstation':id==='exit'?'Narinkka   Narinken':'K   Kaukoliikenne   Fjärrtrafik',x,h*.54,1000-x)
  })
  for(const [u,v] of [[19,13.3],[nightToe-.24,terminalV(nightToe)]]){
    const top=u===19?roof:K+3.64
    art.box(u,top-1.09,v,.112,.418,3.71,dark)
    for(const k of faces){
      art.box(u,top-.69,v+k*1.21,.04,.69,.04,steel)
      panels.face([u+k*.063,top-1.075,v+k*1.83],[u+k*.063,top-1.075,v-k*1.83],.389,k===1?'west':'exit')
    }
  }
  const shade=0x323535,louver=0x615951
  for(const s of faces){
    const l=s<0?aisle:centre+opening,r=s<0?centre-opening:side
    art.box(front,9.96,(l+r)/2,.115,.61,r-l,shade)
    panes.box(front-.04,10.48,(l+r)/2,.04,2.526,r-l,0x354858)
    for(let v=l;v<r;v+=1.17)art.box(front,10.43,v,.115,2.61,.069,shade)
    const v=centre+s*opening
    art.box(front,10.39,v,.151,2.747,.109,dark)
    art.box(front-.073,10.49,v+s*.39,.061,2.5,.779,0x58656c)
    art.box(front+.047,11.38,v+s*.078,.066,.46,.046,steel)
    for(const dir of faces)art.box(front+dir*.1,12.968,centre+s*.823,.24,.085,1.63,steel)
  }
  art.box(front-.06,13.027,(side+aisle)/2,.17,4.89,side-aisle,louver)
  art.box(front+.071,13.07,centre,.12,.58,4.86,dark)
  panels.face([front+.136,13.088,centre+2.35],[front+.136,13.088,centre-2.35],.546,'entry')
  panels.face([front-.16,13.088,centre-1.89],[front-.16,13.088,centre+1.89],.527,'exit')
  art.box(front/2,E-.02,side,front,2.69,.097,0x263336)
  art.box(front/2,13.02,side,front,4.72,.16,louver)
  art.box(front/2,12.998,aisle,front,4.72,.16,shade)
  art.box(front/2,17.74,(side+aisle)/2,front,.18,side-aisle,0x404141)
  for(let i=0;i<20;i++){
    const u=i*front/20
    art.box(u+.585,10.41,side+.085,1.145,2.53,.022,0x344045)
    art.box(u,10.32,side+.1,.054,7.53,.087,steel)
    for(const h of [13,17.62])art.box(u,h,side+.204,.072,.089,.51,shade)
  }
  for(let h=13.12;h<17.68;h+=.148){
    art.box(front/2,h,side+.139,front,.048,.118,shade)
    art.box(front+.055,h,(side+aisle)/2,.126,.055,side-aisle,0x3e3a34)
  }
  for(let v=aisle;v<=side;v+=1.195)art.box(front+.103,13,v,.064,4.91,.068,0x8e8275)
  for(let v=aisle;v<=side;v+=1.58){
    art.box(front+1.57,17.62,v,3.98,.092,.098,dark)
    panes.box(front+1.61,17.72,v+.766,3.86,.02,1.55,0x829c99)
  }
  for(const v of [10.61,17.25])art.box(front+2.31,9.8,v,.147,7.92,.14,steel)
  for(const s of faces){
    const v=terminalV(nightToe)+s*w
    art.box(nightToe,K,v,.27,3.65,.093,steel)
  }
  for(let u=1.27;u<front;u+=2.43){
    for(const v of u>nightHead?[6.07,9.21,12.35,15.49]:[6.1]){
      art.box(u,roof-.045,v,1.63,.045,.155,steel)
      art.box(u,roof-.05,v,1.54,.009,.124,white)
    }
  }
  signs.hanging(plan(12.05,6.03),axis,E,2.38,'lift','platform',3.76)
  const free=[textures.finish(group),panes.finish(group,.38),art.finish(group),detail.finish(group),
    signs.finish(group),panels.finish(group,narinkkaWorld),passageArt.disposeWith(group)]
  const lane=(u:number,v:number)=>u>nightToe&&u<nightHead&&Math.abs(v-terminalV(u))<w-.19
  function support(u:number,v:number,h:number){
    if(lane(u,v)){
      const y=passageFloor(stair,plan(u,v))
      return y!==undefined&&Math.abs(h-y)<.205?y:undefined
    }
    if(u<-.11||u>front+.94||Math.abs(h-E)>.42)return
    if(u<nightHead&&(v<aisle+.19||v>edge-.19))return
    if(u>=nightHead&&(v<aisle+.19||v>side-.19||u<carU+1.13&&Math.abs(v-carV)<1.24))return
    if(u>=front-.12&&Math.abs(v-centre)>opening-.21)return
    return u<=front?rise(u):10.48-(u-front)*.11/.94
  }
  return {car,support,
    carry:(u:number,v:number,h:number)=>lane(u,v)&&support(u,v,h)!==undefined?passageCarry(stair,plan(u,v)):undefined,
    divider(a:Point,b:Point){
      return a[0]>nightToe+.12&&a[0]<nightHead-.12&&Math.abs(a[2]-terminalV(a[0]))<w&&
        (a[2]-terminalV(a[0]))*(b[2]-terminalV(b[0]))<0
    },
    update:motion.update,
    dispose(){car.dispose();motion.dispose();for(const dispose of free)dispose()},
  }
}
