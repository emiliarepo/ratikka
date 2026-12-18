import type {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {passage,passageCarry,passageEscalators,passageFloor,type Plan} from '../access/passage.js'
import {passageFinish} from '../access/passage-finish.js'
import {eastLevel,kamppiKStair as k,narinkkaWorld} from './east-fit.js'

export function terminalLanding(group:Group,quality:'light'|'high'){
  const left=k.centre-k.halfWidth,right=k.centre+k.halfWidth,end=k.end+10.5
  const p=(u:number,v:number):Plan=>{
    const [x,,z]=narinkkaWorld([u,0,v])
    return [x,z]
  }
  const span=(u:number)=>[p(u,right),p(u,left)] as const
  const bank=passage(span(k.start),span(k.end),eastLevel,k.deck,{lanes:[-1,1],skirt:'glass'})
  const hall=passage(span(k.end),[p(end,right+3),p(end,left-3)],k.deck,k.deck,{kind:'landing'})
  const art=new Batch(p=>p)
  const finish=passageFinish(art,{stone:0xc2bdb6,ceiling:0xe9e5d9,walls:0x87748c,way:0x574467},3.65)
  finish.finish(bank)
  finish.finish(hall,1)
  finish.wall(hall.poly[2],hall.poly[3],k.deck,k.deck,'shop')
  const free=art.finish(group),floor=finish.disposeWith(group)
  const ramps=passageEscalators(group,[bank],quality)
  function support(u:number,v:number,y:number){
    const lateral=Math.abs(v-k.centre)
    if(u< -46.72||u>end-.23||lateral>k.halfWidth+Math.max(0,(u-k.end)*3/(end-k.end))-.21)return
    const h=u<k.start?eastLevel:u>=k.end?k.deck:passageFloor(bank,p(u,v))
    if(h!==undefined&&Math.abs(h-y)<.205)return h
  }
  function carry(u:number,v:number,y:number){
    if(u<k.start||u>k.end||support(u,v,y)===undefined)return
    return passageCarry(bank,p(u,v))
  }
  function divider(a:Point,b:Point){
    return a[0]>k.start+.12&&a[0]<k.end-.12&&(a[2]-k.centre)*(b[2]-k.centre)<0
  }
  return {support,carry,divider,update:ramps.update,dispose(){ramps.dispose();free();floor()}}
}
