import type {Batch,Point} from '../../../render/mesh.js'
import {box,dice,disc,patch,type Draw} from './draw.js'
import {tube} from './bicycle.js'

const iron=0x283336,zinc=0x858d87,rubber=0x1b2022,paper=0xe9e6da,card=0xa98459
const inks=[0xc8452f,0x2c5f86,0xe3b23a,0x3f7d58,0x24292b,0xb9578a,0xe07a35]
/** A sticker has a border, a field and a mark on it. Some have lost a corner. */
function sticker(m:Batch,i:number,x:number,y:number,z:number,size:number){
  const tilt=(dice(i)-.5)*.7,ink=inks[Math.floor(dice(i+40)*inks.length)],tall=dice(i+9)<.4?1.45:.72
  patch(m,x,y,z,size,size*tall,paper,tilt)
  patch(m,x,y,z+.0015,size*.86,size*tall*.84,ink,tilt)
  patch(m,x+size*.05,y+size*tall*.1,z+.003,size*.5,size*tall*.3,i%3?paper:0x24292b,tilt+.1)
  if(i%2)patch(m,x-size*.38,y+size*tall*.4,z+.0045,size*.3,size*.3,0x8b9187,tilt+.8)
}

/** Strips of the same poster, pulled off by somebody who gave up. */
function torn(m:Batch,x:number,y:number,z:number,w:number,h:number,ink:number){
  patch(m,x,y,z,w,h,0xcfcabb,.02)
  for(let i=0;i<5;i++){
    const part=dice(i+70)*.55+.3
    patch(m,x-w/2+(i+.5)*w/5,y+h/2-h*part/2,z+.0015,w/5-.004,h*part,i%2?ink:paper,.02)
  }
  for(const s of [-1,1])patch(m,x+s*w*.42,y+h*.47,z+.003,.05,.024,0xd8cfae,s*.5)
}

const cabinet:Draw=m=>{
  // The box stands nearer the wall than people could.
  const back=-.17,face=back+.17
  box(m,0,.05,back,.86,.3,.31,0x62625c)
  box(m,0,.665,back,.82,.95,.33,0x7f867d)
  box(m,0,1.16,back+.012,.88,.05,.4,0x636b65)
  for(const s of [-1,1]){
    box(m,s*.205,.655,face,.392,.9,.018,0x8d948a)
    for(let i=0;i<4;i++)box(m,s*.205,.27+i*.032,face+.011,.27,.012,.008,0x4c534e)
    for(const y of [.35,.95])box(m,s*.402,y,face+.008,.022,.09,.024,zinc)
  }
  box(m,.045,.7,face+.016,.03,.12,.022,iron)
  const front=face+.0115
  // The yellow plate that every box has.
  m.quad([-.29,.94,front],[-.17,.94,front],[-.23,1.044,front],[-.23,1.044,front],0xe2b92f)
  patch(m,-.23,.973,front+.0015,.012,.042,iron)
  patch(m,.31,1.05,front,.1,.042,paper)
  torn(m,.2,.77,front,.21,.297,0x2d5c7c)
  const at:[number,number,number][]=[[-.31,.8,.085],[-.2,.72,.07],[-.33,.62,.06],[-.12,.86,.05],[-.25,.52,.095],[.33,.53,.07],[.13,.5,.055],[.24,.45,.06],[-.09,.6,.045]]
  at.forEach(([x,y,size],i)=>sticker(m,i,x,y,front,size))
  // A name in one stroke of a fat pen.
  const line:[number,number][]=[[-.36,.38],[-.3,.5],[-.27,.36],[-.21,.47],[-.18,.37],[-.1,.46],[-.12,.37],[-.02,.43]]
  for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],[c,d]=line[i],n=Math.hypot(c-a,d-b),u=-(d-b)/n*.007,v=(c-a)/n*.007
    m.quad([a-u,b-v,front+.006],[c-u,d-v,front+.006],[c+u,d+v,front+.006],[a+u,b+v,front+.006],0x26282c)
  }
  // The sides have their share.
  for(const s of [-1,1])for(let i=0;i<3;i++){
    const y=.55+i*.17,z=back-.07+dice(i+s)*.12,h=.035+.02*i,x=s*.4115
    const a:Point=[x,y-h,z+s*.04],b:Point=[x,y-h+.01,z-s*.04],c:Point=[x,y+h,z-s*.037],d:Point=[x,y+h-.01,z+s*.043]
    m.quad(a,b,c,d,[0xc8452f,paper,0x2c5f86][i])
  }
}

