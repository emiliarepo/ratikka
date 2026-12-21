import {createEscalator,escalatorHeight} from '../escalator/index.js'
import {Group} from 'three'
import {Batch,type Obstacle,type Station} from '../stations/frame.js'
import {signPanels} from '../stations/finishes.js'
import type {MappedStationWalk} from '../journey.js'
import {stationPlan,crossingHeight,myllypuro,kontula,mellunmaki,type Plan,type Bank} from './plan.js'
import {stationDoors} from './street.js'
import type {MetroDirection} from '../data.js'
import {branchClearance} from './clearance.js'
import {stationInterior} from '../access/street-portal.js'
import {stationWalk} from './walk.js'

const steel=0x505963,aluminium=0xc6cbca,white=0xfffbea,red=0xe63c26,glass=0x699eae

function supports({length,banks}:Plan){
  const positions:number[]=[]
  for(let x=2;x<length;x+=4){
    if(!banks.some(b=>Math.abs(x-b.lift)<3||Math.abs(x-b.x)<b.run+1))positions.push(x)
  }
  return positions
}

function build(plan:Plan,group:Group,lifts:ReturnType<typeof stationWalk>['lifts'],columns:number[]){
  const {world,length,half,banks,station}=plan
  const solid=new Batch(world),windows=new Batch(world),box=solid.box.bind(solid)
  const signs=signPanels<string>((c,text,h)=>{
    c.fillStyle=text.startsWith('↑')?'#17232f':'#df381e'
    c.fillRect(0,0,1024,h)
    c.fillStyle='white'
    c.textAlign='center'
    c.textBaseline='middle'
    c.font='bold '+Math.floor(h*.64)+'px Arial'
    c.fillText(text,512,h*.51,990)
  })
  const mylly=station.id===myllypuro,terminal=station.id===mellunmaki
  const tile=mylly?0xb7b8b2:terminal?0x9b7667:0xd9d4c9
  function slab(l:number,r:number,back:number,front:number,y:number,holes:Bank[],color:number){
    const cuts=holes.flatMap(b=>[
      [Math.min(b.x,b.end),Math.max(b.x,b.end),b.lanes===3?-1.95:-.26,b.lanes===3?1.95:2.34],
      [b.lift-1.04,b.lift+1.04,-2.27,-.43],
    ])
    const edges=(min:number,max:number,i:number)=>[min,...new Set(cuts.flatMap(c=>[c[i],c[i+1]])
      .filter(x=>x>min&&x<max)),max].sort((a,b)=>a-b)
    const xs=edges(l,r,0),zs=edges(back,front,2)
    for(const [i,a] of xs.slice(1).entries())for(const [j,b] of zs.slice(1).entries()){
      const x=(a+xs[i])/2,z=(b+zs[j])/2
      if(!cuts.some(([p,q,u,v])=>x>p&&x<q&&z>u&&z<v))
        box(x,y-.22,z,a-xs[i],.22,b-zs[j],color)
    }
  }
  slab(0,length,-half,half,0,banks.filter(b=>b.h<0),tile)
  if(plan.start<0)slab(plan.start,0,-2.75,2.75,0,banks.filter(b=>b.h<0),tile)
  if(plan.finish>length)slab(length,plan.finish,-2.75,2.75,0,[],tile)
  const start=Math.min(plan.start,...banks.map(b=>b.l)),finish=Math.max(plan.finish,...banks.map(b=>b.r))
  if(!terminal)box((start+finish)/2,-1.62,0,finish-start,.19,half*2+7.6,0x64615c)
  const roof=terminal?3.46:4.25
  const upper=banks.filter(b=>b.h>0)
  slab(start,finish,-half-3.85,half+3.85,roof,upper,mylly?0xe0e0d8:0x888d90)
  for(const side of [-1,1]){
    const z=side*(half+3.76)
    box(length/2,.002,side*(half-.19),length,.018,.3,0xf5ecd1)
    box(length/2,.002,side*(half-.62),length,.019,.24,0xb6a77a)
    for(let x=start;x<finish;x+=2.5){
      const w=Math.min(2.5,finish-x),mid=x+w/2
      const glazed=mylly||terminal&&side<0
      if(glazed)windows.box(mid,-.9,z,w,4.92,.06,glass)
      else box(mid,-1,z,w,5,.12,terminal?0x916a50:0x313336)
      box(x,-1,z,.1,5,.14,steel)
      box(mid,roof-.29,side*(half+.3),w-.12,.06,.22,white)
      if(!mylly)box(mid,2.38,z-side*.1,w,.56,.11,terminal?0x69a6bf:red)
      if(terminal&&side>0)for(let k=0;k<8;k++)box(x+k*.31,1.1,z-.08,.055,2.88,.04,0x704734)
    }
    for(let x=10;x<length-3;x+=24){
      const v=side*(half+3.55)
      signs.face([x+3*side,2.35,v],[x-3*side,2.35,v],.62,station.fi+'   '+station.sv)
      const destination=!terminal&&side>0?'Mellunmäki • Mellungsbacka':station.id===kontula?
        'Tapiola / Kivenlahti   ·   Itäkeskus':'Tapiola / Matinkylä   ·   Itäkeskus'
      signs.face([x+3*side,1.85,v],[x-3*side,1.85,v],.46,'↑  '+destination)
    }
  }
  if(mylly){
    for(const side of [-1,1]){
      const z=side*(half+1.9)
      for(let x=0;x<length-1;x+=1.2)box(x,roof-.31,z,.075,.09,3.8,steel)
      for(const inset of [-1.25,0,1.25])box(length/2,roof-.34,z+inset,length,.12,.08,steel)
    }
  }
  for(const x of columns){
    box(x,roof-.45,0,.14,.23,half*2+7.5,steel)
    if(x%12!==2)continue
    box(x,0,0,.24,roof-.38,.24,steel)
    for(const side of [-1,1]){
      box(x,.42,side*.35,2.6,.12,.43,0xc89657)
      box(x,.5,side*.13,2.6,.44,.07,0xc89657)
      for(const u of [-1,1])box(x+u,0,side*.35,.1,.42,.3,steel)
    }
  }
  if(mylly){
    box(length-1,0,0,.24,3.5,half*2,0x687476)
    signs.face([length-1.15,1.6,-2],[length-1.15,1.6,2],.54,'B   Suljettu • Stängd')
  }
  const cars=lifts.map(lift=>{
    const b=lift.bank,{l,r,h,back,front,x,sign,run}=b
    const down=h<0,accent=mylly?0x148362:terminal?0x187096:0xe6c137
    slab(l,r,back,front,h,down?[]:[b],0xbebdb8)
    if(!down)box((l+r)/2,h+3.42,(back+front)/2,r-l+.8,.28,front-back+.8,0xdadbda)
    for(const end of [l,r]){
      const door=b.doors.find(d=>!d.side&&Math.abs(d.u-end)<3)
      const ranges=door?[[back,door.v-1.72],[door.v+1.72,front]]:[[back,front]]
      for(const [a,c] of ranges){
        if(c<=a)continue
        const n=Math.ceil((c-a)/2.1),w=(c-a)/n
        for(let i=0;i<n;i++){
          const v=a+(i+.5)*w
          windows.box(end,h,v,.08,3.42,w,glass)
          box(end,h,v-w/2,.12,3.42,.09,steel)
          box(end,h+.12,v,.13,.14,w,aluminium)
          box(end,h+1.02,v,.12,.08,w,aluminium)
          box(end,h+3,v,.14,.42,w,aluminium)
        }
      }
    }
    for(let i=l+1.5;i<r;i+=3){
      for(const z of [back+.7,front-.7]){
        box(i,h+3.31,z,2.4,.1,.25,steel)
        box(i,h+3.29,z,2.24,.035,.16,white)
      }
    }
    if(down)slab(l,r,back,front,h+3.63,[b],0xaeaaa5)
    for(const z of [back,front]){
      for(let a=l;a<r;a+=2.6){
        const w=Math.min(2.6,r-a)
        if(b.doors.some(d=>Math.abs(d.u-a-w/2)<2.5&&Math.abs(d.v-z)<2.5))continue
        box(a,h,z,.09,3.44,.14,steel)
        windows.box(a+w/2,h,z,w,3.42,.06,glass)
        box(a+w/2,h+3.05,z,w,.36,.15,aluminium)
      }
    }
    for(const d of b.doors){
      const {side,reach,du,dv}=d
      const u=d.u+du*reach/2,v=d.v+dv*reach/2
      if(d.plaza){
        box((d.u-48)/2,h-.31,-7.7,d.u+48,.308,30.2,0xb89686)
        for(let i=-47;i<d.u;i+=1.2)box(i,h-.002,-7.7,.032,.003,30.2,0x927969)
        for(let i=-22;i<7;i+=1.2)box((d.u-48)/2,h-.002,i,d.u+48,.003,.032,0x927969)
      }else box(u,h-.27,v,side?5.4:reach,.268,side?reach:5.4,0xb7b5ac)
      if(d.crossing){
        const c=d.crossing
        for(const [a,end] of [[c.from,d.v-2.7],[d.v-2.7,d.v+2.7],[d.v+2.7,c.to]]){
          const count=Math.ceil((end-a)/1.5)
          for(let i=0;i<count;i++){
            const l=a+(end-a)*i/count,r=a+(end-a)*(i+1)/count
            const left=crossingHeight(d,l),right=crossingHeight(d,r)
            solid.quad([c.x-2.2,left,l],[c.x-2.2,right,r],[c.x+2.2,right,r],[c.x+2.2,left,l],0xa7a6a0)
            for(const k of [-1,1]){
              const x=c.x+k*2.2
              solid.quad([x,left,l],[x,left-.35,l],[x,right-.35,r],[x,right,r],aluminium)
              if(k===-du&&a===d.v-2.7)continue
              box(x,left,l,.08,1.1,.08,steel)
              solid.quad([x,left+1,l],[x,left+1.1,l],[x,right+1.1,r],[x,right+1,r],steel)
            }
          }
        }
      }
      if(!d.plaza&&!d.crossing)for(const k of [-1,1]){
        const a=u+dv*k*2.6,c=v-du*k*2.6
        box(a,h,c,side?.12:reach,.19,side?reach:.12,aluminium)
        box(a,h+1.02,c,side?.07:reach,.07,side?reach:.07,steel)
        for(let i=0;i<reach;i+=1.8)box(a+du*(i-reach/2),h,c+dv*(i-reach/2),.06,1.04,.06,steel)
      }
      const p=side?0:1,q=1-p
      for(const s of [-1,1])box(d.u+s*q*1.65,h,d.v+s*p*1.65,.17,2.7,.17,steel)
      box(d.u,h+2.7,d.v,q*4+.24,.55,p*4+.24,red)
      const span=mylly?7:terminal?5.4:6.4
      for(const k of [-1,1]){
        const mid=1.76+(span-3.52)/4
        const a=d.u+k*q*mid,c=d.v+k*p*mid
        const width=(span-3.52)/2
        windows.box(a,h,c,q*width+.04,2.68,p*width+.04,glass)
        box(a,h+1.06,c,q*width+.09,.07,p*width+.09,aluminium)
        box(a,h+.08,c,q*width+.09,.16,p*width+.09,steel)
        for(const y of [.86,1.08])box(d.u+k*q*1.65,h+y,d.v+k*p*1.65,.24,.055,.24,white)
      }
      box(d.u,h+3.28,d.v,q*span+1.6,.24,p*span+1.6,mylly?0xf0f0eb:aluminium)
      for(const k of [-1,1])box(d.u+k*q*1.45,h+3.21,d.v+k*p*1.45,.31,.06,.31,white)
      if(mylly){
        for(let i=-56;i<=56;i++){
          const v=i*.11
          const u=d.u-1.6+.26*Math.max(0,Math.abs(v)-4)**2
          box(u,h+3.26,d.v+v,.16,1.04,.106,i%2?0xc2c9c9:0xe4e8e7)
        }
        box(d.u-1.5,h+4.3,d.v-3.1,.12,1.35,.12,steel)
        signs.face([d.u-1.58,h+4.88,d.v-3.78],[d.u-1.58,h+4.88,d.v-2.42],1.26,'M')
      }
      if(terminal&&down)for(const k of [-1,1]){
        box(d.u-5,h,d.v+3.3*k,1.25,3.86,1.25,0xbfbeb8)
        box(d.u-5,h+3.8,d.v+3.3*k,2.1,.52,2.1,0xa9aaa4)
      }
      const title='M   '+station.fi+'   '+d.label
      for(const k of [-1,1])signs.face([d.u+k*q*2+p*k*.16,h+2.71,d.v+k*p*2-q*k*.16],
        [d.u-k*q*2+p*k*.16,h+2.71,d.v-k*p*2-q*k*.16],.52,title)
    }
    const belt=b.lanes?createEscalator({run,rise:Math.abs(h),lanes:b.lanes,width:1.3*b.lanes,
      quality:'high',singleDirection:down?-1:1,skirt:mylly?'backlit':'glass'}):undefined
    if(belt){
      const start=down?b.end:x,dir=down?-sign:sign
      const origin=world([start,Math.min(0,h),b.lanes===3?.65:b.lanes===2?1.04:.39])
      const end=world([start+dir,Math.min(0,h),b.lanes===3?.65:b.lanes===2?1.04:.39])
      belt.group.position.set(...origin)
      belt.group.rotation.y=Math.atan2(origin[2]-end[2],end[0]-origin[0])
      group.add(belt.group)
      if(mylly)for(const v of [-1.95,-.65,.65,1.95]){
        for(let i=0;i<54;i++){
          const a=x+sign*run*i/54,c=x+sign*run*(i+1)/54
          const y=escalatorHeight(run*i/54,run,h),t=escalatorHeight(run*(i+1)/54,run,h)
          solid.quad([a,y+.13,v],[a,y+.83,v],[c,t+.83,v],[c,t+.13,v],accent)
        }
      }
    }
    if(b.lanes<2){
      const count=Math.ceil(Math.abs(h)/.16),step=run/count
      for(let i=0;i<count;i++){
        const u=x+sign*(i+.5)*step,y=h*(i+.5)/count
        const mid=b.lanes?1.69:1.04,width=b.lanes?1.3:2.6
        box(u,y-.19,mid,step+.003,.19,width,steel)
        box(u,y,mid,step*.8,.012,width,aluminium)
        for(const v of [mid-width/2,mid+width/2]){
          windows.box(u,y,v,step,.92,.07,glass)
          box(u,y+.92,v,step,.075,.09,accent)
        }
      }
    }
    const transfer=mylly?'Myllyaukio   ·   Bussi 1, 2':terminal?
      (down?'Bussi 11–18, 20, 21':'Korvatunturinpolku'):
      b.labels==='D'?'Kontulankaari   ·   Bussi 12, 14, 16':b.labels==='C'?'Bussi 16':'A   Bussi 21, 22   ·   B   Ostoskeskus'
    signs.face([x,2.62,-1.7*sign],[x,2.62,1.7*sign],.48,'↑  '+b.labels+'   Ulos • Ut')
    signs.face([x,2.22,-1.7*sign],[x,2.22,1.7*sign],.36,'↑  '+transfer)
    const low=Math.min(h,0),high=Math.max(h,0)
    for(const v of [-2.27,-.43]){
      windows.box(b.lift,low,v,2,high-low+2.48,.06,glass)
      for(const k of [-1,1])box(b.lift+k,low,v,.09,high-low+2.5,.1,aluminium)
    }
    for(const level of [0,h])for(const k of [-1,1]){
      const u=b.lift+k*1.02
      box(u,level+2.18,-1.35,.17,.34,1.84,steel)
      signs.face([u+k*.105,level+2.19,-1.35+.82*k],[u+k*.105,level+2.19,-1.35-.82*k],.3,'↑ Hissi • Hiss')
      box(u,level+.95,-2.16,.19,.28,.13,steel)
      box(u+k*.105,level+1.1,-2.16,.035,.07,.07,0xffd35a)
    }
    const car=new Group(),cab=new Batch(world)
    group.add(car)
    cab.box(b.lift,-.1,-1.35,2,.1,1.8,steel)
    cab.box(b.lift,2.35,-1.35,2,.1,1.8,white)
    for(const v of [-2.2,-.5])cab.box(b.lift,.92,v,2,.06,.06,aluminium)
    const dispose=cab.finish(car)
    return {dispose(){dispose();belt?.dispose()},update(clock:number){car.position.y=lift.y;belt?.update(clock)}}
  })
  const clean=[solid.finish(group),windows.finish(group,.32),signs.finish(group,world)]
  let disposed=false
  return {update(clock:number){for(const car of cars)car.update(clock)},dispose(){
    if(disposed)return
    disposed=true
    for(const fn of clean)fn()
    for(const car of cars)car.dispose()
  }}
}

