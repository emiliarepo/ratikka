import {finite,list} from '../../../core/rc.js'

export type DistrictId=
  |'central'
  |'kallio'
  |'vallila'
  |'pasila'
  |'harbour'
  |'otaniemi'
  |'laajasalo'

export type WindowStyle=
  |'arched-paired'
  |'perimeter-grid'
  |'courtyard-timber'
  |'ribbon-slab'
  |'balcony-grid'
  |'campus-brick'
  |'suburban-low'

export interface DistrictBounds {
  readonly minX:number
  readonly maxX:number
  readonly minZ:number
  readonly maxZ:number
}

export interface DistrictProfile {
  readonly id:DistrictId
  readonly label:string
  readonly bounds:readonly DistrictBounds[]
  readonly bayWidth:number
  readonly windowStyle:WindowStyle
  readonly palette:{
    readonly wall:readonly number[]
    readonly trim:readonly number[]
    readonly rail:readonly number[]
    readonly slab:readonly number[]
    readonly roof:readonly number[]
    readonly plinth:number
  }
  readonly balcony:{
    readonly enabled:boolean
    readonly stride:number
    readonly depth:number
    readonly solidRail:boolean
    readonly minFloors:number
    readonly minYear:number
  }
  readonly roof:{
    readonly copingHeight:number
    readonly copingDepth:number
    readonly corniceHeight:number
    readonly lanternChance:number
  }
  readonly plinth:{
    readonly enabled:boolean
    readonly height:number
    readonly depth:number
    readonly beltCourse:boolean
  }
}

export interface DistrictInput {
  readonly x:number
  readonly z:number
  readonly kind?:string
  readonly facade?:string|null
  readonly year?:number|null
  readonly floors?:number|null
  readonly height?:number
  readonly sompa?:unknown
}

export interface FacadeSpec {
  readonly district:DistrictId
  readonly profile:DistrictProfile
  readonly wallColor:number
  readonly trimColor:number
  readonly railColor:number
  readonly slabColor:number
  readonly roofColor:number
  readonly plinthColor:number
  readonly windowStyle:WindowStyle
  readonly ribbonBands:boolean
  readonly stringCourse:boolean
  readonly cornerPilasters:boolean
}

