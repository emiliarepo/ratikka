import type {ScanSet} from './materials.js'

type Detail=0|1|2
export type Level=Readonly<{
  detail:Detail
  compact:boolean
  pixels:number
  ratio:number
  resolution:number
  shadows:boolean
  shadowSize:number
  shadowStride:number
  stillStride:number
  shadowReach:number
  actors:boolean
  tiles:Readonly<{radius:number;coarse:number;high:number;mid:number}>
  tileLimit:number
  scans:ScanSet
  lighting:'plain'|'balanced'|'film'
  passes:Detail|3
  reflections:boolean
  mirrorStride:number
  stillMirror:number
  crowd:Detail
  stations:'light'|'high'
  deep:boolean
}>

export const levels=[
  {detail:0,compact:true,pixels:1.17e6,ratio:1,resolution:.75,
    shadows:false,shadowSize:1024,shadowStride:12,stillStride:12,shadowReach:12,actors:true,
    tiles:{radius:235,coarse:720,high:28,mid:115},tileLimit:9,scans:'none',lighting:'film',passes:0,
    reflections:false,mirrorStride:9,stillMirror:20,crowd:0,stations:'light',deep:false},
  {detail:0,compact:true,pixels:1.17e6,ratio:1,resolution:.91,
    shadows:true,shadowSize:1024,shadowStride:12,stillStride:12,shadowReach:12,actors:true,
    tiles:{radius:235,coarse:720,high:28,mid:115},tileLimit:9,scans:'small',lighting:'film',passes:0,
    reflections:false,mirrorStride:9,stillMirror:20,crowd:0,stations:'light',deep:false},
  {detail:0,compact:false,pixels:1.17e6,ratio:1,resolution:1,
    shadows:true,shadowSize:1024,shadowStride:5,stillStride:6,shadowReach:5,actors:false,
    tiles:{radius:235,coarse:720,high:28,mid:115},tileLimit:Infinity,scans:'none',lighting:'plain',passes:0,
    reflections:true,mirrorStride:7,stillMirror:18,crowd:0,stations:'light',deep:false},
  {detail:1,compact:false,pixels:2.1e6,ratio:1.15,resolution:1,
    shadows:true,shadowSize:2048,shadowStride:4,stillStride:6,shadowReach:5,actors:true,
    tiles:{radius:380,coarse:1350,high:64,mid:175},tileLimit:Infinity,scans:'small',lighting:'balanced',passes:1,
    reflections:true,mirrorStride:7,stillMirror:18,crowd:1,stations:'high',deep:false},
  {detail:2,compact:false,pixels:4.4e6,ratio:1.7,resolution:1,
    shadows:true,shadowSize:2048,shadowStride:4,stillStride:6,shadowReach:5,actors:true,
    tiles:{radius:490,coarse:1850,high:92,mid:225},tileLimit:Infinity,scans:'full',lighting:'film',passes:2,
    reflections:true,mirrorStride:6,stillMirror:18,crowd:2,stations:'high',deep:false},
  {detail:2,compact:false,pixels:8.3e6,ratio:2,resolution:1,
    shadows:true,shadowSize:4096,shadowStride:4,stillStride:6,shadowReach:5,actors:true,
    tiles:{radius:640,coarse:2600,high:165,mid:360},tileLimit:Infinity,scans:'full',lighting:'film',passes:3,
    reflections:true,mirrorStride:1,stillMirror:6,crowd:2,stations:'high',deep:true},
] as const satisfies readonly Level[]

// Keep the old scenery menu's combinations until it becomes a single slider.
const compactLevels:readonly Level[]=[
  levels[1],
  {...levels[1],detail:1,pixels:2.1e6,ratio:1.15,tiles:{radius:310,coarse:1050,high:52,mid:155},tileLimit:16},
  {...levels[1],detail:2,pixels:4.4e6,ratio:1.35,tiles:{radius:440,coarse:1700,high:85,mid:215},tileLimit:25,shadowSize:2048,passes:2,mirrorStride:7},
  {...levels[5],compact:true,crowd:0,stations:'light',shadowStride:12,stillStride:12,shadowReach:12,tileLimit:25,scans:'small'}
]
export function scenery(detail:Detail,deep:boolean,compact:boolean):Level{
  const index=deep?3:detail
  return compact?compactLevels[index]:levels[index+2]
}
