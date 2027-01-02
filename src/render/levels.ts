import type {ScanSet} from './materials.js'

// Small high-density screens can earn more pixels between changes of step.
export const sharpness=[.7,.91,1.3,1.6] as const
type Detail=0|1|2
export type Level=Readonly<{
  description:string
  detail:Detail
  compact:boolean
  pixels:number
  ratio:number
  resolution:number
  sharpen:boolean
  shadows:boolean
  shadowSize:number
  shadowStride:number
  stillStride:number
  shadowReach:number
  tiles:Readonly<{radius:number;coarse:number;high:number;mid:number}>
  tileLimit:number
  scans:ScanSet
  lighting:'balanced'|'film'
  passes:Detail|3
  shore:boolean
  reflections:boolean
  rainlight:false|Detail|3
  mirrorStride:number
  stillMirror:number
  crowd:Detail
  stations:'light'|'high'
  grassReach:number
  /** Metres within which other trams and trains lean, nod and settle on their springs. */
  sprung:number
  deep:boolean
  /** Which shapes from web/models are drawn: 0 none, 1 those that cost little, 2 all. A phone never fetches one. */
  models:Detail
  /** Clouds with a body: texels to a side of the picture of them all, the frames that one takes, and cells to a side of
   * what they are cut from. Without them the sky has flat ones. */
  sky:false|Readonly<{across:number;frames:number;cells:number}>
}>

/** The sky of all phones. `{across:512,frames:192,cells:48}` gives them the clouds with a body, for 3.4 MB. */
const phoneSky=false
const presets=[
  {description:'Fewer pixels and no sun shadows.',
    detail:0,compact:true,pixels:1.17e6,ratio:1,resolution:.75,sharpen:false,
    shadows:false,shadowSize:1024,shadowStride:12,stillStride:12,shadowReach:12,
    tiles:{radius:235,coarse:720,high:28,mid:115},tileLimit:9,scans:'none',lighting:'film',passes:0,
    shore:false,reflections:false,rainlight:false,mirrorStride:9,stillMirror:20,crowd:0,stations:'light',grassReach:0,sprung:0,deep:false,sky:phoneSky,models:0},
  {description:'Sun shadows and light from street lamps.',
    detail:0,compact:true,pixels:1.17e6,ratio:1,resolution:sharpness[1],sharpen:true,
    shadows:true,shadowSize:1024,shadowStride:12,stillStride:12,shadowReach:12,
    tiles:{radius:235,coarse:720,high:28,mid:115},tileLimit:9,scans:'small',lighting:'film',passes:0,
    shore:true,reflections:false,rainlight:0,mirrorStride:9,stillMirror:20,crowd:0,stations:'light',grassReach:6,sprung:30,deep:false,sky:phoneSky,models:0},
  {description:'More detail along the street ahead.',
    detail:1,compact:true,pixels:2.1e6,ratio:1.15,resolution:1,sharpen:true,
    shadows:true,shadowSize:1024,shadowStride:12,stillStride:12,shadowReach:12,
    tiles:{radius:310,coarse:1050,high:52,mid:155},tileLimit:16,scans:'small',lighting:'film',passes:0,
    shore:true,reflections:false,rainlight:0,mirrorStride:9,stillMirror:20,crowd:0,stations:'light',grassReach:8,sprung:45,deep:false,sky:phoneSky,models:0},
  {description:'Busier streets and more detail in reflections.',
    detail:1,compact:false,pixels:2.1e6,ratio:1.15,resolution:1,sharpen:true,
    shadows:true,shadowSize:2048,shadowStride:6,stillStride:10,shadowReach:5,
    tiles:{radius:380,coarse:1350,high:64,mid:175},tileLimit:Infinity,scans:'small',lighting:'balanced',passes:1,
    shore:true,reflections:true,rainlight:1,mirrorStride:7,stillMirror:18,crowd:1,stations:'high',grassReach:11,sprung:70,deep:false,sky:{across:1024,frames:96,cells:96},models:0},
  {description:'Sunbeams and reflections on wet streets.',
    detail:2,compact:false,pixels:3.2e6,ratio:1.35,resolution:1,sharpen:false,
    shadows:true,shadowSize:2048,shadowStride:5,stillStride:8,shadowReach:5,
    tiles:{radius:490,coarse:1850,high:92,mid:225},tileLimit:Infinity,scans:'full',lighting:'film',passes:2,
    shore:true,reflections:true,rainlight:2,mirrorStride:6,stillMirror:18,crowd:2,stations:'high',grassReach:15,sprung:110,deep:false,sky:{across:1536,frames:96,cells:96},models:1},
  {description:'Long views, fine shadows and grass blades.',
    detail:2,compact:false,pixels:8.3e6,ratio:2,resolution:1,sharpen:false,
    shadows:true,shadowSize:4096,shadowStride:4,stillStride:6,shadowReach:5,
    tiles:{radius:640,coarse:2600,high:195,mid:360},tileLimit:Infinity,scans:'full',lighting:'film',passes:3,
    shore:true,reflections:true,rainlight:3,mirrorStride:2,stillMirror:12,crowd:2,stations:'high',grassReach:46,sprung:150,deep:true,sky:{across:2048,frames:128,cells:96},models:2},
] as const satisfies readonly Level[]

