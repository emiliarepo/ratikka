import {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {verticalLift,type LiftFloor} from './vertical-lift.js'
import {add,normal,point,type Passage} from './passage.js'
import type {StationContact} from './walk-surface.js'

type XY=[number,number]

export const inclineCarEnd=.97
export const inclineHalf=1.01
interface Incline {
  head:Readonly<Point>
  toe:Readonly<Point>
  name:string
  hint:string
  upper:string
  lower?:string
  first?:LiftFloor
  coveredHead?:number
  glazedSide?:-1|1
}

export function inclinedLift(spec:Incline){
  const {head,toe,name,hint,upper,lower='platform',first=0,coveredHead=0}=spec
  const run=Math.hypot(toe[0]-head[0],toe[2]-head[2]),rise=head[1]-toe[1]
  const ux=(toe[0]-head[0])/run,uz=(toe[2]-head[2])/run
  const carEnd=inclineCarEnd,carSide=.78,leaf=.64,body=.196,side=inclineHalf,ceiling=Math.max(2.84,2.48+carEnd*rise/run)
  const sign=(f:LiftFloor)=>f===0?-1:1
  const sill=(f:LiftFloor)=>(f===0?0:run)+sign(f)*carEnd
  const yAt=(s:number)=>head[1]-rise*s/run
  function world(s:number,y:number,d:number):Point{
    return [head[0]+ux*s-uz*d,y,head[2]+uz*s+ux*d]
  }
  function plan(s:number,d:number):XY{
    const [x,,z]=world(s,0,d)
    return [x,z]
  }
  function strip(a:number,b:number,w:number):XY[]{return [plan(a,-w),plan(b,-w),plan(b,w),plan(a,w)]}
  function projected([x,,z]:Point):XY{
    const a=x-head[0],b=z-head[2]
    return [a*ux+b*uz,-a*uz+b*ux]
  }
  function dryAt(x:number,y:number,z:number){
    const [s,d]=projected([x,y,z]),h=yAt(s)
    return s>.65&&s<run-.8&&Math.abs(d)<side-.015&&y>h-.034&&y<h+ceiling-.038
  }
  function water(){
    const n=(x:number)=>x.toFixed(8)
    return `{
      vec2 bLift = vSurface.xz - vec2(${n(head[0])},${n(head[2])});
      float bAlong = dot(bLift, vec2(${n(ux)},${n(uz)}));
      float bAcross = dot(bLift, vec2(${n(-uz)},${n(ux)}));
      float bLevel = ${n(head[1])} - bAlong * ${n(rise/run)};
      if(bAlong>.65 && bAlong<${n(run-.8)} && abs(bAcross)<${n(side-.015)}
        && vSurface.y>bLevel-.034 && vSurface.y<bLevel+${n(ceiling-.038)}) discard;
    }`
  }

  function create(){
    const clock=verticalLift([head[1],toe[1]],first,1.5*Math.hypot(run,rise)/1.6)
    const group=new Group(),car=new Group(),disposers:(()=>void)[]=[]
    group.name=name+' incline';car.name=name+' incline cabin'
    group.add(car)
    const shell=new Batch(p=>world(...p))
    const carBox=new Batch(p=>p),glass=new Batch(p=>world(...p)),window=new Batch(p=>p)
    const steel=0x898d8d,trim=0xccccca,base=0x4d5457
    const lining=(s:number,d:number,y:number):Point=>[s,yAt(Math.max(0,Math.min(run,s)))+y,d]
    const segments=[[sill(0),0],[0,run],[run,sill(1)]] as const
    for(const [a,b] of segments){
      for(const d of [-side,side]){
        if(Math.sign(d)===spec.glazedSide){
          const count=Math.ceil((b-a)/1.34)
          const face=(batch:Batch,u:number,v:number,lo:number,hi:number,c:number,lit?:number[])=>
            batch.quad(lining(u,d,lo),lining(v,d,lo),lining(v,d,hi),lining(u,d,hi),c,lit)
          face(shell,a,b,-1.06,.185,0x35373c)
          face(shell,a,b,ceiling-.19,ceiling+.86,0x302d31)
          for(let j=0;j<count;j++){
            const l=a+(b-a)*j/count,r=a+(b-a)*(j+1)/count
            face(shell,l,l+.063,.18,ceiling-.19,0x454345,[.45,.65,1.05,.74])
            face(shell,l+.063,l+.085,.18,ceiling-.19,0xa8aaa3)
            face(glass,l+.147,r,.18,ceiling-.19,0x8db0b4,[.38,.54,1.05,.95])
            face(glass,l+.085,l+.147,.18,ceiling-.19,0xd5e7ee)
          }
        }else shell.quad(lining(a,d,-.31),lining(b,d,-.31),lining(b,d,ceiling),lining(a,d,ceiling),0x505054,[.36,.41,.76,.81])
        shell.quad(lining(a,d*.993,2.5),lining(b,d*.993,2.5),lining(b,d*.993,2.535),lining(a,d*.993,2.535),0xd7e8e7)
      }
      const start=coveredHead?Math.max(a,coveredHead):a
      if(start<b){
        shell.quad(lining(start,-side,ceiling),lining(b,-side,ceiling),lining(b,side,ceiling),lining(start,side,ceiling),0x444a51)
        shell.quad(lining(start,-side,-.24),lining(b,-side,-.24),lining(b,side,-.24),lining(start,side,-.24),0x4b5055)
      }
    }
    if(spec.glazedSide){
      const far=-spec.glazedSide*(side-.057),segments=Math.ceil(run/2.54)
      for(let j=0;j<segments;j++){
        const s=j*run/segments,end=(j+1)*run/segments
        const pane=(a:number,b:number,l:number,r:number,c:number,lit:number[])=>{
          const d=c===0x353639?far:far+spec.glazedSide!*.009
          shell.quad(lining(a,d,l),lining(b,d,l),lining(b,d,r),lining(a,d,r),c,lit)
        }
        pane(s,end,.12,ceiling-.19,0x353639,[.25,.4,.51,.73])
        pane(s+.012,s+.11,.12,ceiling-.19,0x15181b,[.71,.89,1,1.2])
        pane(s+.11,s+.144,.12,ceiling-.19,0x848582,[.24,.4,.63,.74])
        pane(s,end,.32,.38,0x93918e,[.72,.38,.28,.59])
        if(j%2===0)pane(s+.21,end-.21,ceiling-.555,ceiling-.48,0xfae5be,[.9,1.1,1,.89])
      }
      for(const d of [side*.90,-side*.90]){
        shell.quad(lining(0,d,.16),lining(run,d,.16),lining(run,d,.26),lining(0,d,.26),steel)
        shell.quad(lining(0,d,2.32),lining(run,d,2.32),lining(run,d,2.37),lining(0,d,2.37),0x212324)
      }
    }
    for(const d of [-.47,.47]){
      const a=lining(0,d,-.1),b=lining(run,d,-.1),q=.038
      shell.quad(a,b,lining(run,d+q,-.1),lining(0,d+q,-.1),trim)
    }
    carBox.box(0,-.072,0,2*carEnd,.072,2*carSide,0x6c7069)
    carBox.box(0,2.29,0,2*carEnd,.095,2*carSide,steel)
    for(const d of [-.753,.753]){
      const clear=Math.sign(d)===spec.glazedSide
      if(clear){
        carBox.box(0,0,d,2*carEnd,.68,.055,steel)
        carBox.box(0,2.09,d,2*carEnd,.20,.055,steel)
        for(const k of [-1,1])carBox.box(k*.88,.68,d,.18,1.41,.055,steel)
        window.quad([-.8,.68,d],[.8,.68,d],[.8,2.09,d],[-.8,2.09,d],0x98b7ba)
      }else carBox.box(0,0,d,2*carEnd,2.29,.055,steel)
      carBox.box(0,.875,d*.951,1.36,.062,.042,trim)
      if(clear)continue
      carBox.box(.23,1.07,d*.947,.191,.35,.026,base)
      for(const y of [1.12,1.28])carBox.box(.237,y,d*.925,.048,.048,.028,0xd8eef1)
    }
    for(const d of [-.38,.38])carBox.box(0,2.273,d,1.20,.018,.13,0xfff3da)
    for(const f of [0,1] as const){
      const x=sign(f)*(carEnd-.046)
      for(const side of [-1,1])carBox.box(x,0,side*.706,.09,2.29,.16,steel)
      carBox.box(x,2.209,0,.09,.09,2*carSide,steel)
    }
    disposers.push(carBox.finish(car))
    if(spec.glazedSide)disposers.push(glass.finish(group,.32),window.finish(car,.24))
    car.rotation.y=Math.atan2(-uz,ux)
    const leafNodes=[0,1].map(i=>{
      const f=i as LiftFloor,s=sill(f),h=f===0?head[1]:toe[1]
      for(const d of [-.785,.785])shell.box(s,h,d,.14,2.34,.25,base)
      shell.box(s,h+2.24,0,.13,.14,1.57,steel)
      shell.box(s+.092*sign(f),h+1.01,.78,.077,.34,.128,base)
      shell.box(s+.13*sign(f),h+1.135,.78,.022,.059,.052,0x18aada)
      for(const d of [-1,1])shell.box(s,h,d*(side+.9)/2,.12,2.38,side-.9,steel)
      shell.box(s,h+2.37,0,.12,ceiling-2.37,2*side,base)
      shell.box(s+.059*sign(f),h+2.561,0,.10,.184,2*side,0xbd3023)
      return [-1,1].map(d=>{
        const fixed=new Group(),moving=new Group(),fixedBox=new Batch(p=>world(...p)),movingBox=new Batch(p=>p)
        fixed.name=name+' incline fixed landing shutter';moving.name=name+' incline cabin shutter'
        fixedBox.box(s+.028*sign(f)+.002*d,h+.010,d*leaf*.5,.033,2.22,leaf+.010,steel)
        fixedBox.box(s+.047*sign(f)+.002*d,h+.26,d*leaf*.49,.009,1.83,leaf*.68,0x29302f)
        fixedBox.box(s+.056*sign(f)+.002*d,h+.26,d*leaf*.49,.008,1.81,leaf*.60,0x444e4b)
        movingBox.box(sign(f)*(carEnd-.041)+.002*d,.010,d*leaf*.5,.032,2.221,leaf+.010,steel)
        group.add(fixed);car.add(moving)
        disposers.push(fixedBox.finish(fixed),movingBox.finish(moving))
        return {d,fixed,moving}
      })
    })
    disposers.push(shell.finish(group))
    function pose(){
      const r=clock.state(),s=run*(head[1]-r.y)/rise
      return {r,s}
    }
    function update(){
      const {r,s}=pose();car.position.set(...world(s,r.y,0))
      for(const [i,row] of leafNodes.entries())for(const {d,fixed,moving} of row){
        const slide=d*r.doors[i]*leaf
        fixed.position.set(-uz*slide,0,ux*slide);moving.position.z=slide
        moving.visible=fixed.visible=r.doors[i]<.995
      }
      group.updateMatrixWorld(true)
    }
    update()

    const yAtStop=(f:LiftFloor)=>f===0?head[1]:toe[1]
    const stopAt=(y:number):LiftFloor|undefined=>Math.abs(y-head[1])<.13?0:Math.abs(y-toe[1])<.13?1:undefined
    const open=(f:LiftFloor)=>clock.state().doors[f]>.955
    const within=(s:number,d:number,center:number,pad=0)=>Math.abs(s-center)<carEnd+pad&&Math.abs(d)<carSide+pad
    function inCar(p:Point,pad=0){
      const [s,d]=projected(p),{r,s:center}=pose()
      return Math.abs(p[1]-r.y)<.13&&within(s,d,center,pad)
    }
    let accepted=false
    const contact:StationContact={
      floor(from,x,z){
        const p:Point=[x,from[1],z],[s,d]=projected(p),f=stopAt(from[1])
        if(inCar(p,.005))return clock.state().y
        if(f!==undefined&&Math.abs(d)<leaf-body+.05&&(s-sill(f))*sign(f)>-.01&&(s-sill(f))*sign(f)<.23)return yAtStop(f)
      },
      obstructed(from,to){
        const [x,z]=projected(from),[s,d]=projected(to),f=stopAt(from[1]),prev=inCar(from),next=inCar(to)
        for(const f of [0,1] as const){
          if(Math.abs(from[1]-yAtStop(f))>.16||Math.min(Math.abs(z),Math.abs(d))>side+.13)continue
          const a=(x-sill(f))*sign(f),b=(s-sill(f))*sign(f)
          if((a>=0)!==(b>=0)&&(!open(f)||Math.abs(d)>leaf-body||Math.abs(z)>leaf-body+.08))return true
        }
        if(!prev&&!next)return false
        if(Math.abs(d)>carSide-body)return true
        if(prev&&next){
          const delta=s-pose().s
          if(Math.abs(delta)<carEnd-body)return false
          const which:LiftFloor=delta<0?0:1
          return !open(which)||Math.abs(d)>leaf-body
        }
        if(f===undefined||!open(f)||Math.abs(d)>leaf-body)return true
        return Math.abs((next?x:s)-sill(f))>.29
      },
      advanceCarrier(at,dt){
        const before=pose(),held=accepted&&inCar(at,.01)
        if(!held)accepted=false
        if(before.r.phase==='ready')return
        clock.step(dt);const after=pose();update()
        if(!held)return
        return [ux*(after.s-before.s),after.r.y-before.r.y,uz*(after.s-before.s)]
      },
      interaction(at,apply){
        const [s,d]=projected(at),f=stopAt(at[1]),{r,s:center}=pose()
        if(inCar(at)){
          if(r.phase!=='ready')return {hint:'Inclined lift · wait for the doors'}
          if(Math.abs(s-center)>carEnd-.28||Math.abs(d)>carSide-body)return {hint:'Step inside the inclined lift'}
          const label='Inclined lift to '+(r.level===0?lower:upper)
          if(!apply)return {label,hint}
          const handled=clock.request(r.level===0?1:0);accepted=handled;return {label,handled}
        }
        if(f===undefined||Math.abs(d)>side)return
        const outside=(s-sill(f))*sign(f)
        if(outside<0||outside>1.40)return
        if(r.phase!=='ready')return {hint:'Inclined lift · wait for the doors'}
        if(r.level===f)return {hint:'Step inside the inclined lift'}
        return {label:'Call inclined lift',hint,handled:apply?clock.request(f):undefined}
      },
      canSave:at=>!inCar(at,.18),
      ownsFloor:at=>inCar(at),
    }
    return {group,contact,contains:inCar,water,dispose(){for(const cleanup of disposers)cleanup();group.removeFromParent();group.clear()}}
  }
  return {sill,projected,plan,strip,dryAt,water,create}
}

export type InclineCar=ReturnType<ReturnType<typeof inclinedLift>['create']>

export function bankLift(bank:Passage,offset:number,spec:Omit<Incline,'head'|'toe'>){
  const at=(s:number)=>add(add(bank.start,bank.axis,s),normal(bank.axis),offset)
  return inclinedLift({...spec,head:point(at(inclineCarEnd),bank.y),
    toe:point(at(bank.len-inclineCarEnd),bank.y+bank.rise)}).create()
}
