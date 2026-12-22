import type {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork,signPanels} from '../../parts/platforms/finishes.js'
import {fitText} from '../../parts/platforms/wayfinding.js'
import {passage,passageCarry,passageEscalators,passageFloor,type Plan} from '../../parts/access/passage.js'
import {passageFinish} from '../../parts/access/passage-finish.js'
import {eastLevel,eastV as c,kamppiKStair as k,narinkkaWorld,terminalBend,terminalV} from './east-fit.js'
import {eastLiftRear,eastShafts,eastLiftAperture} from './east-lift-fit.js'
import {nightToe as night,nightEntrance} from './pavilion.js'
import {hallMaterials} from './materials.js'

const {deck:y,halfWidth:w}=k
const landing=([u,h,v]:Point)=>narinkkaWorld([u,h,terminalV(u)+v-c])
const across=(u:number,v:number)=>v-terminalV(u)+c
const west=-114,east=16,half=8,roof=3.65,core=2.94
const steel=0x9a9a94,black=0x242531,white=0xf5f2eb,stone=0xc6b49b
const sides=[-1,1] as const
const pier=-23
const liftWallEnd=-86

// Matkahuolto's terminal map numbers the facing rows in opposite directions.
// Scale the drawing between the Metro lift pair and the E escalator axis.
const bays=Array.from({length:34},(_,i)=>({
  number:i+1,side:i<17?-1:1,u:i<17?-17.35-i*5.73:-80.38+(i-17)*5.73,
}))

const labels={lift:'↑    M   Hissi / Hiss',metro:'M   Metro     E',north:'1–17     Laiturit',
  south:'18–35   Laiturit',kiosk:'R-kioski',wc:'WC',terminal:'K   Kaukoliikenne',square:'Narinkka   Narinken'}
type Legend=keyof typeof labels
const benches=[-15,-10,-5]

export function terminalSigns(world=landing,level=y,first=1,count=35){
  const signs=signPanels<Legend|number>((g,id,h)=>{
    g.textBaseline='middle'
    g.textAlign='center'
    if(typeof id==='number'){
      g.fillStyle='#161824';g.fillRect(0,0,1024,h)
      g.fillStyle='#fff';g.font=(h*.632)+'px Arial';fitText(g,String(id),181,h*.53,284)
      g.fillStyle='#ff303a';g.fillText('×',458,h*.5)
      g.fillStyle='#28538d';g.fillRect(610,h*.1,392,h*.8)
      g.fillStyle='#e3f7ff';g.font='bold '+h*.223+'px Arial';fitText(g,'Laituri  '+id,805,h*.33,361)
      g.font=(h*.193)+'px Arial';fitText(g,'Plattform  '+id,805,h*.674,361)
    }else{
      const shop=id==='kiosk'
      g.fillStyle=shop?'#0c5891':'#21416b';g.fillRect(0,0,1024,h)
      if(shop){g.fillStyle='#f6cc36';g.fillRect(0,0,1024,h*.123)}
      g.fillStyle='#fffcf2';g.font='bold '+h*.646+'px Arial'
      fitText(g,labels[id],512,h*(shop?.596:.53),927)
    }
  })
  const badge=typeof document==='undefined'?undefined:batchArtwork(96,96*count,g=>{
    g.fillStyle='#18212e';g.fillRect(0,0,96,96*count)
    g.textBaseline='middle';g.textAlign='center';g.font='bold 64px Arial'
    for(let i=first;i<first+count;i++){
      const b=96*(count-1-i+first)
      g.fillStyle=i<18||i>=41?'#138bde':'#17367e';g.fillRect(4,b+4,88,88)
      g.fillStyle='#fff';g.fillText(String(i),48,b+51)
    }
  })
  const batch=new Batch(world,badge)
  function panel(id:Legend|number,a:Point,b:Point,h:number){
    signs.face(a,b,h,id)
  }
  function blade(number:number,u:number,v:number){
    for(const d of sides){
      const x=u+d*.022
      const tile=(z:number,h:number):Point=>[x,level+h,v+d*z]
      batch.quad(tile(.23,2.91),tile(-.23,2.91),tile(-.23,3.376),tile(.23,3.376),white,undefined,1,.98/count,(number-first+.01)/count)
    }
  }
  return {panel,blade,finish(group:Group){
    const dispose=signs.finish(group,world),release=batch.finish(group)
    return ()=>{dispose();release();badge?.dispose()}
  }}
}

