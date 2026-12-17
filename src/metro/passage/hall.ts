import {eastRoom,isEastHall,paintEastHall} from '../east/halls.js'
import {CanvasTexture,SRGBColorSpace} from 'three'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {concourseFor,type ConcourseStyle,type FareZone} from '../stations/profiles.js'

export interface TicketHallObstacle {
  s:number
  offset:number
  halfS:number
  halfOffset:number
}

export interface TicketHallFixture {
  kind:'machine'|'reader'|'pillar'|'lift'|'alcove'
  s:number
  offset:number
  facing:1|-1
  label?:string
}

export interface TicketHall {
  stationId:string
  nameFi:string
  nameSv:string
  zone:FareZone
  style:ConcourseStyle
  start:number
  end:number
  halfWidth:number
  walkHalf:number
  ceiling:number
  exits:readonly string[]
  activeExit:string
  hasLift:boolean
  exitAlcoves:boolean
  hasShops:boolean
  hasCompass:boolean
  accent:number
  floorTint:number
  wallTint:number
  ceilingTint:number
  fixtures:readonly TicketHallFixture[]
  obstacles:readonly TicketHallObstacle[]
}

export interface FlightSpan {
  s:number
  run:number
  rise:number
}

export interface BendRadii {
  firstRadius?:number
  lastRadius?:number
}

const CORRIDOR_HALF=1.8
const CORRIDOR_WALK_HALF=1.54
const CORRIDOR_CEILING=3.54
const WALL_WALK_INSET=.36
const TAPER_SPAN=1
const MIN_HALL_LENGTH=6.4
const MAX_HALL_LENGTH=16
const FLIGHT_BUFFER=1.2
const PORTAL_BUFFER=2.5

function subtractInterval(spans:[number,number][],cutStart:number,cutEnd:number):[number,number][]{
  const out:[number,number][]=[]
  for(const [a,b] of spans){
    if(cutEnd<=a||cutStart>=b){
      out.push([a,b])
      continue
    }
    if(cutStart>a)out.push([a,cutStart])
    if(cutEnd<b)out.push([cutEnd,b])
  }
  return out
}

export function planTicketHall(
  station:Station,
  activeExit:string,
  breaks:readonly number[],
  flights:readonly FlightSpan[],
  bends?:BendRadii,
):TicketHall|undefined{
  if(breaks.length<6)return undefined
  const length=breaks[breaks.length-1]
  // Straight segments in passage(): [0, a], [u, v], [w, length].
  // Keep clear of tight turns adjacent to [u, v] so a curved corridor wall never intrudes into the hall.
  const firstPad=bends?.firstRadius?Math.min(7.5,Math.abs(bends.firstRadius)+2.2):0
  const lastPad=bends?.lastRadius?Math.min(7.5,Math.abs(bends.lastRadius)+2.2):0
  const midStart=breaks[2],midEnd=breaks[3]
  const paddedMid:[number,number]=midEnd-midStart>=MIN_HALL_LENGTH+firstPad+lastPad+1.4
    ?[midStart+firstPad,midEnd-lastPad]
    :midEnd-midStart>=MIN_HALL_LENGTH+lastPad+1.4
      ?[midStart,midEnd-lastPad]
      :[midStart,midEnd]
  let candidates:[number,number][]=[
    [breaks[0],breaks[1]],
    paddedMid,
    [breaks[4],breaks[5]],
  ]
  candidates=subtractInterval(candidates,0,PORTAL_BUFFER)
  candidates=subtractInterval(candidates,length-PORTAL_BUFFER,length)
  for(const f of flights){
    candidates=subtractInterval(candidates,f.s-FLIGHT_BUFFER,f.s+f.run+FLIGHT_BUFFER)
  }
  const usable=candidates.filter(([a,b])=>b-a>=MIN_HALL_LENGTH+1.2)
  if(!usable.length)return undefined

  // Prefer the level straight immediately upstream of the longest descent flight.
  const mainFlight=flights.reduce<FlightSpan|undefined>((best,f)=>!best||f.run>best.run?f:best,undefined)
  const upstream=mainFlight?usable.filter(([,b])=>b<=mainFlight.s+FLIGHT_BUFFER+1e-6):[]
  const chosen=upstream.length
    ?upstream[upstream.length-1]
    :usable.reduce((best,span)=>(span[1]-span[0]>best[1]-best[0]?span:best))

  const available=chosen[1]-chosen[0]-1.2
  const hallLength=Math.min(MAX_HALL_LENGTH,Math.max(MIN_HALL_LENGTH,available))
  const end=chosen[1]-.6
  const start=end-hallLength
  return furnishTicketHall(station,activeExit,start,end)
}