/** Notes round a post, for those who have lost a cat or have a flat to let. The post itself belongs to the street. */
const notes:Draw=m=>{
  const r=.104
  function sheet(turn:number,y:number,w:number,h:number,body:number,seed:number,tabs:boolean){
    const n=4,span=w/r
    const at=(u:number,v:number,out=0):Point=>{
      const a=turn+(u-.5)*span
      return [(r+out)*Math.sin(a),y+v*h+(u-.5)*.02*(seed%3-1),(r+out)*Math.cos(a)]
    }
    const area=(u0:number,u1:number,v0:number,v1:number,c:number,out:number)=>{
      const steps=Math.max(1,Math.ceil((u1-u0)*n))
      for(let i=0;i<steps;i++){
        const a=u0+(u1-u0)*i/steps,b=u0+(u1-u0)*(i+1)/steps
        m.quad(at(a,v0,out),at(b,v0,out),at(b,v1,out),at(a,v1,out),c)
      }
    }
    const low=tabs?.2:0
    area(0,1,low,1,body,.001)
    if(tabs)for(let i=0;i<8;i++)if(i!==2&&i!==3&&i!==6)area(i/8+.008,(i+1)/8-.008,0,low,body,.001+.012*dice(i+seed))
    area(.12,.88,.86,.93,0x24292b,.0025)
    if(seed%2){
      area(.2,.8,.46,.8,0x9aa3a0,.0025)
      // Whoever it is has ears.
      area(.38,.62,.5,.68,0x5a4030,.004)
      area(.38,.45,.68,.74,0x5a4030,.004)
      area(.55,.62,.68,.74,0x5a4030,.004)
    }
    for(let i=0;i<(seed%2?3:7);i++)area(.12,.55+.33*dice(seed+i),(seed%2?.4:.79)-i*.06,(seed%2?.418:.808)-i*.06,0x6a6e6c,.0025)
    for(const u of [.02,.98])area(Math.max(0,u-.09),Math.min(1,u+.09),.95,1.03,0xd8cfae,.004)
  }
  sheet(.1,1.38,.21,.297,0xf0ede2,1,true)
  sheet(2.5,1.52,.21,.297,0xe7d97c,2,false)
  sheet(-1.75,1.18,.148,.21,0xcfcabb,4,true)
  // What stays when a note has gone, and what people stick on every post they pass.
  sheet(1.9,1.13,.15,.06,0xc9c2ae,6,false)
  const small:[number,number,number][]=[[-.35,1.02,0],[.45,1.24,1],[1.1,1.42,2],[-1,1.55,3],[3.9,1.2,4],[3.5,1.06,5]]
  for(const [turn,y,i] of small){
    const w=.05+.03*dice(i),h=.05+.02*dice(i+3)
    const at=(u:number,v:number,out:number):Point=>[(r+out)*Math.sin(turn+u*w/r),y+v*h,(r+out)*Math.cos(turn+u*w/r)]
    m.quad(at(-.5,-.5,.003),at(.5,-.5,.003),at(.5,.5,.003),at(-.5,.5,.003),paper)
    m.quad(at(-.42,-.4,.0045),at(.42,-.4,.0045),at(.42,.4,.0045),at(-.42,.4,.0045),inks[i])
  }
}

