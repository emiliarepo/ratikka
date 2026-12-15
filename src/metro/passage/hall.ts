import {CanvasTexture,SRGBColorSpace} from 'three'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {concourseFor,type FareZone} from '../stations/profiles.js'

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
  start:number
  end:number
  halfWidth:number
  walkHalf:number
  ceiling:number
  exits:readonly string[]
  activeExit:string
  hasLift:boolean
  exitAlcoves:boolean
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
):TicketHall|undefined{
  if(breaks.length<6)return undefined
  const length=breaks[breaks.length-1]
  // Straight segments in passage(): [0, a], [u, v], [w, length].
  let candidates:[number,number][]=[
    [breaks[0],breaks[1]],
    [breaks[2],breaks[3]],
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
  const mid=(start+end)/2

  const {accent,concourse}=concourseFor(station.id)
  const halfWidth=concourse.halfWidth
  const walkHalf=halfWidth-WALL_WALK_INSET
  const exits=[...new Set(station.entrances.map(e=>e.label))]

  const fixtures:TicketHallFixture[]=[]
  const obstacles:TicketHallObstacle[]=[]

  // Open-plan HSL card reader pillars (lukijapilarit) across the concourse flanks near the escalator throat.
  // Central lane |offset| <= 1.65 stays clear for unobstructed straight-through walking and QA raycasts.
  const readerS=end-Math.min(2.1,hallLength*.24)
  const readerOffsets=halfWidth>=4.9?[-3.55,-2.18,2.18,3.55]:[-2.18,2.18]
  for(const offset of readerOffsets){
    fixtures.push({kind:'reader',s:readerS,offset,facing:offset<0?1:-1})
    obstacles.push({s:readerS,offset,halfS:.24,halfOffset:.24})
  }

  // HSL ticket machines (lippuautomaatit) lined along the left concourse wall.
  const machineOffset=-(halfWidth-.46)
  const machineCount=hallLength>=11?3:2
  for(let i=0;i<machineCount;i++){
    const ms=mid+(i-(machineCount-1)/2)*1.55
    fixtures.push({kind:'machine',s:ms,offset:machineOffset,facing:1})
    obstacles.push({s:ms,offset:machineOffset,halfS:.52,halfOffset:.42})
  }

  // Structural concourse pillars framing the central walkway on wide halls.
  if(halfWidth>=4.4){
    const pillarOffset=halfWidth-1.65
    const pillarRows=hallLength>=11.5?[start+3.1,end-3.4]:[mid]
    for(const ps of pillarRows){
      for(const side of [-1,1] as const){
        const offset=side*pillarOffset
        fixtures.push({kind:'pillar',s:ps,offset,facing:side===1?-1:1})
        obstacles.push({s:ps,offset,halfS:.34,halfOffset:.34})
      }
    }
  }

  // Lift lobby (Hissi / Hiss) recessed into the right concourse wall.
  if(concourse.hasLift){
    fixtures.push({kind:'lift',s:mid,offset:halfWidth-.06,facing:-1})
  }

  // Shared-hub exit alcoves (e.g. Sörnäinen A–E) on the streetward flanks.
  if(concourse.exitAlcoves&&exits.length>1){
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
    start,
    end,
    halfWidth,
    walkHalf,
    ceiling:concourse.ceiling,
    exits,
    activeExit,
    hasLift:concourse.hasLift,
    exitAlcoves:concourse.exitAlcoves,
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
  const exitList=hall.exits.join(' · ')

  // Row 0 (y 0..192): Exit header (Ulos / Utgång + A · B · C · D · E)
  c.fillStyle='#ffe256'
  c.fillRect(0,0,1024,192)
  c.fillStyle='#192834'
  c.fillRect(20,18,220,156)
  c.fillStyle='#ffe256'
  c.font='bold 74px Arial'
  c.textAlign='center'
  c.fillText(exitList,130,122,200)
  c.fillStyle='#192834'
  c.textAlign='left'
  c.font='bold 70px Arial'
  c.fillText('Ulos',272,88,600)
  c.font='50px Arial'
  c.fillText('Utgång',272,152,600)
  c.font='bold 132px Arial'
  c.fillText('↑',900,138)

  // Row 1 (y 192..384): Platform & Metro header
  c.fillStyle='#192834'
  c.fillRect(0,192,1024,192)
  c.fillStyle='#ed431b'
  c.fillRect(20,210,156,156)
  c.fillStyle='#ffffff'
  c.textAlign='center'
  c.font='bold 128px Arial'
  c.fillText('M',98,334,140)
  c.textAlign='left'
  c.font='bold 64px Arial'
  c.fillText(hall.nameFi+' · Laituri',206,278,660)
  c.font='46px Arial'
  c.fillStyle='#d8e2e8'
  c.fillText(hall.nameSv+' · Plattform',208,342,660)
  c.fillStyle='#ffffff'
  c.font='bold 132px Arial'
  c.fillText('↓',900,330)

  // Row 2 (y 384..576): HSL Ticket Machine & Fare Zone banner
  c.fillStyle='#007ac9'
  c.fillRect(0,384,1024,192)
  c.fillStyle='#ffffff'
  c.textAlign='left'
  c.font='bold 64px Arial'
  c.fillText('HSL  Liput · Biljetter',34,474,720)
  c.font='44px Arial'
  c.fillStyle='#d9f0ff'
  c.fillText('Lippuhalli · Biljetthall',36,538,700)
  c.fillStyle='#ff6319'
  c.fillRect(808,408,184,144)
  c.fillStyle='#ffffff'
  c.textAlign='center'
  c.font='bold 88px Arial'
  c.fillText(hall.zone,900,512,164)

  // Row 3 (y 576..768): Lift (Hissi / Hiss) sign
  c.fillStyle='#1f2a33'
  c.fillRect(0,576,1024,192)
  c.fillStyle='#ffe256'
  c.fillRect(24,600,144,144)
  c.fillStyle='#1f2a33'
  c.textAlign='center'
  c.font='bold 86px Arial'
  c.fillText('↕',96,704)
  c.fillStyle='#ffffff'
  c.textAlign='left'
  c.font='bold 68px Arial'
  c.fillText('Hissi · Laituri',202,664,680)
  c.font='48px Arial'
  c.fillStyle='#d5dfe6'
  c.fillText('Hiss · Plattform  (-1 / -2)',204,728,680)

  // Row 4 (y 768..960): Concourse station map (Opaskartta)
  c.fillStyle='#f2efe7'
  c.fillRect(0,768,1024,192)
  c.fillStyle='#007ac9'
  c.fillRect(0,768,1024,42)
  c.fillStyle='#ffffff'
  c.font='bold 26px Arial'
  c.textAlign='left'
  c.fillText(hall.nameFi+' · Opaskartta / Stationskarta · Vyöhyke '+hall.zone,24,798,976)
  c.fillStyle='#d5d9dc'
  c.fillRect(48,828,928,108)
  c.fillStyle='#ed431b'
  c.fillRect(410,852,204,60)
  c.fillStyle='#ffffff'
  c.textAlign='center'
  c.font='bold 30px Arial'
  c.fillText('M  '+hall.nameFi,512,892,190)
  c.fillStyle='#192834'
  c.font='bold 30px Arial'
  hall.exits.forEach((letter,i)=>{
    const x=110+i*145
    if(x>360&&x<660)return
    c.fillStyle='#ffe256'
    c.fillRect(x-24,856,48,48)
    c.fillStyle='#192834'
    c.fillText(letter,x,891)
  })

  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

export interface HallBatches {
  plain:Batch
  tiles:Batch
  lining:Batch
  studs:Batch
  hallSigns:Batch
}

export function buildTicketHall(hall:TicketHall,batches:HallBatches,high:boolean){
  const {plain,tiles,lining,studs,hallSigns}=batches
  const {start,end,halfWidth:W,ceiling:H,accent,floorTint,wallTint,ceilingTint}=hall
  const span=end-start
  const mid=(start+end)/2
  const steel=0x8b979b,dark=0x252d34,hslBlue=0x007ac9,hslOrange=0xff6319,warmLight=0xfff6e0
  const sides=[-1,1] as const

  // Helper to place a row from the 5-row hallSignageAtlas (row 0 = top of canvas).
  function drawSign(a:Point,b:Point,h:number,row:number){
    const offset=1-(row+1)/5
    hallSigns.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,1,.196,offset+.002)
  }

  // 1. Concourse floor with dark granite border strips & central tactile path.
  const floorSteps=Math.max(4,Math.round(span/2.5))
  for(let i=0;i<floorSteps;i++){
    const a=start+span*i/floorSteps,b=start+span*(i+1)/floorSteps
    tiles.quad([a,0,-W],[a,0,W],[b,0,W],[b,0,-W],floorTint,[.95,.95,.95,.95],W/1.8,(b-a)/3.2,a/3.2)
  }
  for(const side of sides){
    plain.quad([start,.003,side*(W-.45)],[start,.003,side*W],[end,.003,side*W],[end,.003,side*(W-.45)],dark)
    plain.quad([start,.003,side*1.58],[start,.003,side*1.74],[end,.003,side*1.74],[end,.003,side*1.58],0x5c646a)
  }
  studs.quad([start,.006,-.16],[start,.006,.16],[end,.006,.16],[end,.006,-.16],0xffffff,undefined,.6,span/.62)

  // 2. Coffered concourse ceiling with recessed LED lighting strips.
  plain.quad([start,H,-W],[start,H,W],[end,H,W],[end,H,-W],ceilingTint,[.82,.82,.82,.82])
  const beamCount=Math.max(3,Math.round(span/3))
  for(let i=0;i<=beamCount;i++){
    const s=start+span*i/beamCount
    plain.box(s,H-.16,0,.18,.16,W*2,dark)
  }
  const lightRows=W>=4.9?[-3.2,0,3.2]:[-2.3,0,2.3]
  for(const z of lightRows){
    plain.box(mid,H-.14,z,span-.3,.12,.42,dark)
    plain.quad([start+.2,H-.142,z-.16],[end-.2,H-.142,z-.16],[end-.2,H-.142,z+.16],[start+.2,H-.142,z+.16],
      warmLight,[1.6,1.6,1.6,1.6])
  }

  // 3. Longitudinal side walls with kickplate, stone panels, station accent frieze & cove glow.
  for(const side of sides){
    const d=side*W
    plain.quad([start,0,d],[end,0,d],[end,.26,d],[start,.26,d],steel,[.55,.55,.85,.85])
    lining.quad([start,.26,d],[end,.26,d],[end,2.38,d],[start,2.38,d],wallTint,[.86,.86,1.08,1.08],span/3.6,2.12/3.6)
    plain.quad([start,2.38,d],[end,2.38,d],[end,2.84,d],[start,2.84,d],accent,[.9,.9,1.15,1.15])
    lining.quad([start,2.84,d],[end,2.84,d],[end,H,d],[start,H,d],0xf8f5ec,[1.02,1.02,.76,.76],span/3.6,(H-2.84)/3.6)
    plain.box(mid,H-.22,d-side*.08,span,.08,.12,dark)
    plain.quad([start,H-.23,d-side*.14],[end,H-.23,d-side*.14],[end,H-.23,d-side*.03],[start,H-.23,d-side*.03],
      0xffefcc,[1.5,1.5,1.5,1.5])
    if(high){
      for(let s=start+1.8;s<end-1;s+=2.4){
        plain.box(s,.26,d-side*.01,.035,2.12,.025,steel)
      }
    }
  }

  // 4. Bulkhead walls at start (street side) and end (escalator side) framing the 3.6m x 3.54m openings.
  for(const [edge,facing] of [[start,1],[end,-1]] as const){
    for(const side of sides){
      const inner=side*CORRIDOR_HALF,outer=side*W
      const lo=Math.min(inner,outer),hi=Math.max(inner,outer)
      plain.quad([edge,0,lo],[edge,0,hi],[edge,.26,hi],[edge,.26,lo],steel,[.55,.55,.85,.85])
      lining.quad([edge,.26,lo],[edge,.26,hi],[edge,2.38,hi],[edge,2.38,lo],wallTint,[.88,.88,1.05,1.05],(hi-lo)/3.6,2.12/3.6)
      plain.quad([edge,2.38,lo],[edge,2.38,hi],[edge,2.84,hi],[edge,2.84,lo],accent,[.9,.9,1.1,1.1])
      lining.quad([edge,2.84,lo],[edge,2.84,hi],[edge,H,hi],[edge,H,lo],0xf8f5ec,[1,1,.8,.8],(hi-lo)/3.6,(H-2.84)/3.6)
      // Stainless steel corner jamb around the corridor portal.
      plain.box(edge,0,inner+side*.04,.12,CORRIDOR_CEILING,.08,steel)
    }
    // Transom bulkhead above the corridor opening (3.54 -> H).
    plain.quad([edge,CORRIDOR_CEILING,-CORRIDOR_HALF],[edge,CORRIDOR_CEILING,CORRIDOR_HALF],
      [edge,H,CORRIDOR_HALF],[edge,H,-CORRIDOR_HALF],dark)
    // Overhead bilingual portal sign facing into the hall.
    const signS=edge+facing*.18
    plain.box(signS,2.84,0,.14,.58,3.42,dark)
    const row=edge===start?0:1
    if(facing>0){
      drawSign([signS+.08,2.88,-1.64],[signS+.08,2.88,1.64],.5,row)
    }else{
      drawSign([signS-.08,2.88,1.64],[signS-.08,2.88,-1.64],.5,row)
    }
  }

  // 5. Station map (Opaskartta) board mounted on the right wall near the streetward side.
  const mapS=Math.min(mid-2.2,start+2.6)
  if(end-start>=7){
    const mapZ=W-.06
    plain.box(mapS,1.05,mapZ,1.95,1.34,.08,dark)
    drawSign([mapS+0.92,1.11,mapZ-.05],[mapS-0.92,1.11,mapZ-.05],1.2,4)
  }

  // 6. Fixtures: HSL ticket machines, fare-zone card reader pillars, columns, lift doors, exit alcoves.
  for(const f of hall.fixtures){
    if(f.kind==='machine'){
      const z=f.offset,face=z+f.facing*.34
      // Main HSL ticket machine cabinet
      plain.box(f.s,0,z,.92,1.92,.64,0x333c44)
      plain.box(f.s,0,z,.96,.18,.68,steel)
      // HSL blue header fascia
      plain.box(f.s,1.56,face,.88,.34,.04,hslBlue)
      // Touch display & card reader bezel
      plain.box(f.s,.98,face,.66,.46,.035,0x101820)
      plain.box(f.s,1.02,face+f.facing*.02,.56,.36,.01,0x64c2ff)
      // Ticket dispenser & contactless pad
      plain.box(f.s,.68,face,.58,.14,.04,steel)
      plain.box(f.s,.42,face,.36,.16,.04,dark)
      // Overhead HSL ticket canopy sign on first/centre machine
      if(Math.abs(f.s-mid)<.9){
        plain.box(f.s,2.14,z,2.6,.5,.16,hslBlue)
        const sx=z+f.facing*.1
        drawSign([f.s-1.22,2.18,sx],[f.s+1.22,2.18,sx],.42,2)
      }
    }else if(f.kind==='reader'){
      // Standalone HSL fare-zone card reader pillar (lukijapilari) — no turnstile gate!
      plain.box(f.s,0,f.offset,.36,.1,.36,dark)
      plain.box(f.s,.1,f.offset,.24,1.12,.24,0x2f3840)
      // Orange fare-zone band + HSL blue cap + glowing cyan contactless tap face
      plain.box(f.s,.92,f.offset,.255,.12,.255,hslOrange)
      plain.box(f.s,1.22,f.offset,.27,.18,.27,hslBlue)
      for(const dir of [-1,1] as const){
        plain.quad(
          [f.s+dir*.138,1.24,f.offset-.09],[f.s+dir*.138,1.24,f.offset+.09],
          [f.s+dir*.138,1.38,f.offset+.09],[f.s+dir*.138,1.38,f.offset-.09],
          0x8ce8ff,[1.5,1.5,1.5,1.5],
        )
      }
    }else if(f.kind==='pillar'){
      // Structural concourse column with steel kickplate and accent collar
      plain.box(f.s,0,f.offset,.56,H,.56,0xcbc7be)
      plain.box(f.s,0,f.offset,.62,.28,.62,steel)
      plain.box(f.s,2.38,f.offset,.61,.46,.61,accent)
      plain.box(f.s,H-.2,f.offset,.62,.2,.62,dark)
    }else if(f.kind==='lift'){
      // Brushed-steel metro lift doors (Hissi / Hiss)
      const z=f.offset,inward=z+f.facing*.06
      plain.box(f.s,0,z,2.34,2.42,.12,dark)
      plain.box(f.s-.52,.04,inward,1.0,2.24,.06,steel)
      plain.box(f.s+.52,.04,inward,1.0,2.24,.06,steel)
      plain.box(f.s,.04,inward+f.facing*.035,.04,2.24,.02,dark)
      // Call panel & illuminated floor indicator
      plain.box(f.s-1.36,.96,inward,.18,.34,.05,steel)
      plain.box(f.s-1.36,1.08,inward+f.facing*.03,.06,.06,.02,0xffe47a)
      plain.box(f.s,2.52,inward,2.34,.48,.12,dark)
      drawSign([f.s+1.1,2.56,inward+f.facing*.07],[f.s-1.1,2.56,inward+f.facing*.07],.4,3)
    }else if(f.kind==='alcove'){
      // Framed secondary exit passage alcove for multi-exit hubs (e.g. Sörnäinen A–E)
      const z=f.offset,inward=z+f.facing*.08
      plain.box(f.s,0,z,2.48,2.92,.14,dark)
      plain.box(f.s,.02,inward,2.14,2.56,.06,0x171e24)
      plain.box(f.s,2.58,inward,2.36,.38,.12,0xffe256)
      if(f.facing<0){
        drawSign([f.s+1.06,2.6,inward-.07],[f.s-1.06,2.6,inward-.07],.32,0)
      }else{
        drawSign([f.s-1.06,2.6,inward+.07],[f.s+1.06,2.6,inward+.07],.32,0)
      }
    }
  }
}
