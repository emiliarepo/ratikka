import {shopShell} from './retail.js'
import type { Batch, Point } from '../stations/frame.js'
import type { FlightSpan, HallBatches, TicketHall } from '../passage/hall.js'

// The lift and the two escalators are on one short wall; a stripe across
// the floor marks the fare line. No arcade, ticket windows or rank of columns.
export function islandVestibule(h:TicketHall,batches:HallBatches){
  const {plain:b,tiles,hallSigns}=batches
  const {reader,label}=shopShell(h,batches,false)
  for(const f of h.fixtures)if(f.kind==='reader')reader(f.s,f.offset)
  const {start:a,end:e,halfWidth:w,ceiling:y}=h
  const span=e-a,mid=(a+e)/2, box=b.box.bind(b)
  const steel=0x9ca5a6, ink=0x313337
  function floor(x:number,u:number,z:number,d:number,c:number){
    b.quad([x,.005,z],[u,.005,z],[u,.005,d],[x,.005,d],c)
  }
  for (let i=0;i<6;i++) {
    const x=a+span*i/6,u=x+span/6
    tiles.quad([x,0,-w],[x,0,w],[u,0,w],[u,0,-w],0x82766c,[.66,.72,.91,.86],2,(u-x)/4.3,(x-a)/4.3)
  }
  const line=h.fixtures.find(f=>f.kind==='reader')!.s
  floor(line-.048,line+.048,-w+.17,w-.17,0xde8f27)
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const x=line-.54-i*.92
      floor(x,x+.42,.87*s,.95*s,0xf5ebae)
    }
    floor(line-.98,line-.75,2.1*s,2.46*s,0x245478)
    // Two approach guardrails flank the fare line. Their offsets are
    // reserved in eastFixtures; keep the moving-belt approach clear.
    for(const x of [line-1.6,line+.34])box(x,.015,s*1.98,.058,.97,.058,steel)
    box(line-.63,.965,s*1.98,2.01,.058,.052,steel)
    box(line-.63,.476,s*1.98,1.78,.44,.038,s>0?0x677d84:0x446875)
    // The daylight well is represented by a luminous clerestory around
    // the two flights, without enlarging the clearance of the shared shaft.
    const d=s*w,colour=s>0?0xc78c44:0xc2c3bd
    b.quad([a,0,d],[e,0,d],[e,y,d],[a,y,d],colour,[.43,.67,1.41,.84])
    box(mid,0,d-s*.025,span,.092,.046,ink)
    for(let i=0;i<4;i++)box(a+span*i/4,0,d-s*.032,.035,y,.036,steel)
    box(mid,y-.37,d-s*.095,span,.35,.17,0xe5e4d9)
    b.quad([mid-.72,2.38,d-s*.04],[e-.16,2.34,d-s*.04],
      [e-.16,y-.365,d-s*.04],[mid-.72,y-.365,d-s*.04],0xdde8e0,[.44,.68,1.44,.95])
    const z=s*1.8
    for(const [x,dir] of [[a,1],[e,-1]]){
      b.quad([x,0,z],[x,0,d],[x,y,d],[x,y,z],0x9eabae,[.38,.29,1.4,1.81])
      box(x+dir*.035,.015,z,.065,3.54,.085,ink)
    }
  }
  // Dark door recesses and ventilation grilles on the left.
  for(let i=0;i<3;i++){
    const x=a+1.6+i*3
    box(x,.02,-w+.05,2.53,2.35,.052,0x323234)
    box(x,0,-w+.085,.051,2.38,.073,steel)
    box(x,.92,-w+.125,.32,.053,.054,steel)
    for(let j=0;j<7;j++)box(x,2.46+.073*j,-w+.065,2.53,.042,.087,ink)
  }
  b.quad([a,3.54,-1.8],[a,3.54,1.8],[a,y,1.8],[a,y,-1.8],0xd5d4ce)
  for(const side of [-1,1])b.quad([a,2.95,side*1.8],[a,3.54,side*1.21],
    [a,3.54,side*1.8],[a,3.54,side*1.8],0xe8e8da)
  const lift=h.fixtures.find(f=>f.kind==='lift')!.offset
  box(e-.069,0,lift,.135,3.57,2.03,ink)
  for(const s of [-1,1]){
    box(e-.145,.032,lift+s*.427,.027,2.3,.801,0x557483)
    box(e-.15,2.86,lift+s*.427,.027,.71,.801,0xa7babd)
  }
  hallSigns.quad([e-.164,2.38,lift-.956],[e-.164,2.38,lift+.956],
    [e-.164,2.83,lift+.956],[e-.164,2.83,lift-.956],0xffffff,undefined,1,.196,.202)
  box(e-.065,.01,-2.93,.115,2.57,1.94,0x414044)
  box(e-.13,.96,-3.04,.05,.058,.27,steel)
  // The right-hand lift face continues into the tall glazed box beyond.
  // Leave the ceiling opening to islandStairwell, which owns both levels.
  b.quad([a,y,-w],[a,y,w],[mid,y,w],[mid,y,-w],0x989d9a,[.57,.7,1.11,1.21])
  for(const side of [-1,1]){
    const inner=side*1.8, edge=side*w
    b.quad([mid,y,inner],[mid,y,edge],[e,y,edge],[e,y,inner],0xe5e5dc,[.89,.71,.88,1.18])
  }
  // Narrow hanging sign behind the door transom; the paired escalators
  // remain visible below it from the pavement.
  box(a+.39,2.87,0,.11,.455,3.54,ink)
  for(const s of [-1,1]){
    const x=a+.39-.064*s,d=1.74*s
    label([x,2.888,-d],[x,2.888,d],.421,s>0?1:0)
    box(a+.39,3.325,s*1.35,.032,y-3.325,.032,steel)
  }
}

