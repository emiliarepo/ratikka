import type { Point } from '../stations/frame.js'

type Anchor=readonly [x:number,z:number]
export type TapiolaLevel='M'|'L'|'west-half'|'U'|'T'|'1'|'2'
export const tapiolaId='2000103'
export const islandLobby={depth:3.72,half:3.13,axis:.34,westFoot:5.09,eastFoot:84.96}
const liftFront=.76
export const islandLift={front:liftFront,inset:liftFront-1.28,west:[-6.22,-3.93],east:[-5.3]}
export const tapiolaScreens=[13.2,45,75.8] as const

// Same projected local metres as the city compiler. Centreline evidence
// from the pinned OSM extract, not HSL's inclined perspective diagram.
// Heights of passages are fitted relative to the candidate platform.
const anchor={
  westFoot:[-7926.802,-576.655],westHead:[-7940.395,-573.052],
  westJoin:[-7948.011,-570.935],westTurn:[-7946.562,-565.249],
  eastTurn:[-7831.975,-595.704],eastHead:[-7834.194,-603.643],
  eastFoot:[-7850.214,-599.357],
  eastPass:[-7823.282,-564.147],
  eastLongFoot:[-7825.409,-563.586],eastLongHead:[-7876.843,-549.722],
  eastLift:[-7845.486,-550.409],
  westLongFoot:[-7966.725,-573.543],westLongHead:[-7932.272,-582.877],
  westMiddle:[-7964.831,-566.362],westLobby:[-7932.848,-587.045],
  busA:[-7944.514,-593.331],sammonB:[-7954.182,-584.29],
  windG:[-7837.517,-546.073],helmaH:[-7841.472,-554.564],
} satisfies Record<string,Anchor>
export const galleryYaw=Math.atan2(anchor.westTurn[1]-anchor.eastTurn[1],anchor.eastTurn[0]-anchor.westTurn[0])
type Key=keyof typeof anchor

export const tapiolaEntrances=[
  {id:'n5002657888',label:'A',level:'T',at:anchor.busA,via:'AINOA · Heikintori',claim:'terminal-track model only'},
  {id:'n4104748835',label:'B',level:'2',at:anchor.sammonB,via:'Sammonsilta',claim:'level 2 footprint only'},
  {id:'n6295234700',label:'G',level:'U',at:anchor.windG,via:'Itätuulenkuja',claim:'street level distinct from bus level; lower threshold unresolved'},
  {id:'n6901808975',label:'H',level:'1',at:anchor.helmaH,via:'Helmakuja',claim:'elevated entrance; public deck datum only'},
] as const

/** Passenger evidence only; not a runtime route or an availability claim. */
export const helmakujaLiftEvidence={
  mappedService:['1','T','L'],
  panelOnly:['U'],
  approaches:['1↔T','1↔L'],
  photoGuide:'2026-10-06',
  surveyedGeometry:false,
  enabled:false,
} as const

export interface TapiolaProfile {
  platform:number
  hall:number
  westHalf:number
  terminal:number
  helmakuja?:number
  sammonsilta?:number
}
export interface Gallery {
  id:string
  kind:'west'|'east'|'overlook'|'terminal'|'vestibule'|'landing'
  // Throat centres, not the shape of the room itself.
  waypoints:Point[]
  half:number
  source:number[]
}
export function bankWidth(lanes:2|3){return lanes===3?5.25:3.4}
export interface Bank {
  id:string
  source:number
  low:Point
  high:Point
  kind:'platform'|'upper'
  lanes:2|3
}