// Local coordinates are metres from ORIGIN (E=25497000, N=6673000 in EPSG:3879):
// +x east, +z south. Bounds are ordered from specific waterfront/campus zones
// to broader historic and suburban districts.
export const DISTRICT_PROFILES:Readonly<Record<DistrictId,DistrictProfile>>={
  harbour:{
    id:'harbour',
    label:'Kalasatama / Jätkäsaari / Kruunuvuorenranta',
    bounds:[
      {minX:1350,maxX:2450,minZ:-2350,maxZ:-600},   // Kalasatama, Sompasaari, Nihti, Verkkosaari
      {minX:-2650,maxX:-1050,minZ:350,maxZ:2300},   // Jätkäsaari, Ruoholahti harbour
      {minX:3400,maxX:4800,minZ:-450,maxZ:1100},    // Kruunuvuorenranta
    ],
    bayWidth:3.25,
    windowStyle:'balcony-grid',
    palette:{
      wall:[0xe5e2d9,0xc2bdb2,0xc78558,0xdfdfdf,0x965840],
      trim:[0x393e42,0x505c60,0x454d52],
      rail:[0x393e42,0x9ca5a6,0x4a5759],
      slab:[0xab9782,0xd5c8b7,0xdedbd0],
      roof:[0x455258,0x505c60,0x595b5e],
      plinth:0x585c5e,
    },
    balcony:{enabled:true,stride:3,depth:1.35,solidRail:false,minFloors:4,minYear:2005},
    roof:{copingHeight:.26,copingDepth:.24,corniceHeight:.18,lanternChance:.66},
    plinth:{enabled:true,height:.62,depth:.06,beltCourse:false},
  },
  otaniemi:{
    id:'otaniemi',
    label:'Otaniemi / Keilaniemi',
    bounds:[
      {minX:-8400,maxX:-5000,minZ:-1900,maxZ:1700},
    ],
    bayWidth:3.55,
    windowStyle:'campus-brick',
    palette:{
      wall:[0xa25239,0xb36a4c,0x854633,0x737f86],
      trim:[0x3d4449,0x5c6368,0x2f3538],
      rail:[0x4b5358,0x727a80],
      slab:[0xbdb8ae,0xcac6bc],
      roof:[0x484f54,0x5a5e60],
      plinth:0x66625c,
    },
    balcony:{enabled:false,stride:4,depth:1.1,solidRail:true,minFloors:5,minYear:1995},
    roof:{copingHeight:.30,copingDepth:.26,corniceHeight:.22,lanternChance:.35},
    plinth:{enabled:true,height:.55,depth:.055,beltCourse:true},
  },
  pasila:{
    id:'pasila',
    label:'Pasila / Ilmala',
    bounds:[
      {minX:-1850,maxX:250,minZ:-4250,maxZ:-2050},
    ],
    bayWidth:3.45,
    windowStyle:'ribbon-slab',
    palette:{
      wall:[0x9a9287,0x737f86,0xc7b99b,0xaaa79c,0xddd4c3],
      trim:[0x4c5458,0x676d70,0x3a4044],
      rail:[0x6e767a,0x8c9396],
      slab:[0xb8b5ac,0xcac7be],
      roof:[0x525b60,0x636a6e],
      plinth:0x686a6c,
    },
    balcony:{enabled:false,stride:4,depth:1.15,solidRail:true,minFloors:5,minYear:1970},
    roof:{copingHeight:.34,copingDepth:.28,corniceHeight:.24,lanternChance:.5},
    plinth:{enabled:true,height:.72,depth:.065,beltCourse:true},
  },
  vallila:{
    id:'vallila',
    label:'Vallila / Käpylä / Hermanni',
    bounds:[
      {minX:-250,maxX:2250,minZ:-4900,maxZ:-1850},
    ],
    bayWidth:2.95,
    windowStyle:'courtyard-timber',
    palette:{
      wall:[0x985139,0xd3c08e,0x7d978f,0xebe4ce,0xc3ac6f,0xb29980],
      trim:[0xebe4ce,0x6b4f3d,0x555e5a],
      rail:[0x5a4c42,0x7d857e],
      slab:[0xc9bfa9,0xd9d0be],
      roof:[0x815b4b,0x535e5c,0x595b5e],
      plinth:0x73695d,
    },
    balcony:{enabled:false,stride:3,depth:1.05,solidRail:true,minFloors:4,minYear:1950},
    roof:{copingHeight:.22,copingDepth:.20,corniceHeight:.16,lanternChance:.2},
    plinth:{enabled:true,height:.58,depth:.055,beltCourse:true},
  },
  kallio:{
    id:'kallio',
    label:'Kallio / Sörnäinen / Hakaniemi',
    bounds:[
      {minX:-450,maxX:1350,minZ:-2050,maxZ:-350},
    ],
    bayWidth:2.9,
    windowStyle:'perimeter-grid',
    palette:{
      wall:[0xe0ab70,0xd6956e,0xd5d0ba,0xb29980,0xdad7c8,0xcaae89],
      trim:[0x5a564f,0x6e6559,0x505c60],
      rail:[0x484f52,0x7a7368],
      slab:[0xc5beb0,0xd4cdc0],
      roof:[0x595b5e,0x697373,0x815b4b],
      plinth:0x6d655b,
    },
    balcony:{enabled:false,stride:3,depth:1.1,solidRail:true,minFloors:5,minYear:1955},
    roof:{copingHeight:.28,copingDepth:.24,corniceHeight:.22,lanternChance:.3},
    plinth:{enabled:true,height:.78,depth:.065,beltCourse:true},
  },
  laajasalo:{
    id:'laajasalo',
    label:'Laajasalo / Suburban East',
    bounds:[
      {minX:3400,maxX:7200,minZ:-2200,maxZ:2800},
    ],
    bayWidth:3.3,
    windowStyle:'suburban-low',
    palette:{
      wall:[0xd8d6cb,0xe6ded4,0xc8bcac,0xe1e0d5,0xc5c7bf],
      trim:[0x5e6466,0x756c62,0x4e585a],
      rail:[0x8c9496,0x667073],
      slab:[0xd6d2c8,0xc7c2b6],
      roof:[0x525b60,0x697373,0x595b5e],
      plinth:0x78746c,
    },
    balcony:{enabled:true,stride:3,depth:1.2,solidRail:true,minFloors:3,minYear:1965},
    roof:{copingHeight:.22,copingDepth:.20,corniceHeight:.15,lanternChance:.25},
    plinth:{enabled:true,height:.48,depth:.05,beltCourse:false},
  },
  central:{
    id:'central',
    label:'Central / Kruununhaka / Punavuori',
    bounds:[
      {minX:-1550,maxX:1350,minZ:-350,maxZ:2100},
    ],
    bayWidth:2.85,
    windowStyle:'arched-paired',
    palette:{
      wall:[0xeac690,0xf1dfbd,0xd8b098,0xebe5ce,0xe0ab70,0xd6956e],
      trim:[0x507d70,0x6b6257,0x585c5e],
      rail:[0x3f474a,0x5e574c],
      slab:[0xd6ccb8,0xc9bea9],
      roof:[0x507d70,0x595b5e,0x535e5c],
      plinth:0x73695d,
    },
    balcony:{enabled:false,stride:4,depth:.95,solidRail:true,minFloors:4,minYear:1900},
    roof:{copingHeight:.30,copingDepth:.26,corniceHeight:.26,lanternChance:.3},
    plinth:{enabled:true,height:.86,depth:.07,beltCourse:true},
  },
}