/** A hired scooter. `at` lays it down. */
function scooter(m:Batch,at:(x:number,y:number,z:number)=>Point){
  type Q=readonly [number,number,number]
  const rod=(a:Q,b:Q,w:number,h:number,c:number)=>m.beam(at(...a),at(...b),w,h,c)
  const pipe=(a:Q,b:Q,r:number,c:number,end=r)=>tube(m,at(...a),at(...b),r,c,end)
  const plate=(a:Q,b:Q,c:Q,d:Q,ink:number)=>m.quad(at(...a),at(...b),at(...c),at(...d),ink)
  const body=0xe4e6e2,dark=0x24282a
  for(const x of [-.44,.47]){
    const rim=(i:number,r:number,d:number)=>at(x+r*Math.cos(i*Math.PI/7),.115+r*Math.sin(i*Math.PI/7),d)
    for(let i=0;i<14;i++){
      m.quad(rim(i,.115,-.014),rim(i+1,.115,-.014),rim(i+1,.115,.014),rim(i,.115,.014),rubber)
      for(const s of [-1,1]){
        // The shoulder of the tyre, and the motor in the hub.
        m.quad(rim(i,.115,s*.014),rim(i+1,.115,s*.014),rim(i+1,.074,s*.027),rim(i,.074,s*.027),rubber)
        if(i%2===0)m.quad(rim(i,.074,s*.026),rim(i+1,.074,s*.026),rim(i+2,.074,s*.026),at(x,.115,s*.032),i%4?zinc:0x767d79)
      }
    }
  }
  // The deck holds the battery. Its edges are bevelled, and the top is rough rubber with a bare front edge.
  const from=-.33,to=.29
  for(const s of [-1,1]){
    plate([from,.166,s*.068],[to,.166,s*.068],[to,.14,s*.085],[from,.14,s*.085],body)
    plate([from,.14,s*.085],[to,.14,s*.085],[to,.098,s*.066],[from,.098,s*.066],dark)
    plate([to,.166,s*.068],[to+.09,.2,s*.034],[to+.09,.165,s*.034],[to,.098,s*.066],body)
    // Stripes that shine in the light of a car.
    plate([from+.03,.147,s*.0865],[from+.13,.147,s*.0865],[from+.13,.134,s*.0865],[from+.03,.134,s*.0865],0xd98a1f)
    pipe([.47,.115,s*.045],[.42,.3,s*.036],.013,dark)
    pipe([-.3,.135,s*.05],[-.44,.115,s*.045],.014,dark)
  }
  plate([from,.166,-.068],[to,.166,-.068],[to,.166,.068],[from,.166,.068],body)
  plate([from+.015,.1685,-.06],[to-.05,.1685,-.06],[to-.05,.1685,.06],[from+.015,.1685,.06],rubber)
  plate([from,.098,-.066],[to,.098,-.066],[to,.098,.066],[from,.098,.066],dark)
  plate([from,.166,-.068],[from,.166,.068],[from,.098,.066],[from,.098,-.066],dark)
  plate([to,.166,-.068],[to+.09,.2,-.034],[to+.09,.2,.034],[to,.166,.068],body)
  // Mudguards follow the wheels.
  for(const [x,a,b] of [[-.44,.5,2.9],[.47,.35,2.2]] as const)for(let i=0;i<4;i++){
    const p=a+(b-a)*i/4,q=a+(b-a)*(i+1)/4,r=.13,on=(t:number,z:number):Q=>[x+r*Math.cos(t),.115+r*Math.sin(t),z]
    plate(on(p,-.032),on(q,-.032),on(q,.032),on(p,.032),dark)
  }
  plate([-.568,.15,-.045],[-.568,.15,.045],[-.575,.255,.045],[-.575,.255,-.045],paper)
  plate([-.556,.128,-.02],[-.556,.128,.02],[-.552,.148,.02],[-.552,.148,-.02],0xa32018)
  // The stem folds at its foot. The code to hire it is on a plate below the bars.
  pipe([.43,.24,0],[.418,.33,0],.036,dark,.033)
  pipe([.418,.33,0],[.315,1.06,0],.029,body,.025)
  for(const y of [.42,.84]){
    const x=.418-(y-.33)*.141
    pipe([x,y,0],[x-.0085,y+.06,0],.0315,dark)
  }
  m.wire(at(.445,.3,.03),at(.35,1.03,.045),.004,dark)
  pipe([.322,1.0,0],[.305,1.1,0],.034,dark,.03)
  rod([.27,1.107,0],[.345,1.125,0],.082,.02,dark)
  plate([.283,1.121,-.03],[.33,1.132,-.03],[.33,1.132,.03],[.283,1.121,.03],0x3f5358)
  pipe([.352,.985,0],[.392,.985,0],.028,dark,.03)
  plate([.393,.965,-.02],[.393,.965,.02],[.393,1.005,.02],[.393,1.005,-.02],0xf2f3ea)
  for(const s of [-1,1]){
    pipe([.31,1.085,0],[.3,1.09,s*.12],.013,dark)
    pipe([.3,1.09,s*.12],[.287,1.085,s*.225],.0185,rubber,.017)
    m.wire(at(.325,1.08,s*.11),at(.355,1.06,s*.2),.006,zinc)
    pipe([.287,1.085,s*.225],[.286,1.085,s*.236],.0195,0xd98a1f)
  }
  m.wire(at(.01,.11,-.07),at(-.05,.005,-.15),.009,zinc)
}
const standing:Draw=m=>scooter(m,(x,y,z)=>{
  // It rests on its stand, a little to one side.
  const lean=-.09
  return [x,y*Math.cos(lean)+z*Math.sin(lean),z*Math.cos(lean)-y*Math.sin(lean)-.05]
})
const fallen:Draw=m=>scooter(m,(x,y,z)=>{
  const a=1.4
  return [x,y*Math.cos(a)+z*Math.sin(a)+.055,.52-y*Math.sin(a)+z*Math.cos(a)]
})

