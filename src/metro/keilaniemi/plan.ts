import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {FlightSpan,TicketHall} from '../passage/hall.js'
import type {Entrance,Station} from '../stations/frame.js'
import {bend,direction,join,KEILANIEMI,KEILA_A,KEILA_B,KEILA_F,KEILA_G,line,radians,right,slide,surface,tangent,
  type KeilaSample,type KeilaStreet,type XZ} from './geometry.js'

export const keilaColours={floor:0x9ca5ae, wall:0x0b3e87, dark:0x1d2831, accent:0xd54a2a}
const lanePitch=1.8
export const keilaLanes=3
export const keilaBankWidth=lanePitch*keilaLanes
export const keilaShaftHalf=3.63
export const keilaHallTop=3.26
export const keilaLinkHalf=1.7

type Stair={s:number;run:number;base:number;rise:number}
export interface KeilaLink {
  a:string;b:string;sign:1|-1; gateS:number;gateD:number;gateHalf:number
  sideLength:number; sideBreaks:readonly number[]; stairs:readonly Stair[]
  side:KeilaSample
  street(entrance:string):KeilaStreet
}

function near(s:number,c:number,r:number){return Math.max(0,1-Math.abs(s-c)/r)}
const xz=(a:{x:number;z:number}):XZ=>[a.x,a.z]