export function busGate(art:Batch,signs:ReturnType<typeof terminalSigns>,number:number,u:number,v:number,y:number,s:number){
  const z=v-s*.42
  for(const edge of sides){
    art.box(u+edge*.918,y,v-s*.204,.168,2.93,.48,stone)
    art.box(u+edge*.8,y,v-s*.114,.083,2.23,.43,steel)
    art.box(u+edge*.826,y+.89,z,.08,.23,.095,white)
    art.box(u+edge*.826,y+1.01,z-s*.05,.044,.044,.018,0xe49734)
  }
  art.box(u,y+2.2,v-s*.211,1.71,.73,.468,stone)
  art.box(u,y+2.26,z,1.72,.536,.085,black)
  signs.panel(number,[u+s*.842,y+2.3,z-s*.05],[u-s*.842,y+2.3,z-s*.05],.443)
  art.box(u,y,v-s*.12,.036,2.22,.058,steel)
  for(const d of sides){
    const x=u+d*.388
    art.box(x,y+.994,v-s*.15,.723,.127,.013,0xbdb7a5)
    art.box(x,y+.006,v-s*.149,.735,.071,.074,steel)
    art.box(u+d*.038,y,v-s*.173,.035,2.22,.052,0x616362)
    const z=v-s*.468
    art.quad([u+d*.769,y,z],[u+d*.946,y,z],[u+d*.946,y+2.91,z],[u+d*.769,y+2.91,z],
      0xd9cbb8,[.81,.32,.49,1.29])
  }
  art.box(u,y+2.91,v-s*.93,.04,.47,.47,black)
  signs.blade(number,u,v-s*.93)
}

