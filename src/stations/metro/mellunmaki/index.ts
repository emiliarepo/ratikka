import {platformLightSteps} from '../../parts/platforms/illumination.js'
import {createEscalator,escalatorHeight} from '../../parts/escalator/index.js'
import {Group} from 'three'
import {Batch,type Obstacle,type Station} from '../../parts/platforms/frame.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {bandRed,metroRed} from '../../parts/platforms/symbols.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import {drawApproach} from '../../parts/access/approach.js'
import {cladWall,floorJoints,gaps,guard,hallCeiling,noticeCase,type Ceiling,type Cladding} from '../../parts/platforms/hall-finish.js'
import {stationPlan,myllypuro,kontula,mellunmaki,type Plan,type Bank} from './plan.js'
import {stationDoors} from './street.js'
import type {MetroDirection} from '../../../travel/metro/data.js'
import {branchClearance} from './clearance.js'
import {stationInterior} from '../../parts/access/street-portal.js'
import {stationWalk} from './walk.js'
import {mural} from './mural.js'
import {sideWindows} from '../../parts/platforms/own-light.js'
import {lampRow,named,sill,sillDepth,wallBay} from './terminus.js'
import {layDust,layStains} from '../../parts/platforms/stains.js'
import {hallStrip} from '../../parts/platforms/wayfinding.js'
import {metalCeiling} from './kontula-ceiling.js'
import {stoneBank} from './bank.js'
import {initialLevel} from '../../../render/levels.js'
import {column,layPaving,pavings,slatBench} from '../../parts/platforms/slabs.js'
import {bin,drain,mapCase} from '../../parts/platforms/belongings.js'
import {islandDirectory} from '../../parts/platforms/information.js'
import {signSymbol,signPaper} from '../../parts/platforms/symbols.js'

const ultra=initialLevel.passes===3
const steel=0x505963,aluminium=0xc6cbca,white=0xfffbea,red=0xe63c26,glass=0x699eae

// Exterior and soffit finishes follow the station photographs in the notes.
interface HallStyle {wall?:Cladding;base?:number;frame:number;ceiling:Ceiling;floor:number;joint:number;fascia:number}
const concrete={outer:0xdcdcd6,joint:0x9c9d98,pitch:2.4,base:0x4a4f52}
function hallStyle(station:string,labels:string):HallStyle{
  if(station===myllypuro)return {wall:{...concrete,inner:0xc9a86a},frame:0x2f4650,fascia:0xeeeeea,floor:0xa7a7a1,joint:0x868680,
    ceiling:{color:0xd8d2c4,joint:0xb1aa9b,pitch:1.5,lamp:'spot'}}
  if(station===mellunmaki)return {wall:labels==='B'?{outer:0x1f4860,inner:0xb9b4aa,joint:0x15313f,pitch:2,strokes:0xb9cfd6,base:0x8d8c86}:undefined,
    frame:0x4d585e,fascia:0xaaa9a2,floor:0xa79f94,joint:0x867f76,ceiling:{color:0xc6c0b4,joint:0x97928a,pitch:1.5,lamp:'spot'}}
  const d=labels==='D'
  return {wall:labels==='AB'?{...concrete,inner:0xb5b8b8}:undefined,base:d?0x8ba3b8:undefined,frame:d?0x54708a:steel,
    fascia:d?0x7f98ae:0xe2e2dd,floor:0xb2afa6,joint:0x918e86,ceiling:{color:0xc4c5c2,joint:0x8f9291,pitch:1.8,lamp:labels==='AB'?'spot':'strip'}}
}

// Where the platform map stands, and where there is room for a bench besides those of every level.
const maps:Record<string,readonly number[]>={[myllypuro]:[20,68,116],[kontula]:[8,45.5,104,128],[mellunmaki]:[20,80,128]}
const benches:Record<string,readonly number[]>={[kontula]:[56,89]}
const extra=(id:string)=>ultra?benches[id]??[]:[]

function supports({length,banks}:Plan){
  const positions:number[]=[]
  for(let x=2;x<length;x+=4){
    if(!banks.some(b=>Math.abs(x-b.lift)<3||Math.abs(x-b.x)<b.run+1))positions.push(x)
  }
  return positions
}