export function furnishTicketHall(station:Station,activeExit:string,start:number,end:number,width?:number):TicketHall {
  const mid=(start+end)/2,hallLength=end-start
  const {accent,concourse}=concourseFor(station.id)
  const halfWidth=width??concourse.halfWidth
  const walkHalf=halfWidth-WALL_WALK_INSET
  const exits=[...new Set(station.entrances.map(e=>e.label))]

  const fixtures:TicketHallFixture[]=[]
  const obstacles:TicketHallObstacle[]=[]

  // Open-plan HSL card reader pillars (lukijapilarit) across the concourse flanks near the escalator throat.
  // Central lane |offset| <= 1.65 stays clear for unobstructed straight-through walking and QA raycasts.
  const readerS=end-(station.id==='1000106'?.7:Math.min(2.1,hallLength*.22))
  const readerOffsets=halfWidth>=4.8?[-3.35,-2.12,2.12,3.35]:[-2.12,2.12]
  for(const offset of readerOffsets){
    fixtures.push({kind:'reader',s:readerS,offset,facing:offset<0?1:-1})
    obstacles.push({s:readerS,offset,halfS:.24,halfOffset:.24})
  }

  // Keep the mall and island approaches clear of the generic arcade.
  const island=station.id==='1000108', mall=station.id==='1000107'
  const north=station.id==='1000105'&&activeExit==='A'
  // HSL ticket machines (lippuautomaatit) lined along the left concourse wall.
  const machineOffset=-(halfWidth-.44)
  const kurvi=station.id==='1000106'
  const machineCount=mall||island||kurvi?0:hallLength>=11?3:2
  for(let i=0;i<machineCount;i++){
    const ms=mid+1.2+(i-(machineCount-1)/2)*1.45
    fixtures.push({kind:'machine',s:ms,offset:machineOffset,facing:1})
    obstacles.push({s:ms,offset:machineOffset,halfS:.48,halfOffset:.4})
  }

  // Cylindrical concourse columns framing the central walkway on wide halls.
  if(halfWidth>=4.4&&!mall&&!north&&!kurvi){
    const pillarOffset=halfWidth-1.55
    const pillarRows=hallLength>=11.5?[start+3.4,end-3.6]:[mid]
    for(const ps of pillarRows){
      for(const side of [-1,1] as const){
        const offset=side*pillarOffset
        fixtures.push({kind:'pillar',s:ps,offset,facing:side===1?-1:1})
        obstacles.push({s:ps,offset,halfS:.32,halfOffset:.32})
      }
    }
  }

  // Lift lobby (Hissi / Hiss) recessed into the right concourse wall.
  if(island){
    fixtures.push({kind:'lift',s:end-.14,offset:2.84,facing:-1})
  }else if(concourse.hasLift&&!mall&&!kurvi){
    fixtures.push({kind:'lift',s:mid+1.0,offset:halfWidth-.06,facing:-1})
  }

  // Shared-hub exit alcoves (e.g. Sörnäinen A–E) on the streetward flanks.
  if(concourse.exitAlcoves&&exits.length>1&&!kurvi){
    const others=exits.filter(l=>l!==activeExit)
    others.slice(0,2).forEach((label,idx)=>{
      const side:1|-1=idx===0?1:-1
      fixtures.push({kind:'alcove',s:start+2.1,offset:side*(halfWidth-.08),facing:side===1?-1:1,label})
    })
  }

  return {
    stationId:station.id,
    nameFi:station.fi,
    nameSv:station.sv,
    zone:concourse.zone,
    style:concourse.style,
    start,
    end,
    halfWidth,
    walkHalf,
    ceiling:concourse.ceiling,
    exits,
    activeExit,
    hasLift:concourse.hasLift,
    exitAlcoves:concourse.exitAlcoves,
    hasShops:concourse.hasShops,
    hasCompass:concourse.hasCompass,
    accent,
    floorTint:concourse.floorTint,
    wallTint:concourse.wallTint,
    ceilingTint:concourse.ceilingTint,
    fixtures,
    obstacles,
  }
}