/** Ultra draws the city with this share of the points of the screen along each side, and finds the rest in the pictures
 * before. See optics/rebuild.ts. */
export const ultraShare=.75

// Small fittings lose their silhouette through the windscreen. The cab
// threshold is the fraction of picture height below which they disappear.
export const pavementBudget={
  compact:{count:26,marks:8,reach:38,cab:.035},
  full:{count:110,marks:72,reach:68,cab:.022},
} as const

// A lost graphics device can end a phone session. Limit both saved and new choices.
export const coarsePointer=globalThis.matchMedia?.('(pointer:coarse)').matches??false
export const limitedMemory=coarsePointer
/** High and Ultra grow the trees near the eye twig by twig. */
export const grows=()=>!initialLevel.compact&&initialLevel.detail===2
/** Metres from the eye to where a flat picture has taken the place of a grown tree. In a dense wood it does so earlier. */
export const bareReach=()=>initialLevel.deep?68:52
/** Distance in metres from the eye to a moving car with a separate driver's head. */
export const driverReach=()=>initialLevel.deep?10:0
/** Metres of detail left out of the shadow of a vehicle's body. A point of a phone's sun map is 15 cm wide. */
export const shadowGrain=limitedMemory?.075:0
/** Ultra only. Metres and texels across the close shadow shared by people. */
export const portraitSun={width:3.2,size:1792}
/** Street portraits on Ultra. Height as a fraction of the view, people
 * across the street, and the spacing of points in the coarse shadow. */
export const streetPortrait={height:.16,count:8,grain:.045}
export const liveTitle=!limitedMemory
/** From high above, the houses of the skyline stand at least this far out. They cost a phone about 15 MB more for a minute. */
export const overlooked=(tiles:Level['tiles']):Level['tiles']=>({...tiles,coarse:Math.max(tiles.coarse,1300)})
// Leave the handover to the live menu clear of sun passes. Warm up to eight casters per turn.
export const phoneSun={clear:4,batch:8}
export const recommended=limitedMemory?1:3
// Keep the phone's city, shadow maps and small scans. Spend the headroom on
// the last picture, so dropping back releases the targets without rebuilding the city.
const phoneFilm:Level={...presets[2],description:'Smoother edges, reflected light and the glow of lamps on fast phones.',
  passes:2,grassReach:9,sharpen:false}
export const levels:readonly Level[]=limitedMemory?[...presets.slice(0,3),phoneFilm]:presets
export const maximum=levels.length-1
/** The lowest step that a ride may fall to by itself. The one below has no sun shadows, lamp light or scanned stone, so
 * every shader would be built anew. On a phone that takes 100 to 170 MB at once, and Safari closes the page. */
export const lowestStep=(index:number)=>limitedMemory?Math.min(index,recommended):0
export const startingReduction=(index:number)=>levels[index]===phoneFilm?1:0
/** Which levels fetch and draw the true far city. Phones keep the invented blocks. */
export const farCity=({compact,passes}:Pick<Level,'compact'|'passes'>)=>!compact&&passes>=2
export const validLevel=(value:unknown):value is number=>
  typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=maximum

// Materials, signs and station models are built once with the starting level.
export let initialLevel:Level=levels[recommended]
let highest=maximum
/** WebGL 2 cannot build the shaders of Ultra. Without WebGPU the game draws one step lower, and the saved choice stays. */
export const limitGraphics=(webGPU:boolean)=>{highest=webGPU?maximum:levels.findLastIndex(level=>!level.deep)}
export const levelAt=(index:number)=>levels[Math.max(0,Math.min(index,highest))]
export function startGraphics(index:number){
  initialLevel=levelAt(index)
  return initialLevel
}

/** A choice for the levels that mirror. Phones keep what they have. */
export const onScreen=<T>(screen:T,phone:T)=>initialLevel.reflections?screen:phone
