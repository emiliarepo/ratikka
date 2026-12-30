import {finite,list,numbers} from '../../core/rc.js'
import type {Lamp} from '../../render/optics/lamps.js'
import {xyz,type Batch,type Point} from '../../render/mesh.js'
import type {Hung} from './swing.js'

// Lamps without a pole of their own. The compiler ends every wire on a packed
// wall, and stands a mast lamp on the top of a drawn tram mast, so the
// client draws exactly these points: [id, mount, x, y, z, anchor, anchor?].
type Row=[id:string,mount:'span'|'wall'|'mast',x:number,y:number,z:number,...anchors:Point[]]

const anchor=(value:unknown):value is Point=>numbers(value)&&value.length===3
function row(value:unknown):value is Row{
  return list(value)&&typeof value[0]==='string'&&finite(value[2])&&finite(value[3])&&finite(value[4])&&
    value.length===(value[1]==='span'?7:value[1]==='wall'||value[1]==='mast'?6:0)&&value.slice(5).every(anchor)
}

const wire=0x323535,hood=0x3b4646,plate=0x6f7a78,glass=0xf4eee0,pole=0x546365,head=0x535f5d
// Metres from the wire down to the light, as in the compiler's clearance check.
const drop=.4

function checked(rows:unknown):readonly Row[]{
  // City bundles before the lamp register have no rows.
  if(rows===undefined)return []
  if(!list(rows)||!rows.every(row))throw Error('Bad RC hanging lamps')
  return rows
}
export const hangingLight=(mount:string,x:number,y:number,z:number):Lamp=>mount==='mast'?[x,y-.25,z,17,150,.95,.92,.88]:mount==='span'?[x,y-drop,z,18,150,.95,.92,.88]:[x,y-drop,z,12,70,1,.84,.62]
const lightOf=([,mount,x,y,z]:Row)=>hangingLight(mount,x,y,z)
/** The light of these lamps alone, for tiles that are too far away to draw them. */
export const hangingLights=(rows:unknown)=>checked(rows).map(lightOf)

/** The hood and the glass of a lamp that hangs from `at`. */
export function hangingLamp(props:Batch,lanterns:Batch,at:Point){
  const [x,y,z]=at
  props.beam([x,y-.19,z],at,.03,.03,hood)
  props.post([x,y-.33,z],.29,.15,hood,.07)
  // A shallow bowl under the hood, seen from the pavement.
  lanterns.post([x,y-.33,z],.26,-.07,glass,.03)
}
/** With a list for what is `hung`, the lamps themselves are left to swing.ts. */
export function hangingLamps(rows:unknown,level:number,props:Batch,lanterns:Batch,lights:Lamp[],spans:Batch=props,hung?:Hung[]){
  for(const own of checked(rows)){
    const [,mount,x,y,z,...anchors]=own
    lights.push(lightOf(own))
    const at:Point=[x,y,z]
    if(mount==='mast'){
      // Lengthen the mast, then reach over the carriageway like a street pole.
      const [[mx,my,mz]]=anchors,d=Math.hypot(x-mx,z-mz)||1
      const p={x,y,z,tx:(z-mz)/d,tz:(mx-x)/d}
      props.post([mx,my-.1,mz],.077,y-my-.1,pole,.06,8)
      props.beam([mx,y-.33,mz],xyz(p,-.2,-.13),.08,.087,pole)
      props.axis(p,0,-.13,0,.739,.146,.323,head)
      lanterns.axis(p,0,-.205,0,.534,.03,.254,0xe6e1d5)
      continue
    }
    for(const end of anchors){
      if(mount==='span')spans.wire(end,at,.014,wire)
      else props.beam(end,at,.05,.05,hood)
      if(level===0)props.beam([end[0],end[1]-.11,end[2]],[end[0],end[1]+.11,end[2]],.12,.12,plate)
    }
    if(hung)hung.push({x,y,z,wire:mount==='span'})
    else hangingLamp(props,lanterns,at)
  }
}