const ORDERED_DISTRICTS:readonly DistrictId[]=[
  'harbour',
  'otaniemi',
  'pasila',
  'vallila',
  'kallio',
  'laajasalo',
  'central',
]

function inBounds(x:number,z:number,b:DistrictBounds){
  return x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ
}

function hashSeed(v:number){
  v=Math.imul(v^v>>>16,0x7feb352d)
  v=Math.imul(v^v>>>15,0x846ca68b)
  return (v^v>>>16)>>>0
}

/** Whether a place lies in a district that is described here. All others only get the nearest likeness. */
export const described=(x:number,z:number)=>ORDERED_DISTRICTS.some(id=>DISTRICT_PROFILES[id].bounds.some(b=>inBounds(x,z,b)))
export function classifyDistrict(input:DistrictInput):DistrictId{
  if(input.sompa)return 'harbour'
  for(const id of ORDERED_DISTRICTS){
    const profile=DISTRICT_PROFILES[id]
    if(profile.bounds.some(b=>inBounds(input.x,input.z,b))){
      return id
    }
  }
  // Fallback outside explicit Helsinki/Espoo boxes using architectural era & use.
  const kind=input.kind??''
  const year=input.year??0
  const floors=input.floors??0
  if(kind==='campus')return 'otaniemi'
  if(kind==='office'||kind==='works')return 'pasila'
  if(kind==='waterfront'||(kind==='modern'&&year>=2008))return 'harbour'
  if(kind==='timber')return 'vallila'
  if(kind==='classic'||kind==='jugend'||kind==='civic')return 'central'
  if(floors>0&&floors<=3)return 'laajasalo'
  return year>=1970&&year<2000?'pasila':'kallio'
}

export function resolveFacadeSpec(input:DistrictInput & {readonly seed:number}):FacadeSpec{
  const district=classifyDistrict(input)
  const profile=DISTRICT_PROFILES[district]
  const h=hashSeed(input.seed)
  const pick=<T,>(items:readonly T[],salt:number)=>items[hashSeed(h+salt)%items.length]
  const kind=input.kind??''
  const facade=(input.facade??'').toLowerCase()
  const year=input.year??0
  const floors=input.floors??0

  // Plain plaster fronts from before the war never had slab edges showing.
  const plasterEra=year>0&&year<1950||['classic','jugend','functional','timber'].includes(kind)
  const ribbonBands=
    facade==='glass'||facade==='metal'
    ||(facade==='concrete'&&year>=1960&&floors>=4)
    ||(profile.windowStyle==='ribbon-slab'&&!plasterEra)
    ||(profile.windowStyle==='campus-brick'&&floors>=3)
    ||(kind==='office'&&year>=1960)
  const stringCourse=
    facade==='wood'
    ||(facade==='plaster'&&year>0&&year<1950)
    ||(profile.plinth.beltCourse
      &&(profile.windowStyle==='arched-paired'
        ||profile.windowStyle==='perimeter-grid'
        ||profile.windowStyle==='courtyard-timber'
        ||kind==='classic'||kind==='jugend'))
  const cornerPilasters=
    ((facade==='plaster'&&year>0&&year<1945)
      ||profile.windowStyle==='arched-paired'
      ||profile.windowStyle==='perimeter-grid')
    &&floors>=3

  // Honour Helsinki Building Register facade materials (c_julkisivu) when present.
  let wallColor=pick(profile.palette.wall,1)
  let trimColor=pick(profile.palette.trim,2)
  let plinthColor=profile.palette.plinth
  let windowStyle=profile.windowStyle
  if(facade==='brick'){
    wallColor=pick([0x9e5440,0x8d4a3a,0xb26a4c,0x945242],11)
    trimColor=pick([0xd9d2c5,0x6e665c,0xc4baaa],12)
    plinthColor=0x6e6a64
    if(year>=1950&&year<1985)windowStyle='campus-brick'
  }else if(facade==='wood'){
    wallColor=pick([0xc89a5b,0xb8684b,0xd4be92,0x8d9b84,0xc9b89e],13)
    trimColor=0xf2eee4
    plinthColor=0x7a7670
    windowStyle='courtyard-timber'
  }else if(facade==='glass'||facade==='metal'){
    wallColor=pick([0x5a6874,0x6c7985,0x4d5964,0x7d8892],14)
    trimColor=pick([0x353c44,0x49525c],15)
    plinthColor=0x464d55
    windowStyle='ribbon-slab'
  }else if(facade==='concrete'&&year>=1960&&year<1995){
    wallColor=pick([0xc6c3bc,0xb9b6ae,0xd1cec6],16)
    trimColor=pick([0x6b6d70,0x7d7f82],17)
    plinthColor=0x78797a
  }

  return {
    district,
    profile,
    wallColor,
    trimColor,
    railColor:pick(profile.palette.rail,3),
    slabColor:pick(profile.palette.slab,4),
    roofColor:pick(profile.palette.roof,5),
    plinthColor,
    windowStyle,
    ribbonBands,
    stringCourse,
    cornerPilasters,
  }
}