function* build(plan:Plan,group:Group,lifts:ReturnType<typeof stationWalk>['lifts'],columns:number[],line:readonly Station[]){
  const {world,length,half,banks,station}=plan
  const solid=new Batch(world),windows=new Batch(world),box=solid.box.bind(solid)
  const signs=signPanels<string>((c,text,h)=>{
    c.fillStyle=text.startsWith('↑')?'#17232f':metroRed
    c.fillRect(0,0,1024,h)
    c.fillStyle='white'
    c.textAlign='center'
    c.textBaseline='middle'
    c.font='bold '+Math.floor(h*.64)+'px Arial'
    c.fillText(text,512,h*.51,990)
  })
  const mylly=station.id===myllypuro,terminal=station.id===mellunmaki
  const hung=ultra&&station.id===kontula,old=ultra&&terminal
  // The signs of Mellunmäki hang over the platform in lit cases.
  const boards=signPanels<string>((c,_,h)=>hallStrip(c,0,h,station.fi,station.sv))
  const marks=signPanels<'escape'|'lift'|'band'>((c,kind,h)=>{
    if(kind==='band'){
      c.fillStyle=metroRed;c.fillRect(0,0,1024,h/2)
      c.fillStyle=signPaper;c.fillRect(0,h/2,1024,h/2)
      return
    }
    c.fillStyle=signPaper;c.fillRect(0,0,1024,h)
    const signs=kind==='escape'?['←','escape','→'] as const:['↑','lift','access','M'] as const
    const wide=1024/signs.length,s=Math.min(wide,h)
    for(const [i,symbol] of signs.entries()){
      if(kind==='escape'){
        c.fillStyle='#009c59';c.fillRect(i*wide,0,wide,h)
        if(symbol!=='escape'){
          c.fillStyle='white';c.font='bold '+Math.floor(s*.9)+'px Arial';c.textAlign='center';c.textBaseline='middle'
          c.fillText(symbol,(i+.5)*wide,h*.5)
          continue
        }
      }
      signSymbol(c,symbol,i*wide+(wide-s)/2,(h-s)/2,s)
    }
  })
  const tile=mylly?0xb7b8b2:terminal?0x9b7667:0xd9d4c9
  function slab(l:number,r:number,back:number,front:number,y:number,holes:Bank[],color:number){
    const cuts=holes.flatMap(b=>[
      [Math.min(b.x,b.end),Math.max(b.x,b.end),b.lanes===3?-1.95:-.26,b.lanes===3?1.95:2.34],
      [b.lift-1.04,b.lift+1.04,-2.27,-.43],
    ])
    if(y===0&&!ultra)floorJoints(solid,{l,r,back:back+.78,front:front-.78},.001,
      cuts.map(([l,r,back,front])=>({l,r,back,front})),terminal?0x76584e:0x878583)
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
  const bed=-1.62
  if(!terminal)box((start+finish)/2,bed,0,finish-start,.19,half*2+7.6,0x64615c)
  const roof=terminal?3.46:4.25
  // North of Kontula the tracks bend through the line of these walls, and the lining of the tunnel takes over.
  const walls=station.id===kontula?152.5:finish
  const upper=banks.filter(b=>b.h>0)
  slab(start,finish,-half-3.85,half+3.85,roof,upper,mylly?0xe0e0d8:0x888d90)
  for(const side of [-1,1]){
    yield
    const z=side*(half+3.76)
    if(ultra)box(length/2,-1.02,side*(half+3.1),length,.09,.2,0xc4962a)
    // Close the joint below the lining, including the sill under glazing.
    if(ultra||!terminal)box((start+walls)/2,bed,z,walls-start,(mylly?-.9:-1)-bed,.12,concrete.base)
    if(!ultra){
      box(length/2,.002,side*(half-.19),length,.018,.3,0xf5ecd1)
      box(length/2,.002,side*(half-.62),length,.019,.24,0xb6a77a)
    }
    for(let x=start;x<walls;x+=2.5){
      yield
      const w=Math.min(2.5,walls-x),mid=x+w/2
      const glazed=mylly||terminal&&side<0
      // The B hall floor crosses the platform walls below their usual top.
      const top=terminal&&upper.some(b=>x+w>b.l-.3&&x<b.r+.3)?upper[0].h-.24:4
      if(old){
        wallBay(solid,windows,x,w,top,half+3.76,side)
        if(named(x)&&top>3&&w>2.4){
          const v=side*(half+3.69)
          box(mid,1,side*(half+3.705),2.36,.54,.02,0x15171a)
          boards.face([mid+side*1.15,1.03,v],[mid-side*1.15,1.03,v],.48,'')
        }
        continue
      }
      if(glazed)windows.box(mid,-.9,z,w,Math.min(4.92,top+.9),.06,glass)
      else box(mid,-1,z,w,top+1,.12,terminal?ultra?0x503427:0x916a50:ultra?0x1b1e27:0x313336)
      box(x,-1,z,.1,top+1,.14,steel)
      if(!hung)box(mid,roof-.29,side*(half+.3),w-.12,.06,.22,white)
      if(!mylly&&!terminal){
        // The black lining faces the trains. Outside, the box is pale concrete.
        box(mid,-1.3,z+side*.13,w,5.95,.13,(x-start)%5<2.5?concrete.outer:concrete.outer-0x040404)
        box(x+.02,-1.3,z+side*.2,.035,5.95,.014,concrete.joint)
        box(mid,-1.3,z+side*.21,w,.7,.03,concrete.base)
        box(mid,4.52,z+side*.21,w,.13,.03,0x6f777b)
      }
      if(!ultra&&!mylly)box(mid,2.38,z-side*.1,w,.56,.11,terminal?0x69a6bf:bandRed,true)
      else if(!mylly&&!terminal&&(x<0||x>=length)){
        solid.quad([x,2.36,z-side*.14],[x+w,2.36,z-side*.14],[x+w,2.76,z-side*.14],[x,2.76,z-side*.14],bandRed)
        solid.quad([x,2,z-side*.14],[x+w,2,z-side*.14],[x+w,2.36,z-side*.14],[x,2.36,z-side*.14],0xdfe7ef,[1.2,1.2,1.2,1.2])
      }
      if(terminal&&side>0)for(let k=0;k<8;k++)box(x+k*.31,1.1,z-.08,.055,top-1.12,.04,ultra?0x3b251b:0x704734)
    }
    if(old){
      lampRow(solid,length,side*(half+.05),roof-.62)
      for(let x=14;x<length-6;x+=24)if(!banks.some(b=>x+2>Math.min(b.x,b.end,b.lift)-1&&x-2<Math.max(b.x,b.end,b.lift)+1)){
        const z=side*1.75
        box(x,2.42,z,3.5,.74,.1,0x15171a)
        for(const u of [-1.4,-.5,.5,1.4])box(x+u,3.16,z,.03,roof-3.3,.03,0x15171a)
        for(const s of [-1,1])boards.face([x-s*1.72,2.45,z+s*.054],[x+s*1.72,2.45,z+s*.054],.68,'')
      }
    }
    for(let x=10;x<length-3&&!hung&&!old;x+=24){
      yield
      const v=side*(half+3.55)
      signs.face([x+3*side,2.38,v],[x-3*side,2.38,v],.56,station.fi+'   '+station.sv)
      const destination=!terminal&&side>0?'Mellunmäki • Mellungsbacka':station.id===kontula?
        'Tapiola / Kivenlahti   ·   Itäkeskus':'Tapiola / Matinkylä   ·   Itäkeskus'
      signs.face([x+3*side,1.85,v],[x-3*side,1.85,v],.46,'↑  '+destination)
    }
  }
  // A lined soffit runs over the island between the stairwells.
  const lined=gaps(.2,length-.2,upper.map(b=>[Math.min(b.x,b.end,b.lift-1.2)-.3,Math.max(b.x,b.end,b.lift+1.2)+.3]))
  if(hung){
    const open=upper.flatMap(b=>[[Math.min(b.x,b.end)-.1,Math.max(b.x,b.end)+.1],[b.lift-1.1,b.lift+1.1]] as const)
    const whole=gaps(0,length,open),beside=gaps(0,length,whole)
    // Green ways out and blue lifts stand in the white of the band between the names.
    for(const side of [-1,1])for(let x=11;x<length-8;x+=16){
      const z=side*(half-.32)-side*.012
      marks.face([x+side*.47,2.985,z],[x-side*.47,2.985,z],.3,'escape')
      marks.face([x+3.4+side*.6,2.985,z],[x+3.4-side*.6,2.985,z],.3,'lift')
    }
    metalCeiling(solid,[...whole.map(([a,b])=>[a,b,true] as const),...beside.map(([a,b])=>[a,b,false] as const)],half,roof-.235,length,(a,b,h)=>signs.face(a,b,h,station.fi+'   '+station.sv),(a,b,h)=>marks.face(a,b,h,'band'))
  }else for(const [a,b] of lined)if(b-a>4)hallCeiling(solid,{l:a,r:b,back:old?-half-3.7:-half-.15,front:old?half+3.7:half+.15},roof-.235,
    ultra?{color:mylly?0xb9b3a4:terminal?0x7b756d:0x85888b,joint:mylly?0x9c9585:terminal?0x6d6760:0x4c5053,pitch:mylly?1.6:2.2,lamp:'spot'}:
    {color:mylly?0xcdc8bb:terminal?0x9b958c:0xb4b7b7,joint:mylly?0xa8a294:terminal?0x7c766e:0x83888a,pitch:1.8,lamp:'spot'})
  if(ultra&&terminal)for(const [a,b] of lined)for(let v=-half-3.6;v<half+3.6;v+=.12)
    solid.quad([a,roof-.24,v],[b,roof-.24,v],[b,roof-.24,v+.035],[a,roof-.24,v+.035],0x59534c)
  if(mylly&&ultra)stoneBank(solid,start,finish,half+3.76,roof)
  if(mylly){
    for(const side of [-1,1]){
      const z=side*(half+1.9)
      for(let x=0;x<length-1;x+=1.2)box(x,roof-.31,z,.075,.09,3.8,steel)
      for(const inset of [-1.25,0,1.25])box(length/2,roof-.34,z+inset,length,.12,.08,steel)
    }
  }
  const rows=[...columns.filter(x=>x%12===2),...extra(station.id)],boardsUp=maps[station.id]
  if(ultra){
    for(const x of boardsUp)mapCase(solid,x)
    for(const x of rows){
      // One bin on each side of the column, or beside the thinner posts of Myllypuro.
      for(const z of mylly?[.3]:terminal?[-.46]:[-.33,.33])bin(solid,x+(mylly?1.28:1.12),z)
      if(hung)drain(solid,x-2.3,0)
    }
  }
  for(const x of extra(station.id)){
    solid.box(x+1.12,0,0,.42,roof-.38,.3,0x8f9294)
    slatBench(solid,x-.35,2.1)
  }
  // The columns of Kontula carry the telephone for emergencies.
  if(hung)for(const x of rows)for(const s of [-1,1]){
    const at=x+1.12+s*.216
    solid.box(at,.98,0,.014,1.02,.22,0xb4b7b9)
    solid.box(at+s*.01,1.52,0,.014,.12,.09,0xb3221f)
    solid.box(at+s*.012,1.55,0,.014,.06,.05,0xf4f4f0)
    solid.box(at,2.16,0,.02,.17,.3,0xeceff0)
    solid.box(at,2.33,-.075,.02,.15,.15,0xc6271f)
    solid.box(at,2.33,.075,.02,.15,.15,0x1c6fb8)
  }
  for(const x of columns){
    yield
    if(!hung)box(x,roof-.45,0,.14,.23,half*2+7.5,old?0x8b867e:steel)
    if(x%12!==2)continue
    if(ultra){
      if(terminal)column(solid,x+1.12,0,.28,roof-.38,0xb5afa4,1.95)
      else if(mylly)for(const u of [-1.28,1.28])column(solid,x+u,0,.075,roof-.38,0x26383d)
      else box(x+1.12,0,0,.42,roof-.38,.3,0x8f9294)
      slatBench(solid,mylly?x:x-.35,2.1)
      continue
    }
    box(x,0,0,.24,roof-.38,.24,steel)
    for(const side of [-1,1]){
      yield
      box(x,.42,side*.35,2.6,.12,.43,0xc89657)
      box(x,.5,side*.13,2.6,.44,.07,0xc89657)
      for(const u of [-1,1])box(x+u,0,side*.35,.1,.42,.3,steel)
    }
  }
  if(mylly){
    box(length-1,0,0,.24,3.5,half*2,0x687476)
    signs.face([length-1.15,1.6,-2],[length-1.15,1.6,2],.54,'B   Suljettu • Stängd')
  }
  if(station.id===kontula){
    // A opens under a white arcade, with the M cube on the street corner.
    const ab=banks.find(b=>b.labels==='AB')!,edge=ab.r+3.6,h=ab.h
    box((ab.r+edge)/2+.2,h+3.4,(ab.back+ab.front)/2,edge-ab.r+.4,.24,ab.front-ab.back+.9,concrete.outer)
    hallCeiling(solid,{l:ab.r+.5,r:edge,back:ab.back,front:ab.front},h+3.38,{color:0x8f9190,joint:0x6d7070,pitch:1.8,lamp:'spot'})
    box(edge+.3,h+3.1,(ab.back+ab.front)/2,.2,.96,ab.front-ab.back+.9,concrete.outer)
    for(let i=0;i<6;i++)box(edge,h,ab.back+.5+i*(ab.front-ab.back-1)/5,.5,3.4,.5,concrete.outer)
    const x=edge-.6,z=ab.front-.6,y=h+4.15,s=.66
    box(x,h+3.6,z,.3,.55,.3,steel)
    box(x,y,z,1.3,1.3,1.3,0xd32f22)
    for(const [u,v,a,b] of [[0,1,1,0],[0,-1,-1,0],[1,0,0,-1],[-1,0,0,1]])
      signs.face([x+u*s-a*.55,y+.65,z+v*s-b*.55],[x+u*s+a*.55,y+.65,z+v*s+b*.55],1.1,'M')
  }
  drawApproach(plan.approach,solid,windows,z=>Math.abs(z)<half+4.4)
  const cars:{dispose():void;update(clock:number):void}[]=[]
  for(const lift of lifts){
    yield
    const b=lift.bank,{l,r,h,back,front,x,sign,run}=b
    const down=h<0,accent=mylly?0x148362:terminal?0x187096:0xe6c137
    const style=hallStyle(station.id,b.labels),{wall,frame}=style,hall={l,r,back,front}
    const bay=b.lanes===3?[-1.95,1.95]:[-.26,2.34]
    const holes=[{l:Math.min(x,b.end),r:Math.max(x,b.end),back:bay[0],front:bay[1]},{l:b.lift-1.04,r:b.lift+1.04,back:-2.27,front:-.43}]
    slab(l,r,back,front,h,down?[]:[b],style.floor)
    floorJoints(solid,hall,h,down?[{l:holes[0].l,r:holes[0].r,back:bay[0],front:bay[1]},holes[1]]:holes,style.joint)
    if(!down){
      box((l+r)/2,h+3.42,(back+front)/2,r-l+.8,.28,front-back+.8,style.fascia)
      hallCeiling(solid,hall,h+3.4,style.ceiling)
      // The fascia hides the roof edge from the street.
      for(const z of [back-.42,front+.42])box((l+r)/2,h+3.36,z,r-l+.98,.62,.14,style.fascia)
      for(const u of [l-.42,r+.42])box(u,h+3.36,(back+front)/2,.14,.62,front-back+.7,style.fascia)
      // Rails close the stairwell on the sides without a landing.
      const [a,c]=[Math.min(x,b.end),Math.max(x,b.end)]
      guard(solid,windows,'z',x-sign*.07,bay[0]-.1,bay[1]+.1,h)
      for(const v of [bay[0]-.1,bay[1]+.1])if(v<front-.3)guard(solid,windows,'x',v,a,c,h)
      box((a+c)/2,h-.4,bay[0]-.03,c-a,.38,.05,style.fascia)
      box((a+c)/2,h-.4,bay[1]+.03,c-a,.38,.05,style.fascia)
    }else{
      hallCeiling(solid,{l,r:Math.min(r,Math.min(x,b.end)-.1),back,front},h+3.39,style.ceiling)
    }
    if(style.base!==undefined){
      const deep=1.5
      for(const z of [back,front])cladWall(solid,'x',z,l,r,h-deep,deep-.02,z<0?-1:1,{outer:style.base,inner:0x5c666d,joint:0x5f7489,pitch:1.3})
      for(const u of [l,r])cladWall(solid,'z',u,back+.13,front-.13,h-deep,deep-.02,u===l?-1:1,{outer:style.base,inner:0x5c666d,joint:0x5f7489,pitch:1.3})
    }
    const closed=(u:number)=>wall&&(!mylly||u<=-16.9)
    for(const end of [l,r]){
      const door=b.doors.find(d=>!d.side&&Math.abs(d.u-end)<3)
      const ranges=door?[[back,door.v-1.72],[door.v+1.72,front]]:[[back,front]]
      for(const [a,c] of ranges){
        if(c<=a)continue
        // Photos show a glazed front beside each main door and a closed rear.
        if(wall&&(!door||station.id===mellunmaki)){
          cladWall(solid,'z',end,a,c,h,3.4,end===l?-1:1,wall)
          continue
        }
        const n=Math.ceil((c-a)/2.1),w=(c-a)/n
        for(let i=0;i<n;i++){
          const v=a+(i+.5)*w
          windows.box(end,h,v,.08,3.42,w,glass)
          box(end,h,v-w/2,.12,3.42,.09,frame)
          box(end,h+.12,v,.13,.14,w,frame)
          box(end,h+2.62,v,.12,.08,w,frame)
        }
      }
    }
    if(down)slab(l,r,back,front,h+3.63,[b],0xaeaaa5)
    for(const z of [back,front]){
      const out=z===back?-1:1,open=b.doors.filter(d=>d.side&&Math.abs(d.v-z)<2.5)
      const doors=open.map(d=>[d.u-3.2,d.u+3.2] as const)
      if(wall)for(const [a,c] of gaps(l,mylly?Math.min(r,-16.9):r,doors)){
        cladWall(solid,'x',z,a,c,h,3.4,out,wall)
        for(let u=a+3.4;u<c-2;u+=9)noticeCase(solid,'x',z-out*.13,u,h,-out as 1|-1)
      }
      for(let a=l;a<r;a+=2.6){
        const w=Math.min(2.6,r-a),mid=a+w/2
        if(closed(mid)||open.some(d=>Math.abs(d.u-mid)<2.5))continue
        box(a,h,z,.09,3.44,.14,frame)
        windows.box(mid,h,z,w,3.42,.06,glass)
        box(mid,h+3.05,z,w,.36,.15,style.fascia)
        box(mid,h+.02,z,w,.14,.15,frame)
        box(mid,h+1.05,z,w,.06,.15,frame)
      }
    }
    if(b.labels==='D'){
      // The rounded rooflight over the rebuilt D hall.
      const mid=(back+front)/2,a=l+4,c=r-3
      for(let i=0;i<8;i++){
        const p=Math.PI*i/8,q=Math.PI*(i+1)/8,y=(t:number)=>h+3.72+1.15*Math.sin(t),z=(t:number)=>mid-1.7*Math.cos(t)
        windows.quad([a,y(p),z(p)],[c,y(p),z(p)],[c,y(q),z(q)],[a,y(q),z(q)],0xdde3df)
        for(let u=a;u<=c+.01;u+=(c-a)/6)solid.quad([u-.04,y(p)+.02,z(p)],[u+.04,y(p)+.02,z(p)],[u+.04,y(q)+.02,z(q)],[u-.04,y(q)+.02,z(q)],0xcdd3d3)
      }
    }
    for(const d of b.doors){
      const {side}=d
      const p=side?0:1,q=1-p
      for(const s of [-1,1])box(d.u+s*q*1.65,h,d.v+s*p*1.65,.17,2.7,.17,steel)
      box(d.u,h+2.7,d.v,q*4+.24,.55,p*4+.24,red)
      const {span}=d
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
    const dispose=yield* cab.finishing(car)
    cars.push({dispose(){dispose();belt?.dispose()},update(clock:number){car.position.y=lift.y;belt?.update(clock)}})
  }
  const clean:(()=>void)[]=[]
  if(ultra){
    const holes=banks.filter(b=>b.h<0).flatMap(b=>[
      {l:Math.min(b.x,b.end),r:Math.max(b.x,b.end),back:b.lanes===3?-1.95:-.26,front:b.lanes===3?1.95:2.34},
      {l:b.lift-1.04,r:b.lift+1.04,back:-2.27,front:-.43}])
    clean.push(yield* layPaving(group,world,[0,length],()=>half,mylly?pavings.myllypuro:terminal?pavings.mellunmaki:pavings.kontula,.004,holes))
  }
  if(ultra){
    // A bench collects its marks on the side where people put their feet, and no two of them look alike.
    const marks=rows.flatMap((x,i)=>[
      {x:x-.35+(i%3-1)*.4,z:i%2?.62:-.7,long:1.9+i%4*.3,wide:.8},{x:x-.7+(i%2)*.8,z:i%2?-.55:.6,long:.9,wide:.6},{x:x+1.12,z:.05,long:1.1,wide:1}])
    clean.push(yield* layStains(group,world,marks,.004))
    if(old)clean.push(yield* layDust(group,world,[-1,1].map(s=>({from:0,to:length,front:s*(half+3.76-sillDepth/2),back:s*(half+3.72),y:sill}))))
  }
  clean.push(yield* boards.finishing(group,world),yield* marks.finishing(group,world))
  if(ultra)clean.push(islandDirectory(group,world,station,line,boardsUp))
  if(ultra&&station.id===kontula)clean.push(yield* mural(group,world,length,half+3.68))
  clean.push(yield* solid.finishing(group),yield* windows.finishing(group,.32),yield* signs.finishing(group,world))
  const lamplight=yield* platformLightSteps(group,{world,length},undefined,'covered',undefined,{half,openings:mylly||terminal?sideWindows(length,half+3.7,1,mylly?4:3.6):undefined})
  if(lamplight)clean.push(lamplight)
  let disposed=false
  return {update(clock:number){for(const car of cars)car.update(clock)},dispose(){
    if(disposed)return
    disposed=true
    for(const fn of clean)fn()
    for(const car of cars)car.dispose()
  }}
}

export function createMellunmakiStations(stations:readonly Station[],surfaceKey='15-0',directions?:readonly MetroDirection[],defer=false,line=stations){
  const group=new Group(),walks=new Map<string,MappedStationWalk>(),obstacles:Obstacle[]=[]
  const rooms=stations.filter(s=>[myllypuro,kontula,mellunmaki].includes(s.id)).map(station=>{
    const plan=stationPlan(station),columns=supports(plan),{walk,lifts}=stationWalk(plan)
    for(const x of columns)if(x%12===2)for(const u of [-.9,0,.9]){
      const [wx,,wz]=plan.world([x+u,0,0])
      obstacles.push({stationId:station.id,x:wx,z:wz,radius:.49})
    }
    const stand=(x:number,radius:number)=>{const [wx,,wz]=plan.world([x,0,0]);obstacles.push({stationId:station.id,x:wx,z:wz,radius})}
    for(const x of extra(station.id))for(const u of [-.9,0,.9])stand(x+u,.49)
    if(ultra)for(const x of maps[station.id])stand(x,.57)
    const room=stationInterior(plan.world([plan.length/2,0,0]),defer,g=>build(plan,g,lifts,columns,line))
    room.group.name=station.fi
    group.add(room.group)
    walks.set(station.id,walk)
    const doors=stationDoors(plan,room.group,walk,surfaceKey,room.update,room.dispose,room.residency)
    if(station.id===myllypuro&&directions)Object.assign(doors[0],branchClearance(directions,'mellunmaki',directions))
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