export function hallWalkHalf(hall:TicketHall|undefined,s:number):number{
  if(!hall||s<=hall.start||s>=hall.end)return CORRIDOR_WALK_HALF
  const t=Math.min(1,(s-hall.start)/TAPER_SPAN,(hall.end-s)/TAPER_SPAN)
  return CORRIDOR_WALK_HALF+(hall.walkHalf-CORRIDOR_WALK_HALF)*t
}

export function resolveHallCollision(
  hall:TicketHall|undefined,
  s:number,
  offset:number,
  radius=.3,
):{s:number;offset:number}{
  if(!hall||s<hall.start-1||s>hall.end+1)return {s,offset}
  let curS=s,curO=offset
  for(const obs of hall.obstacles){
    const ds=curS-obs.s
    const dO=curO-obs.offset
    const limS=obs.halfS+radius
    const limO=obs.halfOffset+radius
    if(Math.abs(ds)<limS&&Math.abs(dO)<limO){
      const penS=limS-Math.abs(ds)
      const penO=limO-Math.abs(dO)
      if(penO<=penS){
        curO=obs.offset+(dO>=0?limO:-limO)
      }else{
        curS=obs.s+(ds>=0?limS:-limS)
      }
    }
  }
  return {s:curS,offset:curO}
}

export function hallSignageAtlas(hall:TicketHall){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=960
  const c=canvas.getContext('2d')!
  if(isEastHall(hall))paintEastHall(c,hall)
  else paintStandardHall(c,hall)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

function paintStandardHall(c:CanvasRenderingContext2D,hall:TicketHall){
  const exitList=hall.exits.join(' · ')

  // Row 0 (y 0..192): Backlit HSL exit wayfinding lightbox (white/blue/yellow exit letters)
  c.fillStyle='#f4f6f8'
  c.fillRect(0,0,1024,192)
  c.fillStyle='#007ac9'
  c.fillRect(0,0,1024,22)
  c.fillStyle='#ffe256'
  c.fillRect(24,38,240,132)
  c.fillStyle='#192834'
  c.font='bold 64px Arial'
  c.textAlign='center'
  c.fillText(exitList,144,126,220)
  c.fillStyle='#14202b'
  c.textAlign='left'
  c.font='bold 66px Arial'
  c.fillText('Ulos',296,102,560)
  c.font='46px Arial'
  c.fillStyle='#3c4a57'
  c.fillText('Utgång · Exit',296,158,560)
  c.fillStyle='#007ac9'
  c.font='bold 124px Arial'
  c.fillText('↑',900,148)

  // Row 1 (y 192..384): Iconic Helsinki Metro backlit orange-red station banner + blue M strip
  c.fillStyle='#e8441d'
  c.fillRect(0,192,1024,116)
  c.fillStyle='#ffffff'
  c.textAlign='left'
  c.font='bold 68px Arial'
  c.fillText(hall.nameFi+'  '+hall.nameSv,36,274,952)
  c.fillStyle='#007ac9'
  c.fillRect(0,308,1024,76)
  c.fillStyle='#ff6319'
  c.fillRect(24,318,56,56)
  c.fillStyle='#ffffff'
  c.textAlign='center'
  c.font='bold 42px Arial'
  c.fillText('M',52,360)
  c.textAlign='left'
  c.font='bold 38px Arial'
  c.fillText('Laituri · Plattform · Platform   ↓',104,359,880)

  // Row 2 (y 384..576): HSL Ticket Machine & Fare Zone header
  c.fillStyle='#007ac9'
  c.fillRect(0,384,1024,192)
  c.fillStyle='#ffffff'
  c.textAlign='left'
  c.font='bold 60px Arial'
  c.fillText('HSL  Liput · Biljetter',34,474,720)
  c.font='42px Arial'
  c.fillStyle='#d9f0ff'
  c.fillText('Lippuhalli · Biljetthall',36,536,700)
  c.fillStyle='#ff6319'
  c.fillRect(808,408,184,144)
  c.fillStyle='#ffffff'
  c.textAlign='center'
  c.font='bold 88px Arial'
  c.fillText(hall.zone,900,512,164)

  // Row 3 (y 576..768): Lift (Hissi / Hiss) sign
  c.fillStyle='#1f2a33'
  c.fillRect(0,576,1024,192)
  c.fillStyle='#007ac9'
  c.fillRect(24,600,144,144)
  c.fillStyle='#ffffff'
  c.textAlign='center'
  c.font='bold 86px Arial'
  c.fillText('↕',96,704)
  c.textAlign='left'
  c.font='bold 66px Arial'
  c.fillText('Hissi · Laituri',202,664,680)
  c.font='46px Arial'
  c.fillStyle='#d5dfe6'
  c.fillText('Hiss · Lift  (-1 / -2)',204,728,680)

  // Row 4 (y 768..960): Backlit HSL station map + pink/red station info panel (matching real Sörnäinen hall)
  c.fillStyle='#eef2f5'
  c.fillRect(0,768,520,192)
  c.fillStyle='#007ac9'
  c.fillRect(0,768,520,38)
  c.fillStyle='#ffffff'
  c.font='bold 24px Arial'
  c.textAlign='left'
  c.fillText('HSL  '+hall.nameFi+' · Opaskartta',18,795,484)
  // Stylized local street & metro map graphic
  c.fillStyle='#d9e4ec'
  c.fillRect(20,816,480,130)
  c.strokeStyle='#ff6319'
  c.lineWidth=8
  c.beginPath()
  c.moveTo(40,892)
  c.lineTo(480,872)
  c.stroke()
  c.fillStyle='#ffffff'
  c.fillRect(226,866,68,30)
  c.fillStyle='#192834'
  c.font='bold 20px Arial'
  c.textAlign='center'
  c.fillText(hall.zone,260,888)
  // Right half: iconic HSL pink/magenta station notice panel
  c.fillStyle='#e53e6a'
  c.fillRect(520,768,504,192)
  c.fillStyle='#ffffff'
  c.textAlign='left'
  c.font='bold 40px Arial'
  c.fillText('M  '+hall.nameFi+' · '+hall.nameSv,546,826,456)
  c.font='24px Arial'
  c.fillStyle='#ffe4ec'
  c.fillText('Uloskäynnit / Utgångar: '+exitList,546,872,456)
  c.fillText('Vyöhyke / Zon '+hall.zone+'  ·  HSL.fi',546,912,456)
}

export interface HallBatches {
  plain:Batch
  tiles:Batch
  lining:Batch
  studs:Batch
  hallSigns:Batch
}

function cylinder(batch:Batch,s:number,y0:number,y1:number,offset:number,r:number,color:number,sides=10){
  for(let i=0;i<sides;i++){
    const a0=i*2*Math.PI/sides,a1=(i+1)*2*Math.PI/sides
    const c0=Math.cos(a0),s0=Math.sin(a0),c1=Math.cos(a1),s1=Math.sin(a1)
    const shade0=.78+.22*c0,shade1=.78+.22*c1
    batch.quad(
      [s+r*c0,y0,offset+r*s0],
      [s+r*c1,y0,offset+r*s1],
      [s+r*c1,y1,offset+r*s1],
      [s+r*c0,y1,offset+r*s0],
      color,[shade0*.86,shade1*.86,shade1,shade0],
    )
  }
}

function standardRoom(hall:TicketHall,batches:HallBatches,high:boolean,drawSign:(a:Point,b:Point,h:number,row:number)=>void){
  const {plain,tiles}=batches
  const {start,end,halfWidth:W,ceiling:H,style,floorTint,wallTint,ceilingTint}=hall
  const span=end-start,mid=(start+end)/2
  const steel=0x9ba4a8,dark=0x2c3238,guideBand=0x383c42,ledWhite=0xfdfef9
  const sides=[-1,1] as const
  // 1. Cream/off-white large-format stone tile floor with sleek dark charcoal central guide band.
  const floorSteps=Math.max(4,Math.round(span/2.5))
  for(let i=0;i<floorSteps;i++){
    const a=start+span*i/floorSteps,b=start+span*(i+1)/floorSteps
    const la=.93+.05*Math.sin(i*1.3),lb=.93+.05*Math.sin((i+1)*1.3)
    tiles.quad([a,0,-W],[a,0,W],[b,0,W],[b,0,-W],floorTint,[la,la,lb,lb],(2*W)/2.4,(b-a)/2.4,a/2.4)
    // Sleek dark-grey architectural guide stripe (matches real Sörnäinen & Hakaniemi concourses).
    plain.quad([a,.003,-.18],[a,.003,.18],[b,.003,.18],[b,.003,-.18],guideBand)
    for(const side of sides){
      plain.quad([a,.003,side*(W-.24)],[a,.003,side*W],[b,.003,side*W],[b,.003,side*(W-.24)],0x595d62)
    }
  }

  // Rautatientori Kompassitaso inlaid circular compass rose medallion.
  if(hall.hasCompass){
    const r=1.55,segs=16
    for(let i=0;i<segs;i++){
      const a0=i*2*Math.PI/segs,a1=(i+1)*2*Math.PI/segs
      const p0:Point=[mid+r*Math.cos(a0),.005,r*Math.sin(a0)]
      const p1:Point=[mid+r*Math.cos(a1),.005,r*Math.sin(a1)]
      const q0:Point=[mid+r*.78*Math.cos(a0),.005,r*.78*Math.sin(a0)]
      const q1:Point=[mid+r*.78*Math.cos(a1),.005,r*.78*Math.sin(a1)]
      plain.quad(p0,p1,q1,q0,i%2?0x45494f:0xb89650)
    }
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      plain.box(mid+dx*.55,.006,dz*.55,dx?1.0:.14,.004,dz?1.0:.14,0xb89650)
    }
  }

  // 2. Authentic Helsinki concourse ceiling (linear white slats + razor LED strips, or birch wood panels).
  plain.quad([start,H,W],[start,H,-W],[end,H,-W],[end,H,W],ceilingTint,[.92,.92,.96,.96])
  if(style==='slatted-taupe'){
    // Sörnäinen: bright light-grey slatted ceiling with razor-thin continuous flush white LED strips.
    const slatStep=high?.42:.84
    for(let s=start+.2;s<end-.1;s+=slatStep){
      plain.box(s,H-.055,0,.05,.05,W*2-.2,0xbcb9b1)
    }
    for(const z of [-W*.56,0,W*.56]){
      plain.quad([start+.2,H-.062,z-.05],[end-.2,H-.062,z-.05],[end-.2,H-.062,z+.05],[start+.2,H-.062,z+.05],ledWhite,[1.8,1.8,1.8,1.8])
    }
  }else if(style==='birch-retail'){
    // Hakaniemi / Kamppi: warm pale birch ceiling panels with dark linear recessed LED slots.
    const panelStep=2.6
    for(let s=start+panelStep;s<end-.4;s+=panelStep){
      plain.box(s,H-.05,0,.18,.05,W*2-.2,dark)
      plain.quad([s-.04,H-.056,-W+.3],[s+.04,H-.056,-W+.3],[s+.04,H-.056,W-.3],[s-.04,H-.056,W-.3],ledWhite,[1.8,1.8,1.8,1.8])
    }
    for(const z of [-W*.52,W*.52]){
      for(let s=start+1.3;s<end-.8;s+=2.6){
        plain.quad([s-.12,H-.01,z-.12],[s+.12,H-.01,z-.12],[s+.12,H-.01,z+.12],[s-.12,H-.01,z+.12],0xfff3d4,[1.7,1.7,1.7,1.7])
      }
    }
  }else{
    // Modern white/glass or Kompassitaso acoustic ceiling with flush LED strips.
    for(const z of [-W*.55,0,W*.55]){
      plain.box(mid,H-.04,z,span-.4,.04,.16,0xbcc2c7)
      plain.quad([start+.3,H-.045,z-.06],[end-.3,H-.045,z-.06],[end-.3,H-.045,z+.06],[start+.3,H-.045,z+.06],ledWhite,[1.75,1.75,1.75,1.75])
    }
  }

  // 3. Perimeter walls: matte warm taupe slatted panels (Sörnäinen) or clean architectural cladding + service doors.
  for(const side of sides){
    const d=side*W
    plain.quad([start,0,d],[start,.14,d],[end,.14,d],[end,0,d],dark)
    plain.quad([start,.14,d],[start,H,d],[end,H,d],[end,.14,d],wallTint,[.86,.95,.95,.86])
    // Subtle vertical architectural slats / seams (matches real Sörnäinen taupe wall panels).
    const ribStep=style==='slatted-taupe'?(high?.36:.72):2.4
    const ribColor=style==='slatted-taupe'?0x615d57:0x9ea2a6
    for(let s=start+.3;s<end-.2;s+=ribStep){
      plain.box(s,.14,d-side*.012,.025,H-.14,.02,ribColor)
    }
  }

  // 4. Illuminated glazed shopfront / kiosk bay (R-kioski / cafe glazing on retail concourses) & steel service doors.
  if(hall.hasShops&&span>=9){
    const shopStart=start+1.4,shopEnd=Math.min(mid-1.2,start+6.2)
    if(shopEnd-shopStart>=2.6){
      const shopMid=(shopStart+shopEnd)/2,shopW=shopEnd-shopStart
      // Left wall: glazed retail storefront with warm lit interior and dark mullions.
      const d=-W+.04
      plain.box(shopMid,0,d,shopW+.16,2.82,.08,dark)
      plain.quad([shopStart,0.16,d+.045],[shopEnd,0.16,d+.045],[shopEnd,2.74,d+.045],[shopStart,2.74,d+.045],0xe9dec8,[1.1,1.1,1.25,1.25])
      // Glazed glass tint + geometric decals (inspired by Hakaniemi & Sörnäinen kiosks).
      plain.quad([shopStart,0.16,d+.055],[shopEnd,0.16,d+.055],[shopEnd,2.74,d+.055],[shopStart,2.74,d+.055],0x3b637f,[.42,.42,.52,.52])
      for(let s=shopStart;s<=shopEnd+.01;s+=shopW/3){
        plain.box(s,0,d+.06,.055,2.82,.04,dark)
      }
      plain.box(shopMid,2.78,d+.06,shopW+.16,.14,.08,style==='birch-retail'?0xffe14c:0x2b333b)
    }
    // Right wall: flush brushed-steel technical doors (matches right wall of Sörnäinen photo).
    const doorBase=start+2.6
    for(let i=0;i<3;i++){
      const ds=doorBase+i*1.05
      if(ds<mid-1.0){
        plain.box(ds,.14,W-.03,.94,2.24,.04,0x8b9094)
        plain.box(ds,.14,W-.055,.88,2.18,.02,0xa2a7ab)
      }
    }
  }

  // 5. End bulkheads framing the 3.6 m corridor openings cleanly at start and end.
  for(const [edge,normalSign] of [[start,1],[end,-1]] as const){
    for(const side of sides){
      const a=side*CORRIDOR_HALF,b=side*W
      const lo=Math.min(a,b),hi=Math.max(a,b)
      if(normalSign>0){
        plain.quad([edge,0,lo],[edge,0,hi],[edge,H,hi],[edge,H,lo],wallTint,[.84,.84,.94,.94])
      }else{
        plain.quad([edge,0,hi],[edge,0,lo],[edge,H,lo],[edge,H,hi],wallTint,[.84,.84,.94,.94])
      }
    }
    if(H>CORRIDOR_CEILING+.01){
      if(normalSign>0){
        plain.quad([edge,CORRIDOR_CEILING,-CORRIDOR_HALF],[edge,CORRIDOR_CEILING,CORRIDOR_HALF],
          [edge,H,CORRIDOR_HALF],[edge,H,-CORRIDOR_HALF],ceilingTint)
      }else{
        plain.quad([edge,CORRIDOR_CEILING,CORRIDOR_HALF],[edge,CORRIDOR_CEILING,-CORRIDOR_HALF],
          [edge,H,-CORRIDOR_HALF],[edge,H,CORRIDOR_HALF],ceilingTint)
      }
    }
    plain.box(edge,0,-CORRIDOR_HALF,.14,CORRIDOR_CEILING,.14,dark)
    plain.box(edge,0,CORRIDOR_HALF,.14,CORRIDOR_CEILING,.14,dark)
    plain.box(edge,CORRIDOR_CEILING-.08,0,.14,.16,CORRIDOR_HALF*2+.28,dark)
  }

  // 6. Backlit overhead HSL wayfinding banners (iconic orange-red station banner + blue M / exit strip).
  const signS=end-.7
  plain.box(signS,2.52,0,.16,.76,3.5,dark)
  for(const side of sides){
    plain.box(signS,3.28,side*1.22,.045,H-3.28,.045,steel)
  }
  drawSign([signS-.09,2.54,-1.68],[signS-.09,2.54,1.68],.72,1)
  drawSign([signS+.09,2.54,1.68],[signS+.09,2.54,-1.68],.72,0)

  // Flush wall-mounted backlit HSL station map + pink/red info lightbox clear of the ticket machines.
  const mapS=Math.max(start+3.8,mid-3.4)
  plain.box(mapS,1.08,W-.04,2.85,1.38,.06,0xd0d4d8)
  drawSign([mapS+1.36,1.14,W-.08],[mapS-1.36,1.14,W-.08],1.26,4)
}