/** Half the height of a band over the edge of a floor, in metres. */
export const BAND=.17
export type Area='meri'|'sompa'|'nihti'|'kruunu'
/** The new quarters whose houses have a trim of their own. */
export function quarter(b:{x:number;z:number;kind:string;year:number;floors:number;top:number;base:number;sompa?:unknown;landmark?:unknown}):Area|undefined{
  if(!['waterfront','apartment','modern'].includes(b.kind)||b.landmark||
    !(b.floors>=4)||b.top-b.base<11||!(b.year>=1970))return
  const {x,z}=b
  if(x>650&&x<990&&z>-1210&&z<-920&&b.kind==='apartment')return 'meri'
  if(b.sompa&&x>=1780)return 'sompa'
  if(b.year<2010)return
  if(x>1370&&x<1780&&z>-1270&&z<-850)return 'nihti'
  if(x>3800&&x<4530&&z>-180&&z<420)return 'kruunu'
}

interface Coursed {rings?:unknown;kind?:unknown;facade?:unknown;year?:unknown;floors?:unknown;seed?:unknown;top:number;base:number;sompa?:unknown;landmark?:unknown;type?:unknown}
/** Whether a house shows its bricks. The register calls a frame of masonry brick as well, and most old houses of the inner city have plaster on it. */
export const bareBrick=(b:{kind?:unknown;facade?:unknown;seed:number})=>b.facade==='brick'&&(!['classic','jugend','functional','civic'].includes(String(b.kind))||b.seed%6===0)
/** Which ledges `trim.ts` puts on a house as models: `course` above the street floor, and `bands` over the edges of the floors. Whoever would draw
 * the first there leaves it out. The bands are too thin for the shadow map, so the wall paints their shade and their dirt. */
export function coursed(b:Coursed){
  const none={course:false,bands:false}
  const ring:unknown=list(b.rings)&&list(b.rings[0])?b.rings[0][0]:undefined,corner:unknown=list(ring)?ring[0]:undefined
  if(!list(corner)||!finite(corner[0])||!finite(corner[1])||typeof b.kind!=='string'||!finite(b.year)||!finite(b.floors)||!finite(b.seed))return none
  const [x,z]=corner,{kind,year,floors}=b
  const spec=resolveFacadeSpec({x,z,kind,facade:typeof b.facade==='string'?b.facade:null,year,floors,height:b.top-b.base,seed:b.seed,sompa:b.sompa})
  // Whole blocks, halls and the new quarters by the sea have a trim of their own.
  const own=['block','shop','hall','pavilion','outbuilding'].includes(String(b.type))||!!quarter({x,z,kind,year,floors,top:b.top,base:b.base,sompa:b.sompa,landmark:b.landmark})
  // A house of the twenties and thirties has cut stone up to the first floor, and a course on top of it.
  return {course:spec.stringCourse||kind==='functional'&&!bareBrick({kind,facade:b.facade,seed:b.seed}),bands:spec.ribbonBands&&!own}
}