// A true double-height opening gives visible parallax between the ground
// vestibule, the far beam and the glazed lift shaft beside the paired belts.
// Measurements are fitted; no station exterior, steps or street levels move.
export function islandStairwell(h:TicketHall,flight:FlightSpan,
  sample:(s:number,offset?:number)=>{y:number},plain:Batch,tiles:Batch,hallSigns:Batch){
  const {start:a,end:e,ceiling:y}=h
  const lip=flight.s, foot=flight.s+flight.run
  const start=(a+e)/2, roof=flight.rise+3.83
  const level=sample(a).y
  const p=(s:number,height:number,z:number):Point=>[s,height+level-sample(s).y,z]
  const white=0xe6e5db, grey=0x8c9797, dark=0x384146, sky=0xd4e8ec
  function strip(s:number,t:number,z:number,w:number,h:number,k:number,c:number, shades?:number[]){
    plain.quad(p(s,h,z),p(s,k,w),p(t,k,w),p(t,h,z),c,shades)
  }
  function sill(s:number,t:number,z:number,u:number,height:number,colour:number,brightness=1){
    strip(s,t,z,u,height,height,colour,[brightness,brightness,brightness,brightness])
  }
  sill(start,foot,-1.8,1.8,roof,0xe6f4f3,1.52)
  plain.quad(p(start,y,-1.8),p(start,y,1.8),p(start,roof,1.8),p(start,roof,-1.8),white,[.76,.8,1.1,1.02])
  for(const side of [-1,1]){
    const edge=side*1.8, beyond=side*2.15, frame=side*2.137
    strip(start,lip,beyond,beyond,y,roof,side<0?white:sky,[1.02,1.23,1.62,1.22])
    strip(start,foot,edge,beyond,y,y,white)
    strip(start,foot,edge,edge,y,y+.16,0xd7d8d0)
    for(let i=0;i<7;i++){
      const s=start+i*(foot-start)/7
      strip(s,s+.035,frame,frame,y,roof,grey,[.68,.7,.54,.58])
    }
    strip(start,foot,frame-side*.004,frame-side*.004,roof-.67,roof-.59,dark)
    strip(start,foot,frame-side*.004,frame-side*.004,roof-.36,roof-.327,white)
    // On the approach: opening above the viewer, not a closed low tunnel.
    strip(e,lip,edge,edge,0,y,side<0?white:0xb88245)
  }
  tiles.quad([e,0,-1.8],[e,0,1.8],[lip,0,1.8],[lip,0,-1.8],0x8b7e71,[.84,.9,.97,.99],1,.42,e/4.3)
  for(let i=0;i<24;i++){
    const s=lip+(foot-lip)*i/24,t=lip+(foot-lip)*(i+1)/24
    plain.quad([s,-.29,-1.8],[s,-.29,1.8],[t,-.29,1.8],[t,-.29,-1.8],dark)
    for(const side of [-1,1]){
      const z=side*1.8,j=side*2.15
      // The ground-level beam stops above heads on the stairs, and the
      // glazing stays outside the travel envelope all the way up.
      plain.quad([s,-.29,z],[s,.4,z],[t,.4,z],[t,-.29,z],0x969a98,[.41,.7,.74,.46])
      plain.quad([s,.4,z],[s,.41,j],[t,.41,j],[t,.4,z],grey)
      plain.quad([s,.41,j],p(s,roof,j),p(t,roof,j),[t,.41,j],
        side<0?white:sky,[.56,1.34,1.65,.61])
    }
  }
  // White transom high in the well and cold reflections on the glazed lift.
  const cross=lip+3.2
  plain.quad(p(cross,roof-.93,-1.8),p(cross,roof-.93,1.8),p(cross,roof-.53,1.8),
    p(cross,roof-.53,-1.8),white,[.95,1.3,1.5,1.13])
  sill(cross,cross+.29,-1.8,1.8,roof-.93,white)
  for(let i=0;i<3;i++){
    const s=e-.34+i*.29
    strip(s,s+.067,2.15,2.15,y,roof-.13,grey)
    strip(s,s+.055,2.14,2.14,y+.25,roof-.31,white,[.71,.89,1.41,1.01])
  }
  strip(e-.38,e+.56,2.13,2.13,y+1.48,y+1.56,grey)
  // Bilingual platform sign beside the shaft, rather than a false departures countdown.
  plain.box(e-.8,2.69,2.58,.081,.51,1.37,dark)
  hallSigns.quad([e-.847,2.72,1.94],[e-.847,2.72,3.22],
    [e-.847,3.165,3.22],[e-.847,3.165,1.94],0xffffff,[1.08,1.08,1.08,1.08],1,.196,.402)
  plain.quad(p(foot,flight.rise+3.54,-1.8),p(foot,flight.rise+3.54,1.8),
    p(foot,roof,1.8),p(foot,roof,-1.8),white)
}