/** A roll cage that waits for the van, full of flattened boxes. */
const cage:Draw=m=>{
  for(const x of [-.33,.33])for(const z of [-.28,.28]){
    m.post([x,.06,z-.02],.055,.001,rubber)
    box(m,x,.055,z,.028,.11,.1,rubber)
    box(m,x,.12,z,.05,.03,.05,zinc)
  }
  box(m,0,.15,0,.8,.045,.66,zinc)
  for(const s of [-1,1]){
    for(const z of [-.31,-.105,.105,.31])box(m,s*.385,.94,z,.018,1.54,.018,0x9aa19c)
    for(const y of [.42,.8,1.2,1.7])box(m,s*.385,y,0,.014,.014,.63,0x9aa19c)
  }
  for(let i=0;i<4;i++)box(m,-.25+i*.17,.94,-.315,.012,1.54,.012,0x9aa19c)
  for(const y of [.5,1.7])box(m,0,y,-.315,.77,.014,.014,0x9aa19c)
  for(let i=0;i<9;i++){
    const h=.55+.75*dice(i+20),w=.4+.27*dice(i+4),x=(dice(i+8)-.5)*(.7-w),z=-.24+i*.052,lean=(dice(i+31)-.5)*.09
    const c=[card,0xb8956a,0x967148,0xc3a57c,0xd9d4c6][i%5]
    m.beam([x,.18,z],[x+lean,.18+h,z+lean*.6],w,.012,c)
    if(i%3===0)box(m,x+lean*.6,.18+h*.62,z+lean*.4+.009,w*.4,.05,.004,0x4a5a66)
  }
}

/** What a kitchen puts out in the evening. */
const sacks:Draw=m=>{
  const bag=(x:number,z:number,r:number,h:number,c:number,seed:number)=>{
    m.post([x,-.01,z],r*.86,h*.22,c,r,9)
    m.post([x,h*.21,z],r,h*.33,c,r*.93,9)
    m.post([x+.01,h*.54,z],r*.93,h*.28,c,r*.32,9)
    m.post([x+.015,h*.82,z],r*.2,h*.05,rubber,r*.18,6)
    for(let i=0;i<4;i++)m.beam([x+.015,h*.86,z],[x+.09*Math.cos(i*1.7+seed),h*.98,z+.08*Math.sin(i*1.7+seed)],.05,.01,c)
  }
  bag(-.24,-.04,.23,.66,0x2a2e30,0)
  bag(.17,-.08,.2,.56,0x343a3b,1)
  // Flattened boxes behind them, tied up with string.
  for(let i=0;i<5;i++)m.beam([.28+i*.012,0,-.2+i*.022],[.3-i*.01,.74-i*.05,-.27+i*.02],.44-i*.03,.014,[card,0xb8956a,0x967148][i%3])
  m.beam([.07,.4,-.15],[.51,.4,-.15],.012,.012,paper)
}

/** Old gum, trodden flat, among a few ends of cigarettes. */
const gum:Draw=m=>{
  for(let i=0;i<17;i++){
    const a=i*2.4,d=.09+.6*Math.sqrt(dice(i)),r=.011+.013*dice(i+5)
    disc(m,Math.cos(a)*d,.0085+i*.0001,Math.sin(a)*d*.8,r,[0x33322f,0x47443f,0x918d84,0x2b2b29][i%4],.8+.2*dice(i),a)
  }
  for(let i=0;i<5;i++){
    const x=(dice(i+12)-.5)*1.1,z=(dice(i+17)-.5)*.9,a=dice(i+3)*6.3
    m.beam([x,.012,z],[x+.026*Math.cos(a),.012,z+.026*Math.sin(a)],.008,.007,i%2?0xc48846:0xd9d5c8)
  }
}