// Proof-only vertical model. B/H heights are intentionally not invented.
// The western upper switchback and both island banks are physically
// separate. L is the floor name; it is not shorthand for a guessed shape.
export function tapiolaPlan(profile:TapiolaProfile){
  const {platform:m,hall:l,westHalf:w,terminal:t,helmakuja:h,sammonsilta:b}=profile
  if(![m,l,w,t].every(Number.isFinite)||!(m<l&&l<w&&w<t)||
    (h!==undefined&&!(h>t))||(b!==undefined&&!(b>(h??t))))throw Error('Invalid Tapiola level sequence')
  const pos=(key:Key,height:number):Point=>[anchor[key][0],height,anchor[key][1]]
  const poly=(keys:Key[],height:number)=>keys.map(k=>pos(k,height))
  const eastHead=pos('eastHead',l),eastFoot=pos('eastFoot',l)
  const eastRun=Math.hypot(eastHead[0]-eastFoot[0],eastHead[2]-eastFoot[2])
  // A local apron connects the useful escalator width to the traced L
  // corridor. The diagram establishes continuity, not an as-built width.
  const eastLanding:Point=[eastHead[0]+1.65*(eastHead[0]-eastFoot[0])/eastRun,l,
    eastHead[2]+1.65*(eastHead[2]-eastFoot[2])/eastRun]
  const rooms:Gallery[]=[
    {id:'westHall',kind:'west',waypoints:poly(['westTurn','westJoin','westHead'],l),half:4.05,source:[474426745]},
    {id:'overlook',kind:'overlook',waypoints:poly(['westTurn','eastTurn'],l),half:2.26,source:[474426741]},
    {id:'eastHall',kind:'east',waypoints:[[-7834.64,l,-603.523],pos('eastTurn',l),pos('eastPass',l),pos('eastLongFoot',l)],half:3.37,source:[474426741,672828082]},
    {id:'eastLowerApron',kind:'landing',waypoints:[eastHead,eastLanding],half:2.7,source:[474426732]},
    {id:'westSwitch',kind:'vestibule',waypoints:poly(['westLongFoot','westMiddle'],w),half:1.88,source:[474426746]},
    {id:'terminalWest',kind:'terminal',waypoints:[pos('busA',t),[-7943.389,t,-589.016],pos('westLobby',t),pos('westLongHead',t)],half:2.34,
      source:[1374438616,474426754,474426757]},
    // The bus-level gallery is not the lower street-floor G doorway.
    // Stop this fixture short of the lift lobby until its vertical routes
    // are supported: no one can accidentally connect G on the bus slab.
    {id:'terminalEast',kind:'terminal',waypoints:[pos('eastLongHead',t),[-7880.498,t,-548.808],[-7881.954,t,-548.333],
      [-7844.91,t,-548.234],[-7843.604,t,-548.609]],half:1.76,source:[669641879,671511156]},
  ]
  const banks:Bank[]=[
    {id:'westLower',kind:'platform',low:pos('westFoot',m),high:pos('westHead',l),lanes:3,source:474426740},
    {id:'eastLower',kind:'platform',low:pos('eastFoot',m),high:pos('eastHead',l),lanes:3,source:474426732},
    {id:'westUpper2',kind:'upper',low:pos('westJoin',l),high:pos('westMiddle',w),lanes:2,source:474426747},
    {id:'eastUpper',kind:'upper',low:pos('eastLongFoot',l),high:pos('eastLongHead',t),lanes:2,source:669641881},
    {id:'westUpper',kind:'upper',low:pos('westLongFoot',w),high:pos('westLongHead',t),lanes:2,source:474426748},
  ]
  // No access edges for B or H are opened by the mere existence of a
  // geometric model. HSL labels these named levels above the terminal.
  const ledges=[
    ...(b===undefined?[]:[{label:'B',level:'2',path:[[-7956.243,b,-583.706],pos('sammonB',b),
      [-7952.121,b,-584.875],[-7948.629,b,-583.148],[-7942.669,b,-584.646]] as Point[],source:629358010}]),
    ...(h===undefined?[]:[{label:'H',level:'1',path:[pos('helmaH',h),[-7873.103,h,-545.666],
      [-7876.675,h,-544.663],[-7881.447,h,-543.318]] as Point[],source:737205992}]),
  ]
  for(const f of banks){
    const run=Math.hypot(f.high[0]-f.low[0],f.high[2]-f.low[2])
    if((f.high[1]-f.low[1])/(run-2.15)>.585)throw Error('Tapiola flight exceeds fitted envelope: '+f.id)
  }
  return {rooms,banks,ledges}
}
export type TapiolaPlan=ReturnType<typeof tapiolaPlan>

// OSM centreline fixtures produce one continuous matching floor and
// collision strip, even around the 90° turn from the public gallery.
export function mitredSections(points:readonly Point[],half:number):[Point,Point][]{
  function norm(i:number){
    const a=points[i],b=points[i+1],length=Math.hypot(b[0]-a[0],b[2]-a[2])
    if(length<.1)throw Error('Short Tapiola walkway segment')
    return [(b[2]-a[2])/length,(a[0]-b[0])/length] as const
  }
  return points.map(([x,y,z],i)=>{
    const a=norm(Math.max(0,i-1)),b=norm(Math.min(i,points.length-2))
    const dx=a[0]+b[0], dz=a[1]+b[1]
    const d=Math.min(1.8,2/Math.hypot(dx,dz)**2)*half
    // Slider clipping checks use both sides from the same analytic join.
    return [[x-dx*d,y,z-dz*d],[x+dx*d,y,z+dz*d]]
  })
}