export function keilaniemiFit(station:Station,door:Entrance,streets:readonly KeilaStreet[]){
  if(station.id!==KEILANIEMI)return
  const north=door.id===KEILA_B||door.id===KEILA_G
  const [main,other]=north?[KEILA_B,KEILA_G]:[KEILA_A,KEILA_F]
  const a=streets.find(q=>q.entrance===main),b=streets.find(q=>q.entrance===other)
  if(!a||!b)throw Error('Keilaniemi requires both mapped thresholds at each station end')

  const yHall=north?-2.2:-1.1
  const [x,y,z]=door.landing,deck:XZ=[x,z]
  const axis=radians(north?202.5:22.5), highYaw=axis+Math.PI
  // The mapped feet of both lower runs are outside the 90 m simulator island.
  // Keep the 30° moving section and translate its centreline to the aligned
  // berth, rather than inventing a steeper run or stepping into the railbed.
  const balance=2.15, slope=Math.tan(Math.PI/6)
  const runLow=(yHall-y)/slope+balance
  const runHigh=(a.y-yHall)/slope+balance
  const lowApron=3.8,nudge=north?11.8:12.4
  const bottom=slide(deck,axis,-lowApron)
  const top=slide(bottom,axis,-runLow)
  const hallStart=slide(top,axis,-nudge)
  // OSM upper footway/flight alignments. Straight entry and exit combs
  // are included; the slight footprint offsets are part of this fit.
  const upper:XZ=north?[-6463.85,-695.8]:[-6519.65,-571.75]
  const foot=slide(upper,highYaw,runHigh)
  const entryYaw=a.bearing+Math.PI
  const lead=slide(xz(a),entryYaw,2.4)
  const upperLead=slide(upper,highYaw,-2.05)
  const toe=slide(foot,highYaw,2.25)
  const roomYaw=axis
  const elbow=north
    ? bend(toe,hallStart,highYaw,roomYaw,17.2,10.5)
    : bend(toe,hallStart,highYaw,roomYaw,13.2,11.3)
  const mainAxis=join([
    surface(line(xz(a),lead),a.y,a.y,1.76,2.38),
    surface(bend(lead,upperLead,entryYaw,highYaw,north?4:6.25,north?3.25:9.1),a.y,a.y,2.38,keilaShaftHalf),
    surface(line(upperLead,upper),a.y,a.y,keilaShaftHalf),
    surface(line(upper,foot),a.y,yHall,keilaShaftHalf,keilaShaftHalf,'bank'),
    surface(line(foot,toe),yHall,yHall,keilaShaftHalf),
    surface(elbow,yHall,yHall,keilaShaftHalf,5.45),
    surface(line(hallStart,top),yHall,yHall,5.45,keilaShaftHalf),
    surface(line(top,bottom),yHall,y,keilaShaftHalf,keilaShaftHalf,'bank'),
    surface(line(bottom,deck),y,y,keilaShaftHalf,1.92),
  ])
  const at=mainAxis.cuts
  const flights:(FlightSpan&{base:number;speed:number})[]=[
    {s:at[3],run:at[4]-at[3],base:a.y,rise:yHall-a.y,speed:escalatorSpeed(runHigh,a.y-yHall)},
    {s:at[7],run:at[8]-at[7],base:yHall,rise:y-yHall,speed:escalatorSpeed(runLow,yHall-y)},
  ]
  const sideSign:1|-1=north?-1:1, gateHalf=1.7
  const gateS=at[6]+4.3,gateD=5.45
  const gateAxis=mainAxis.pose(gateS)
  const gate: XZ=slide([gateAxis.px,gateAxis.pz],axis,0,gateD*sideSign)
  const linkYaw=axis-sideSign*Math.PI/2
  const sideYaw=b.bearing+Math.PI
  const sideFront=xz(b)
  const gates=[1.55,3.8,1.15,3.7,1.1,4.15]
  const sideCumulative=gates.map((_,i)=>gates.slice(0,i+1).reduce((a,c)=>a+c,0))
  const sideNodes=[sideFront,...sideCumulative.map(s=>slide(sideFront,sideYaw,s))]
  const stairYs=[b.y,b.y,b.y+(yHall-b.y)*.323,b.y+(yHall-b.y)*.323,b.y+(yHall-b.y)*.646,
    b.y+(yHall-b.y)*.646,yHall]
  const stairLegs=gates.map((_,i)=>surface(line(sideNodes[i],sideNodes[i+1]),stairYs[i],stairYs[i+1],
    i?keilaLinkHalf:1.24,keilaLinkHalf,i%2?'stair':'level'))
  const corridorBegin=sideNodes.at(-1)!
  // Underpasses follow the OSM 408848205 / 408848504 first long leg.
  // Join their innermost end around the authored public mezzanine wall.
  const merge=slide(gate,linkYaw,-4.45)
  const connector=tangent(corridorBegin,merge,sideYaw,linkYaw,north?-5:5.25,north?4.1:-4.4)
  const side=join([
    ...stairLegs,
    ...connector.map(leg=>surface(leg,yHall,yHall,keilaLinkHalf)),
    surface(line(merge,gate),yHall,yHall,keilaLinkHalf),
  ])
  const stairs:Stair[]=stairLegs.flatMap((leg,i)=>leg.kind==='stair'?
    [{s:side.cuts[i],run:leg.length,base:leg.y0,rise:leg.y1-leg.y0}]:[])
  // The jamb side stays straight through the aperture. The short shoulder
  // outside either jamb keeps the wall from occupying the visible opening.
  const halfAt=(s:number,rail=true)=>{
    let half=mainAxis.grade(s).half
    if(s>=at[6]&&s<=at[7])half=Math.max(half,gateD*Math.min(1,1.88*near(s,gateS,7.8)))
    return half-(rail ? .29 : 0)
  }
  const link:KeilaLink={
    a:main,b:other,sign:sideSign,gateS,gateD,gateHalf,stairs,sideLength:side.length,sideBreaks:side.cuts,
    side:side.sample,street:id=>id===other?b:a,
  }
  const obstacles:TicketHall['obstacles']=[
    {s:gateS-2.85,offset:-sideSign*3.1,halfS:.24,halfOffset:.25},
    {s:gateS+3.45,offset:-sideSign*3.1,halfS:.24,halfOffset:.25},
    {s:gateS+2.03,offset:sideSign*4.3,halfS:.43,halfOffset:.32},
  ]
  const hall:TicketHall={
    stationId:station.id,nameFi:station.fi,nameSv:station.sv,activeExit:door.label,
    zone:'AB',style:'modern-glass',accent:keilaColours.accent,exits:north?['B','G']:['A','F'],
    start:at[6],end:at[7],halfWidth:gateD,walkHalf:gateD-.29,
    ceiling:keilaHallTop,hasLift:true,hasShops:false,hasCompass:false,
    floorTint:keilaColours.floor,wallTint:keilaColours.wall,ceilingTint:keilaColours.dark,exitAlcoves:false,fixtures:[],obstacles,
  }

  const sample:KeilaSample=(s,d=0)=>{
    s=Math.max(0,Math.min(mainAxis.length,s))
    const p=mainAxis.sample(s,d),half=halfAt(s)
    for(const f of flights){
      const u=s-f.s
      if(u>=0&&u<=f.run){
        const y=f.base+escalatorHeight(u,f.run,f.rise)
        const slope=(escalatorHeight(u+.001,f.run,f.rise)-escalatorHeight(u-.001,f.run,f.rise))/.002
        return {...p,y,slope,half,carry:f.speed}
      }
    }
    return {...p,half}
  }
  return {length:mainAxis.length,sample,flights,breaks:at,hall,
    link,mainAxis,door,axis,halfAt,deck,right:right(axis),incoming:direction(axis)}
}
export type KeilaFit=NonNullable<ReturnType<typeof keilaniemiFit>>