/** A drink that somebody dropped. */
const stain:Draw=m=>{
  const c=0x2b2018
  const rim=(i:number,grow=1):Point=>{
    const a=i*Math.PI/7,r=(.17+.09*dice(i%14+50))*grow
    return [r*Math.cos(a)*1.3,.0075+.0004*grow,r*Math.sin(a)]
  }
  for(let i=0;i<14;i+=2)m.quad([0,.0079,0],rim(i+2),rim(i+1),rim(i),c)
  for(let i=0;i<14;i++)m.quad(rim(i,.99),rim(i+1,.99),rim(i+1,.9),rim(i,.9),c)
  // It ran along a joint for a while.
  m.quad([.2,.0082,-.02],[.2,.0082,.03],[.72,.0082,.045],[.74,.0082,.02],c)
  for(let i=0;i<6;i++)disc(m,-.3-.1*i*dice(i+2),.0083,(dice(i+60)-.5)*.5,.012+.017*dice(i+1),c)
}

/** A cup, a lid and a bag from the corner shop. */
const scraps:Draw=m=>{
  const cup=(x:number,z:number,a:number,c:number)=>{
    const dx=Math.cos(a),dz=Math.sin(a)
    m.beam([x,.037,z],[x+.1*dx,.03,z+.1*dz],.068,.066,c)
    m.beam([x-.006*dx,.038,z-.006*dz],[x+.006*dx,.038,z+.006*dz],.078,.076,iron)
  }
  cup(-.16,.04,.7,paper)
  disc(m,.02,.012,.2,.041,paper)
  // Crumpled paper has no flat side.
  for(const [x,z,s,c] of [[.21,-.07,.055,0xb99669],[-.03,-.15,.035,0xdcd8cb]])for(let i=0;i<3;i++)
    m.beam([x-s,.012+i*.012,z+(i-1)*s*.7],[x+s*(.6+.3*i),.02+i*.011,z-(i-1)*s],s*(1.1-i*.2),s*.7,c)
  m.beam([-.27,.01,-.13],[-.17,.012,-.18],.07,.004,0xc8452f)
}

/** A stick of a hand's breadth less than a man, orange with two bands that shine in the lamps of a plough. It never stands quite upright. */
const pole:Draw=m=>{
  tube(m,[0,-.05,0],[.035,1.5,.02],.017,0xd9571c)
  for(const y of [1.18,1.36])tube(m,[.0275*y/1.18,y,.016],[.0275*(y+.07)/1.18,y+.07,.0175],.0195,0xe9ecea)
}
/** A sledge of plastic, stood on its end against the wall, with its string. Its colour comes from the pool. */
const sledge:Draw=m=>{
  const rows=9,long=.86,half=.21,at=(i:number,u:number,lift=0):Point=>{
    // The front curls up, and here that is the top.
    const t=i/rows,wide=half*(t>.8?1-(t-.8)*1.5:t<.06?.94:1),curl=t>.72?(t-.72)**2*1.9:0
    return [u*wide,.01+long*t*.985,-.1-.1*t+curl+lift+.055*Math.abs(u)**3]
  }
  for(let i=0;i<rows;i++)for(let j=0;j<8;j++){
    const u=j/4-1,v=(j+1)/4-1,rib=j%3===1?.62:.86-.1*(i%2)
    m.quad(at(i,u),at(i,v),at(i+1,v),at(i+1,u),[0xffffff,0xe9e9e9][Number(rib<.7)])
    m.quad(at(i,v,-.012),at(i,u,-.012),at(i+1,u,-.012),at(i+1,v,-.012),0xb8b8b8)
  }
  for(const s of [-1,1])for(let i=0;i<rows;i++)m.beam(at(i,s),at(i+1,s),.02,.02,0xd8d8d8)
  const top=at(rows,0,.01),string:Point[]=[[-.08,top[1]-.03,top[2]],[-.1,.52,.03],[-.02,.36,.04],[.09,.5,.03],[.08,top[1]-.03,top[2]]]
  for(let i=1;i<string.length;i++)m.beam(string[i-1],string[i],.009,.009,0x24292b)
}

export const shapes={pole,sledge,cabinet,notes,scooter:standing,fallen,cage,sacks,gum,stain,scraps}
export type Clutter=keyof typeof shapes
