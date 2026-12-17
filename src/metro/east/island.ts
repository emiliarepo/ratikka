import {shopShell} from './retail.js'
import type { HallBatches, TicketHall } from '../passage/hall.js'

// The lift and the two escalators are on one short wall; a stripe across
// the floor marks the fare line. No arcade, ticket windows or rank of columns.
export function islandVestibule(h:TicketHall,batches:HallBatches){
  const {plain:b,tiles,hallSigns}=batches
  const {reader,label}=shopShell(h,batches,false)
  for(const f of h.fixtures)if(f.kind==='reader')reader(f.s,f.offset)
  const {start:a,end:e,halfWidth:w,ceiling:y}=h
  const span=e-a,mid=(a+e)/2, box=b.box.bind(b)
  const steel=0x9ca5a6, ink=0x313337, lamp=[1.6,1.6,1.6,1.6]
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
  for(const x of [a,e]){
    b.quad([x,3.54,-1.8],[x,3.54,1.8],[x,y,1.8],[x,y,-1.8],0xd5d4ce)
    for(const side of [-1,1])b.quad([x,2.95,side*1.8],[x,3.54,side*1.21],
      [x,3.54,side*1.8],[x,3.54,side*1.8],0xe8e8da)
  }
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
  b.quad([a,y,-w],[a,y,w],[e,y,w],[e,y,-w],0x989d9a,[.57,.7,1.11,1.21])
  b.quad([mid,y-.02,-2],[mid,y-.02,2],[e,y-.02,2],[e,y-.02,-2],0xe0f3f7,lamp)
  for(let i=0;i<=6;i++)box(mid+i*span/12,y-.086,0,.068,.063,4.16,steel)
  for(const s of [-1,1])box(mid+span/4,y-.135,s*1.97,span/2,.132,.095,0xf6f6f2)
  // Narrow hanging sign behind the door transom; the paired escalators
  // remain visible below it from the pavement.
  box(a+.39,2.87,0,.11,.455,3.54,ink)
  for(const s of [-1,1]){
    const x=a+.39-.064*s,d=1.74*s
    label([x,2.888,-d],[x,2.888,d],.421,s>0?1:0)
    box(a+.39,3.325,s*1.35,.032,y-3.325,.032,steel)
  }
}