export function createMellunmakiStations(stations:readonly Station[],surfaceKey='15-0',directions?:readonly MetroDirection[],defer=false){
  const group=new Group(),walks=new Map<string,MappedStationWalk>(),obstacles:Obstacle[]=[]
  const rooms=stations.filter(s=>[myllypuro,kontula,mellunmaki].includes(s.id)).map(station=>{
    const plan=stationPlan(station),columns=supports(plan),{walk,lifts}=stationWalk(plan)
    for(const x of columns)if(x%12===2)for(const u of [-.9,0,.9]){
      const [wx,,wz]=plan.world([x+u,0,0])
      obstacles.push({stationId:station.id,x:wx,z:wz,radius:.49})
    }
    const room=stationInterior(plan.world([plan.length/2,0,0]),defer,g=>build(plan,g,lifts,columns))
    room.group.name=station.fi
    group.add(room.group)
    walks.set(station.id,walk)
    const doors=stationDoors(plan,room.group,walk,surfaceKey,room.update,room.dispose,room.residency)
    if(station.id===myllypuro&&directions)Object.assign(doors[0],branchClearance(directions))
    return {...room,doors}
  })
  let clock=0
  return {group,walks,obstacles,doors:rooms.flatMap(r=>r.doors),update(dt:number){clock+=dt;for(const room of rooms)room.update(clock)},dispose(){
    group.removeFromParent()
    for(const room of rooms)room.dispose()
    group.clear()
  }}
}
export {createMellunmakiStructures} from './structures.js'
export {mellunmakiSurroundings} from './surroundings.js'