export function buildTicketHall(hall:TicketHall,batches:HallBatches,high:boolean){
  const {plain,hallSigns}=batches
  const {halfWidth:W,ceiling:H,style}=hall
  const steel=0x9ba4a8,dark=0x2c3238,hslBlue=0x007ac9,hslOrange=0xff6319

  // Helper to place a row from the 5-row hallSignageAtlas (row 0 = top of canvas).
  function drawSign(a:Point,b:Point,h:number,row:number){
    const offset=1-(row+1)/5
    hallSigns.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,1,.196,offset+.002)
  }

  if(isEastHall(hall))eastRoom(hall,batches,high)
  else standardRoom(hall,batches,high,drawSign)

  // 7. Concourse fixtures: slim HSL ticket machines, card reader pillars, round columns, lift doors, exit alcoves.
  let minMachineS=Infinity,maxMachineS=-Infinity
  for(const fx of hall.fixtures){
    if(hall.stationId==='1000106')continue // Kurvi uses slender stainless posts.
    if(fx.kind==='machine'){
      minMachineS=Math.min(minMachineS,fx.s)
      maxMachineS=Math.max(maxMachineS,fx.s)
      plain.box(fx.s,0,fx.offset,.88,.1,.72,steel)
      plain.box(fx.s,.1,fx.offset,.84,1.76,.64,0x1d2b36)
      plain.box(fx.s,1.52,fx.offset+fx.facing*.02,.84,.34,.66,hslBlue)
      const faceZ=fx.offset+fx.facing*.33
      plain.quad(
        [fx.s-.25,.92,faceZ],[fx.s+.25,.92,faceZ],
        [fx.s+.25,1.36,faceZ],[fx.s-.25,1.36,faceZ],
        0x72c8ff,[1.45,1.45,1.65,1.65],
      )
      plain.box(fx.s,.64,faceZ,.42,.08,.04,steel)
    }else if(fx.kind==='reader'){
      // Slim open-plan HSL card reader pillar (lukijapilari).
      plain.box(fx.s,0,fx.offset,.3,.06,.3,dark)
      plain.box(fx.s,.06,fx.offset,.16,1.16,.18,0x1e252c)
      plain.box(fx.s,1.18,fx.offset,.2,.24,.22,hslBlue)
      plain.box(fx.s,.82,fx.offset,.18,.1,.2,hslOrange)
      const faceS=fx.s-.11
      plain.quad(
        [faceS,1.21,fx.offset-.07],[faceS,1.21,fx.offset+.07],
        [faceS,1.35,fx.offset+.07],[faceS,1.35,fx.offset-.07],
        0xb3ecff,[1.6,1.6,1.6,1.6],
      )
    }else if(fx.kind==='pillar'){
      // Cylindrical round column with brushed-steel kickplate (matches Sörnäinen & Hakaniemi photos).
      const colColor=style==='slatted-taupe'?0x7c7872:0xe4e2dc
      cylinder(plain,fx.s,0,.46,fx.offset,.30,steel,high?12:8)
      cylinder(plain,fx.s,.46,H,fx.offset,.28,colColor,high?12:8)
    }else if(fx.kind==='lift'&&hall.stationId!=='1000108'){
      const wallZ=W-.03
      plain.box(fx.s,0,wallZ,2.36,2.52,.1,dark)
      for(const ds of [-.52,.52]){
        plain.box(fx.s+ds,.02,wallZ-.04,.98,2.36,.04,steel)
      }
      plain.box(fx.s,1.18,wallZ-.07,.04,2.34,.02,dark)
      plain.box(fx.s+1.36,1.02,wallZ-.05,.14,.28,.04,steel)
      plain.box(fx.s+1.36,1.16,wallZ-.075,.06,.06,.02,0xffd84d)
      plain.box(fx.s,2.6,wallZ-.06,2.36,.52,.08,dark)
      drawSign([fx.s+1.14,2.64,wallZ-.11],[fx.s-1.14,2.64,wallZ-.11],.44,3)
    }else if(fx.kind==='alcove'&&!isEastHall(hall)){
      const wallSide=fx.offset>0?1:-1
      const wallZ=wallSide*(W-.04)
      plain.box(fx.s,0,wallZ,2.24,2.56,.12,dark)
      plain.box(fx.s,.04,wallZ-wallSide*.04,1.94,2.44,.04,0x343c44)
      plain.box(fx.s,2.62,wallZ-wallSide*.06,2.24,.46,.08,dark)
      const faceZ=wallZ-wallSide*.11
      if(wallSide>0){
        drawSign([fx.s+1.06,2.66,faceZ],[fx.s-1.06,2.66,faceZ],.38,0)
      }else{
        drawSign([fx.s-1.06,2.66,faceZ],[fx.s+1.06,2.66,faceZ],.38,0)
      }
    }
  }

  if(Number.isFinite(minMachineS)){
    const bannerS=(minMachineS+maxMachineS)/2
    const bannerW=Math.max(2.6,maxMachineS-minMachineS+1.1)
    plain.box(bannerS,2.14,-W+.18,bannerW,.52,.1,hslBlue)
    drawSign([bannerS-bannerW/2+.08,2.18,-W+.24],[bannerS+bannerW/2-.08,2.18,-W+.24],.44,2)
  }
}