export function terminalLanding(group:Group,quality:'light'|'high',lifts:boolean){
  const p=(u:number,v:number):Plan=>{
    const [x,,z]=landing([u,0,v])
    return [x,z]
  }
  const span=(u:number)=>[p(u,c+w),p(u,c-w)] as const
  const bank=passage(span(k.start),span(k.end),eastLevel,y,{lanes:[-1,1],skirt:'glass',walls:[false,false]})
  const shaft=new Batch(p=>p)
  const finish=passageFinish(shaft,{stone:0xc2bdb6,ceiling:0xe9e5d9,walls:0x87748c,way:0x574467},roof)
  finish.finish(bank)
  const ramps=passageEscalators(group,[bank],quality)
  const art=new Batch(landing),glass=new Batch(landing),textures=hallMaterials(landing,'terminal')
  const signs=terminalSigns(),pavilion=lifts?nightEntrance(group,quality):undefined
  const spans=(l:number,r:number)=>l<terminalBend&&terminalBend<r?[[l,terminalBend],[terminalBend,r]]:[[l,r]]
  function slab(batch:Batch,l:number,r:number,a:number,d:number,h:number,tint:number,light?:number[]){
    for(const [x,z] of spans(l,r))batch.quad([x,y+h,a],[z,y+h,a],[z,y+h,d],[x,y+h,d],tint,light)
  }
  function wall(l:number,r:number,v:number,h:number,top:number,tint:number){
    for(const [x,z] of spans(l,r))art.quad([x,y+h,v],[z,y+h,v],[z,y+top,v],[x,y+top,v],tint,[.43,.52,.94,1])
  }
  const block=(l:number,r:number,a:number,b:number,tint:number)=>
    art.box((l+r)/2,y,(a+b)/2,r-l,roof,b-a,tint)
  function sign(u:number,v:number,front:Legend,back:Legend){
    art.box(u,y+2.626,v,.08,.431,2.13,black)
    for(const d of sides){
      const x=u+d*.044
      signs.panel(d===1?front:back,[x,y+2.64,v+d*1.04],[x,y+2.64,v-d*1.04],.405)
      art.box(u,y+3.057,v+d*.78,.024,.33,.026,steel)
    }
  }

  function centre(l:number,r:number){
    slab(textures.floor,l,r,c-core,c+core,0,0x514f50)
    slab(textures.ceiling,l,r,c-core,c+core,roof,0xf5f5ee)
  }
  centre(west,-80)
  centre(-48.7,k.start)
  centre(k.end,night)
  for(const s of sides){
    const v=c+s*half,a=c+s*core,b=c+s*w
    const front=s===1?liftWallEnd:west
    slab(textures.floor,night,east,a,b,0,0x514f50)
    slab(textures.ceiling,night,east,a,b,roof,white)
    slab(textures.floor,k.start,k.end,a,b,0,0x514f50)
    slab(textures.ceiling,k.start,k.end,a,b,roof,white)
    slab(textures.floor,front,east,a,v,0,0xe3d3be,[1,1,.65,.65])
    slab(textures.ceiling,front,east,a,v,3.38,0x474348,[.98,.93,.6,.77])
    if(s===1){
      slab(textures.floor,west,front,a,eastLiftRear,0,0xd4c4ae)
      slab(textures.ceiling,west,front,a,eastLiftRear,3.38,0x49474b)
      block(front-.07,front,eastLiftRear,v,stone)
    }
    wall(west,east,a,3.38,roof,0xb8b3a5)
    for(const [l,r] of spans(west,east))art.box((l+r)/2,y+3.33,a+s*.064,r-l,.055,.103,0x958e83)
    slab(art,west,east,a+s*.018,a+s*.109,3.326,0xfff8e6,[2,2,2,2])
    for(let u=west+.12;u<east;u+=.24)slab(art,u-.072,u+.072,a+s*1.36,a+s*1.386,.006,0xd8d4c8)
    for(let u=front+1;u<east-1;u+=2.85){
      art.box(u,y+3.31,v-s*.57,1.56,.055,.093,0x222125)
      slab(art,u-.736,u+.736,v-s*.608,v-s*.532,3.306,0xfff8d8,[2,2,2,2])
      if(quality==='high')for(const h of [2.83,2.88]){
        const d=v+s*.016
        glass.quad([u-.72,y+h,d],[u+.72,y+h,d],[u+.72,y+h+.044,d],[u-.72,y+h+.044,d],0xfff8d8)
      }
    }
    const end=s===1?east:west
    block(end-.045,end+.045,c-half,c+half,0x746e64)
    for(let d=c-half+.45;d<c+half;d+=.9)
      art.box(end-s*.06,y+.12,d,.04,3.12,.876,0xc0b29f)
    wall(front,east,v+s*6.5,-.05,4.2,0x7d7772)
    slab(art,front,east,v,v+s*6.5,-.03,0x57595b)
    slab(art,front,east,v,v+s*6.5,4.16,0x343338)
    for(const x of [front,east])art.box(x,y-.05,v+s*3.25,.04,4.21,6.51,0x625e56)
    for(const [l,r] of spans(front,east))glass.quad([l,y,v],[r,y,v],[r,y+3.39,v],[l,y+3.39,v],0x81989e,[.54,.59,1.19,1.28])
    let start=front
    for(const u of [...bays.filter(b=>b.side===s).map(b=>b.u).sort((a,b)=>a-b),east+.95]){
      const len=u-.95-start
      for(let x=start+1.41;x<u-.98;x+=1.41)art.box(x,y,v,.048,3.38,.049,steel)
      for(const h of [.07,.88])art.box(start+len/2,y+h,v-s*.077,len,.052,.054,steel)
      start=u+.95
    }
    for(let u=front+2.6;u<east;u+=5.73){
      art.box(u,y,v+s*5.58,.65,4.2,.92,0xb7aa86)
      art.box(u,y+.95,v+s*5.58,.67,.24,.94,0xdda942)
      art.box(u,y+3.63,v+s*2.88,.113,.07,3.95,white)
      slab(art,u-.052,u+.052,v+s*.91,v+s*4.85,3.623,0xf2fbff,[2,2,2,2])
    }
  }

  for(const {number,u,side:s} of bays){
    const v=c+s*half,z=v-s*.42
    busGate(art,signs,number,u,v,y,s)
    for(let i=0;i<13;i++)slab(art,u-.014,u+.014,z-s*(.095+i*.24),z-s*(.232+i*.24),.009,0xe4ddca)
    textures.shadow(u,z,y+.016,1.44,.68)
    art.box(u+s*1.47,y+.09,v-s*.117,.89,2.75,.24,0x383435)
    if(quality==='high')for(let i=0;i<14;i++){
      const l=u+s*1.47
      wall(l-.38,l+.38,v-s*.245,.2+i*.114,.26+i*.114,0x212329)
    }
    if(number%3===0){
      const x=u-s*1.94
      for(const q of [-.32,.32]){
        art.box(x+q,y+.46,v-s*.46,.576,.06,.465,0xc18a52)
        art.box(x+q,y+.51,v-s*.251,.576,.459,.067,0xd79963)
        for(const t of [-1,1])art.box(x+q+t*.217,y,v-s*.449,.035,.46,.046,black)
      }
      textures.shadow(x,v-s*.449,y+.014,1,.6)
    }
    if([3,6,12,19,24,30].includes(number)){
      const x=u+s*1.17,b=v+s*1.8
      const livery=number%2?0xf8f4e3:0xd43f32
      art.box(x,y+.28,b+s*2.35,2.5,2.96,4.7,livery)
      art.box(x,y+1.21,b+s*2.42,2.55,1.77,4.61,0x17242c)
      art.box(x,y+1.12,b-s*.03,2.4,1.93,.11,0x1e2b34)
      for(const d of sides){
        const edge=x+d*1.117,centre=x+d*.027,z=b-s*.094
        art.quad([edge,y+1.31,z],[centre,y+1.31,z],[centre,y+2.51,z],[edge,y+2.51,z],0x526576,[.22,.38,.84,1.27])
        art.box(x+d*1.28,y+1.84,b+s*.17,.114,.46,.188,black)
        art.box(x+d*1.25,y+2.22,b+s*.17,.18,.045,.089,steel)
      }
      art.box(x,y+2.59,b-s*.11,1.74,.34,.06,0x15171b)
      art.box(x,y+.53,b-s*.022,1.42,.27,.078,black)
      textures.shadow(x,b+s*1.95,y-.02,2.1,2.68)
      for(const d of sides){
        const edge=x+d*1.21
        const wheel=(i:number,r:number):Point=>[edge+d*.072,y+.466+r*Math.cos(i*Math.PI/10),b+s*2.08+r*Math.sin(i*Math.PI/10)]
        for(let i=0;i<20;i++){
          art.quad(wheel(i,.49),wheel(i+1,.49),wheel(i+1,.265),wheel(i,.265),0x1b1b1c)
          art.quad(wheel(i,.265),wheel(i+1,.265),wheel(i+1,0),wheel(i,0),steel)
        }
        art.box(x+d*1.103,y-.026,b+s*2.08,.29,.49,.59,0x15161a)
        art.box(edge,y+.97,b+s*1.07,.154,.064,1.86,steel)
        art.box(edge,y+1.02,b+s*1.53,.152,2.01,.066,steel)
        art.box(edge+d*.1,y+2.42,b,.48,.083,.073,black)
        art.box(edge+d*.29,y+2.01,b,.149,.48,.138,black)
        art.box(x+d*.996,y+.52,b-s*.053,.38,.162,.126,white)
        art.box(x+d*.951,y+.705,b-s*.053,.285,.057,.091,0xf5c378)
      }
    }
  }

  if(lifts){
    let u=west
    for(const x of [...eastShafts].reverse()){
      wall(u,x-eastLiftAperture,eastLiftRear,0,3.38,0xdbd6c7)
      wall(x-eastLiftAperture,x+eastLiftAperture,eastLiftRear,2.253,3.38,0xdbd6c7)
      u=x+eastLiftAperture
    }
    wall(u,liftWallEnd,eastLiftRear,0,3.38,0xdbd6c7)
  }else wall(west,liftWallEnd,eastLiftRear,0,3.38,stone)
  for(const d of sides){
    const row=d===1?'south':'north',v=c+d*4.86
    sign(-37,v,'metro','metro')
    sign(-84,v,lifts?'lift':row,row)
    sign(-57.2,v,lifts?'lift':row,'metro')
    sign(-12,v,'metro',row)
  }
  for(const s of sides){
    const v=c+s*core
    wall(-80,-48.7,v,0,roof,0x675e51)
    for(let i=0;i<131;i++){
      const u=-80+i*.18
      wall(u,u+.178,v+s*.015,.13,3.37,[0xbc923b,0xbe963d,0xcaa042][i%3])
    }
    for(let i=0;i<7;i++){
      const x=-55.65+i
      art.box(x,y+.13,v+s*.042,.974,2.31,.048,0xebe4d4)
      for(let j=0;j<5;j++){
        art.box(x,y+.42+j*.297,v+s*.074,.964,.055,.028,0x6a6561)
        for(let l=0;l<7;l++)art.box(x-.389+l*.129,y+.48+j*.297,v+s*.076,.094,.18,.036,
          [0xe8c55a,0xcd5840,0x89b0be,0x83a559,0x9c8179][(i+j+l)%5])
      }
      art.box(x+.496,y,v+s*.141,.041,2.68,.04,steel)
    }
    glass.quad([-56.15,y,v+s*.13],[-49.15,y,v+s*.13],[-49.15,y+2.56,v+s*.13],[-56.15,y+2.56,v+s*.13],0x7f9fa4)
    art.box(-52.65,y+.01,v+s*.13,7,.29,.066,0x17528a)
    art.box(-52.65,y+2.32,v+s*.13,7,.17,.066,0xf8cd40)
    art.box(-52.65,y+2.49,v+s*.13,7,.55,.051,0x344256)
    signs.panel('kiosk',[-52.65-s*1.01,y+2.54,v+s*.161],[-52.65+s*1.01,y+2.54,v+s*.161],.434)
    const b=c+s*w
    const length=k.end-k.start,top=(x:number)=>y+roof+bank.rise*((x-k.start)/length-1)
    const edge=(x:number)=>Math.min(roof,passageFloor(bank,p(x,c+s*w/2))!-y+.164)
    for(let i=0;i<32;i++){
      const left=k.start+length*i/32,right=k.start+length*(i+1)/32
      const lo=edge(left),hi=edge(right)
      art.quad([left,y,b],[right,y,b],[right,y+hi,b],[left,y+lo,b],black,[.38,.48,.92,1])
      art.quad([left,y+lo-.104,b+s*.006],[right,y+hi-.104,b+s*.006],
        [right,y+hi,b+s*.006],[left,y+lo,b+s*.006],steel)
      art.quad([left,y+roof,b],[right,y+roof,b],[right,top(right),b],[left,top(left),b],white,[.88,.89,.67,.67])
    }
    for(let i=0;i<4;i++){
      const u=k.start+1.06+i*1.71
      art.box(u,y+.61,b+s*.052,1.58,1.48,.058,0x434044)
      art.box(u,y+.68,b+s*.091,1.46,1.34,.02,i%2?0x3c7f87:0xd49961)
      for(let j=0;j<9;j++){
        const a=u-.664+j*.15
        wall(a,a+.103,b+s*.109,.71,1.28+.32*Math.sin(i+j*3),i%2?0xb7d8d2:0xb35043)
      }
    }
  }
  block(-48.734,-48.7,c-core,c+core,0x344256)
  for(let i=0;i<60;i++){
    const at=(j:number,h:number):Point=>[-80-core*Math.sin(j*Math.PI/60),y+h,c+core*Math.cos(j*Math.PI/60)]
    const l=(j:number)=>.56+.27*Math.cos(j*Math.PI/30)
    art.quad(at(i,0),at(i+1,0),at(i+1,roof),at(i,roof),i%3?0xc6a741:0xd2ac4b,[l(i),l(i+1),1.31*l(i+1),1.31*l(i)])
  }
  block(k.start-.06,k.start,c-w,c+w,0x474645)
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20,b=(i+1)*Math.PI/20
    const at=(t:number,h:number):Point=>[pier+1.62*Math.cos(t),y+h,c+1.62*Math.sin(t)]
    const l=(t:number)=>.81+.24*Math.cos(2*t)
    art.quad(at(a,0),at(b,0),at(b,roof),at(a,roof),i%3?stone:0xbfae98,[l(a)*.5,l(b)*.5,l(b),l(a)])
  }
  textures.shadow(pier,c,y+.013,2.72)
  for(const x of benches){
    textures.shadow(x,c,y+.013,2.12,1.32)
    art.box(x,y+.312,c,3.41,.104,.38,black)
    art.box(x,y,c,.048,2.24,.048,steel)
    art.box(x,y+2.24,c,1.22,.065,.265,steel)
    art.box(x,y+2.225,c,1.08,.024,.228,white)
    for(const d of sides){
      art.box(x+d*1.24,y,c,.09,.38,.72,steel)
      for(let j=-2;j<=2;j++){
        const u=x+j*.66
        art.box(u,y+.421,c+d*.364,.618,.061,.49,0xcacccd)
        art.box(u,y+.5,c+d*.138,.606,.578,.055,0xb6b8b8)
        for(let i=0;i<5;i++)art.box(u,y+.593+i*.072,c+d*.17,.46,.022,.017,0x636468)
      }
    }
  }
  if(!pavilion)block(night,east,c-w,c+w,0x534e49)
  else for(const s of sides){
    const v=c+s*w
    art.quad([night,y,v],[east,y,v],[east,y+roof,v],[night,y+roof,v],0x526265)
    art.box((night+east)/2,y+2.86,v+s*.035,east-night,.174,.071,steel)
  }
  const last=c+5.33
  art.box(east-.138,y,last,.193,2.93,2.04,stone)
  art.box(east-.248,y,last,.071,2.23,1.63,0x5c6969)
  signs.panel(35,[east-.254,y+2.3,last-.854],[east-.254,y+2.3,last+.854],.445)
  art.box(east-.309,y,last,.043,2.24,.037,steel)
  for(let i=0;i<40;i++)slab(art,east-.327-i*.24,east-.187-i*.24,last-.015,last+.015,.006,0xd8d4c8)
  for(const [x,v,dir] of [[-104.5,eastLiftRear,-1],[4.5,c-half,1]]){
    art.box(x,y,v+dir*.06,2.35,2.38,.175,0x454448)
    for(const d of sides){
      art.box(x+d*.556,y,v+dir*.143,1.09,2.26,.058,steel)
      art.box(x+d*.149,y+.857,v+dir*.196,.054,.372,.075,black)
    }
    signs.panel('wc',[x-dir*.51,y+2.43,v+dir*.022],[x+dir*.51,y+2.43,v+dir*.022],.374)
  }
  art.box(k.start-.09,y+.57,c,.093,2.41,3.98,black)
  signs.panel('terminal',[k.start-.14,y+2.39,c-1.42],[k.start-.14,y+2.39,c+1.42],.42)
  for(const d of sides){
    const v=c+d*.919
    art.box(k.start-.151,y+.872,v,.034,1.36,1.771,0x203558)
    signs.panel(d===1?'south':'north',[k.start-.174,y+1.822,v-.827],[k.start-.174,y+1.822,v+.827],.339)
    for(let i=0;i<(d===1?18:17);i++){
      const n=d===1?18+i:17-i
      const z=v-.54+i%3*.54,h=y+1.64-.127*Math.floor(i/3)
      signs.panel(n,[k.start-.174,h,z-.214],[k.start-.174,h,z+.214],.107)
    }
  }

  const free=[shaft.finish(group),finish.disposeWith(group),art.finish(group),glass.finish(group,.29),
    textures.finish(group),signs.finish(group)]
  function support(u:number,z:number,h:number){
    const ramp=pavilion?.support(u,z,h)
    if(ramp!==undefined)return ramp
    const v=across(u,z),lateral=Math.abs(v-c)
    if(u>=-46.72&&u<k.end&&lateral<w-.21){
      const surface=u<k.start?eastLevel:passageFloor(bank,p(u,v))
      if(surface!==undefined&&Math.abs(surface-h)<.205)return surface
      return
    }
    if(Math.abs(h-y)>.18||u<west+.26||u>east-.26||lateral>half-.79)return
    if(u<liftWallEnd+.2&&v>eastLiftRear-.2||Math.abs(u+104.5)<1.37&&v>eastLiftRear-.46)return
    if(u< -48.45&&Math.hypot(Math.min(0,u+80),lateral)<core+.39)return
    if(u>k.start-.36&&u<k.end&&lateral<w+.32||u>night&&lateral<w+.22)return
    if(pavilion&&u>14.83&&Math.abs(z-8.96)<1.22)return
    if(Math.hypot(u-pier,v-c)<1.86||lateral<.84&&benches.some(x=>Math.abs(u-x)<1.94))return
    if(u>east-.56&&v>c+4)return
    if(lateral>half-.98&&bays.some(b=>b.number%3===0&&Math.abs(u-b.u+b.side*1.94)<.88&&b.side*(v-c)>0))return
    return y
  }
  function carry(u:number,v:number,y:number){
    if(u>night)return pavilion?.carry(u,v,y)
    if(u<k.start||u>k.end||Math.abs(v-terminalV(u))>w||support(u,v,y)===undefined)return
    return passageCarry(bank,p(u,across(u,v)))
  }
  function divider(a:Point,b:Point){
    if(pavilion?.divider(a,b))return true
    return a[0]>k.start+.12&&a[0]<k.end-.12&&(a[2]-terminalV(a[0]))*(b[2]-terminalV(b[0]))<0
  }
  return {support,carry,divider,car:pavilion?.car,
    update(clock:number){ramps.update(clock);pavilion?.update(clock)},
    dispose(){ramps.dispose();pavilion?.dispose();for(const f of free)f()}}
}
