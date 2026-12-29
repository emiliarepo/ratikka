import {Group,ShapeUtils,Vector2} from 'three'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {layDeck} from '../../parts/hall/deck.js'
import {flightModel} from '../../parts/hall/flights.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {floorGuide} from '../../parts/platforms/floor-guide.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {hallStrip,liftPair,signSymbol} from '../../parts/platforms/wayfinding.js'
import {mallFinishes,shopBays} from './finish.js'
import {streetDoors} from './doors.js'
import {centre,depth,foot,hall,head,platform,rise,roof,run,square,type EndPlan,type Letter} from './plan.js'

const blue=0x2356a0,steel=0xa7adb3,light=0xfffdf1,white=0xe6e4de,dark=0x272d35

export function* endView(west:boolean,layout:EndPlan,quality:'light'|'high'){
  const {floors,flights,lift,low,high,bank,lane,junction,passage,change,branchE}=layout
  const group=new Group(),s=west?1:-1
  const local=([u,y,w]:Point):Point=>[u,y,w*s]
  const solid=new Batch(local),glass=new Batch(local),mall=mallFinishes(local)
  const signs=signPanels<'mall'|'lift'|'bank'|'change'|'return'|Letter>((c,kind,h)=>{
    if(kind==='mall'){
      c.fillStyle='#243239'
      c.fillRect(0,0,1024,h)
      c.fillStyle='white'
      c.textAlign='center'
      c.font='900 '+h*.8+'px sans-serif'
      c.fillText('LIPPULAIVA',512,h*.79,1000)
    }else if(kind==='return'){
      c.fillStyle='white'
      c.fillRect(0,0,1024,h)
      for(const [i,symbol] of (['←','M','lift','access'] as const).entries())
        signSymbol(c,symbol,512+(i-2)*h,0,h)
    }else if(kind==='change'){
      c.fillStyle='#192e4a'
      c.fillRect(0,0,1024,h)
      c.fillStyle='white'
      c.textAlign='center'
      c.font='bold '+h*.54+'px sans-serif'
      c.fillText('1  →  M   Metro',512,h*.7,960)
    }else if(kind==='lift')liftPair(c,h,'Espoonlahti','Esboviken')
    else hallStrip(c,0,h,'Espoonlahti','Esboviken',kind==='bank'?(branchE?'C–E':west?'C–D':'A–B'):kind,{lift:true})
  })
  yield* streetDoors(solid,glass,signs,layout,s)
  for(const f of floors){
    yield
    const {plan,y,open}=f
    const height=(w:number)=>f.height?.(w)??y
    const at=(i:number,h=0):Point=>[plan[i][0],height(plan[i][1])+h,plan[i][1]]
    layDeck(plan,at,roof,mall.floor,y===platform?0xe2e0da:0xc6c4bf,mall.ceiling,white)
    if(y===hall){
      const [[u,w],[v,z]]=passage,end=junction+7
      const bays=Math.ceil((end-(u+v)/2)/3)
      for(let j=0;j<bays;j++){
        const t=(j+.5)/bays
        solid.box((u+v)/2*(1-t)+end*t,y+roof-.09,(w+z)/2*(1-t)+10.5*t,.12,.06,3.8,light)
      }
    }
    const winding=Math.sign(ShapeUtils.area(plan.map(p=>new Vector2(...p))))
    for(let i=0;i<plan.length;i++){
      yield
      const [x,z]=plan[i],[u,v]=plan[(i+1)%plan.length]
      const length=Math.hypot(u-x,v-z)
      if(open.includes(i)){
        if(!f.lifts.includes(i))continue
        const localLift=length<3
        const a:Point=[x,y+2.6,z],b:Point=[u,y+2.6,v]
        solid.quad(a,b,[u,y+roof,v],[x,y+roof,z],dark)
        const side=y===hall?1:-1
        if(localLift){
          const a=west?0:-side*.12,b=west?side*.12:0
          signs.face([x+a,y+2.81,z+b],[u+a,y+2.81,v+b],.46,y===hall?high.label:'change')
        }
        else signs.face([x+side*.12,y+2.81,3+side*2*s],[u+side*.12,y+2.81,3-side*2*s],.6,'lift')
        continue
      }
      const n=Math.ceil(length/1.65)
      const point=(k:number,h:number):Point=>{
        const w=z+(v-z)*k/n
        return [x+(u-x)*k/n,height(w)+h,w]
      }
      // The hall side of the bank shares a plane with its enclosure.
      const terminal=branchE&&(y===branchE.door.y||y===hall&&Math.max(z,v)>36)
      const shops=!terminal&&y!==platform&&length>7&&!(y===hall&&i===0)&&y!==square
      for(let j=0;j<n;j++){
        function strip(h:number,k:number,color:number){
          solid.quad(point(j,h),point(j+1,h),point(j+1,k),point(j,k),color,[.71,.71,1,1])
        }
        if(shops){
          strip(0,.19,dark)
          const back=(k:number,h:number):Point=>{
            const [a,b,c]=point(k,h)
            return [a+winding*(v-z)*.32/length,b,c-winding*(u-x)*.32/length]
          }
          glass.quad(point(j,.19),point(j+1,.19),point(j+1,2.83),point(j,2.83),0x92b7cc,[.5,.9,1.5,1])
          for(const k of [j,j+1]){
            if(k===j+1&&k<n)continue
            solid.quad(point(k,.19),back(k,.19),back(k,2.83),point(k,2.83),dark)
          }
          for(const h of [.19,2.83])solid.quad(point(j,h),point(j+1,h),back(j+1,h),back(j,h),h>1?light:steel)
          const bay=(j+i*3)%shopBays
          mall.shops.quad(back(j,.19),back(j+1,.19),back(j+1,2.83),back(j,2.83),0xffffff,[1,1,1,1],
            (bay+1)/shopBays,1,0,bay/shopBays)
          strip(1.12,1.17,steel)
          strip(2.83,2.92,dark)
          strip(2.92,3.54,Math.floor((j+i*3)/3)%2?0x413731:dark)
          strip(3.54,roof,white)
        }else strip(0,roof,j%2?white:0xe1dfd9)
        const [a,h,b]=point(j,0)
        solid.box(a,h,b,.06,roof,.06,shops?dark:steel)
      }
    }
  }
  // Back the gaps between the through cars and close both shaft sides.
  for(const w of [.86,3,5.14])solid.box(lift,platform,w,depth*2,rise+2.6,.12,steel)
  for(const [a,b,y] of [[0,lift-depth,platform],[lift+depth,59,hall]]){
    yield
    for(let u=a+1;u<b;u+=2){
      yield
      solid.box(u,y+roof-.09,3,.12,.06,4.2,light)
      solid.box(u,y+.002,3,.016,.002,4.35,0xa9a8a4)
    }
    if(y===platform)solid.box((a+b)/2,y+.006,3,b-a,.003,.28,blue)
  }
  const stripe=(path:Point[],lift=.014)=>floorGuide(solid,path,[[-.14,.14,blue]],lift)
  const fork=56-(56-junction)*3.5/29
  stripe([[lift+depth,hall,3],[56,hall,3],[56,hall,7],[junction,hall,36],[low.u,low.y,low.w]])
  stripe([[fork,hall,10.5],[junction,hall,10.5],[(passage[0][0]+passage[1][0])/2,hall,10.5]],.018)
  if(branchE){
    const {door,guide}=branchE
    stripe([...guide.map(([u,w]):Point=>[u,hall,w]),[door.u,door.y,door.w]],.018)
    // Keep the terminal passage plain. Show E at the fork and again at the turn.
    for(const [u,w] of [[51.5,34.05],[76,43.2]]){
      solid.box(u,hall+2.76,w,.08,roof-2.76,3.32,dark)
      signs.face([u-.05,hall+2.78,w-1.64],[u-.05,hall+2.78,w+1.64],.7,'E')
      signs.face([u+.05,hall+2.78,w+1.64],[u+.05,hall+2.78,w-1.64],.7,'lift')
    }
    solid.box(door.u,hall+2.76,43.6,3.32,roof-2.76,.08,dark)
    signs.face([door.u-1.64,hall+2.78,43.65],[door.u+1.64,hall+2.78,43.65],.82,'return')
    for(let i=0;i<10;i++){
      const u=53+3.2*i,w=u<69.17?34+(u-51)*7.62/18.17:41.62+(u-69.17)*3.16/13.94
      solid.box(u,hall+roof-.09,w,.12,.06,3.3,light)
    }
    for(let w=49;w<60;w+=3)solid.box(door.u,door.slope(w)+roof-.09,w,3.3,.06,.12,light)
  }
  if(west)stripe([[68,square,-29.95],[68,square,-33],[75,square,-43],[79,square,-44],[high.u,square,high.w]])
  else{
    stripe([[56,hall,7],[66,hall,10],[82.85,hall,10]],.018)
    stripe([[85.15,high.y,10],[89,high.y,10],[95,high.y,6],[high.u,high.y,high.w]])
  }
  if(west){
    stripe([[56,hall,3],[56,hall,centre],[56,hall,-4.8],[68,hall,-25],[68,hall,-27.65]])
    for(const side of [-1,1])solid.box(change[0]+side*1.095,hall,change[1],.11,square-hall+2.6,depth*2,steel)
    for(let i=0;i<12;i++){
      const u=56.5+i*1.055,w=-5-i*1.95
      solid.box(u,hall+roof-.09,w,3.8,.06,.12,light)
    }
  }
  for(const [u,y,side] of [[foot,platform,-1],[head,hall,1]]){
    yield
    solid.box(u,y+2.84,centre,.14,roof-2.84,5.6,dark)
    // The flight walls stand 3 cm inside the passage walls.
    for(const w of [-2.785,2.785])solid.box(u,y,centre+w,.05,roof,.07,steel)
    signs.face([u+side*.08,y+2.93,centre+side*s*2.7],[u+side*.08,y+2.93,centre-side*s*2.7],.78,'bank')
    // A wide pad warns before the flights. Its lead joins the guide across the hall.
    const reach=y===hall?56.14-head:foot
    solid.box(u+side*reach/2,y+.003,centre,reach,.004,.28,blue)
    solid.box(u+side*1.5,y+.003,centre,.9,.004,5.3,blue)
    for(const w of [-2.7,2.7])solid.box(u+side*1.6,y+roof-.09,centre+w,3.2,.06,.09,light)
  }
  const short=flightModel(flights[1],quality,undefined,s)
  group.add(short.group)
  const half=bank.lanes*.9
  for(let i=0;i<32;i++){
    yield
    const at=(step:number,v:number,h:number):Point=>{
      const d=step*bank.run/32,[u,w]=lane(d-bank.run,v)
      return [u,hall+escalatorHeight(d,bank.run,high.y-hall)+h,w]
    }
    for(const v of [-half,half])solid.quad(at(i,v,-.24),at(i+1,v,-.24),at(i+1,v,roof),at(i,v,roof),i%4?white:0xc9c7c0)
    solid.quad(at(i,-half,-.24),at(i,half,-.24),at(i+1,half,-.24),at(i+1,-half,-.24),dark)
    mall.ceiling.quad(at(i,-half,roof),at(i,half,roof),at(i+1,half,roof),at(i+1,-half,roof),white)
  }
  if(!west)for(const side of [-1,1])solid.box(change[0],hall,change[1]+side*1.095,depth*2,high.y-hall+2.6,.11,steel)
  const stairs=flightModel(flights[0],quality,'metal',s)
  group.add(stairs.group)
  const count=Math.ceil(run/.5)
  for(let i=0;i<count;i++){
    yield
    const p=(j:number,w:number,h:number):Point=>{
      const d=j*run/count
      return [foot+d,platform+escalatorHeight(d,run,rise)+h,centre+w]
    }
    for(const side of [-1,1]){
      yield
      const v=side*2.77
      solid.quad(p(i,v,-.24),p(i+1,v,-.24),p(i+1,v,roof),p(i,v,roof),white,[.6,.6,1,1])
      solid.quad(p(i,v,roof-.09),p(i+1,v,roof-.09),p(i+1,v*.95,roof-.09),p(i,v*.95,roof-.09),light)
    }
    solid.quad(p(i,-2.8,-.24),p(i,2.8,-.24),p(i+1,2.8,-.24),p(i+1,-2.8,-.24),dark)
    for(let k=0;k<8;k++){
      yield
      const a=k*.7-2.8,b=a+.7
      solid.quad(p(i,a,roof),p(i,b,roof),p(i+1,b,roof),p(i+1,a,roof),k%2?steel:0xbfc4c8,
        i%2?[.85,.85,1,1]:[1,1,.85,.85])
    }
  }
  const release=[yield* mall.ceiling.finishing(group),yield* mall.floor.finishing(group),yield* mall.shops.finishing(group),mall.dispose,yield* solid.finishing(group),yield* glass.finishing(group,.26),yield* signs.finishing(group,local),stairs.dispose,short.dispose]
  return {group,update(t:number){stairs.update(t);short.update(t)},dispose(){group.removeFromParent();for(const free of release)free()}}
}
