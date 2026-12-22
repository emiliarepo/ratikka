import {finite,list,numbers} from '../core/rc.js'
import type {Lamp} from '../optics/lamps.js'
import type {Batch,Point} from './mesh.js'

// Lamps without a pole. The compiler ends every wire on a packed wall, so the
// client draws exactly these points: [id, mount, x, y, z, anchor, anchor?].
type Row=[id:string,mount:'span'|'wall',x:number,y:number,z:number,...anchors:Point[]]

const anchor=(value:unknown):value is Point=>numbers(value)&&value.length===3
function row(value:unknown):value is Row{
  return list(value)&&typeof value[0]==='string'&&finite(value[2])&&finite(value[3])&&finite(value[4])&&
    value.length===(value[1]==='span'?7:value[1]==='wall'?6:0)&&value.slice(5).every(anchor)
}

const wire=0x323535,hood=0x3b4646,plate=0x6f7a78,glass=0xf4eee0
// Metres from the wire down to the light, as in the compiler's clearance check.
const drop=.4

export function hangingLamps(rows:unknown,level:number,props:Batch,lanterns:Batch,lights:Lamp[]){
  // City bundles before the lamp register have no rows.
  if(rows===undefined)return
  if(!list(rows)||!rows.every(row))throw Error('Bad RC hanging lamps')
  for(const [,mount,x,y,z,...anchors] of rows){
    const at:Point=[x,y,z]
    for(const end of anchors){
      if(mount==='span')props.wire(end,at,.014,wire)
      else props.beam(end,at,.05,.05,hood)
      if(level===0)props.beam([end[0],end[1]-.11,end[2]],[end[0],end[1]+.11,end[2]],.12,.12,plate)
    }
    props.beam([x,y-.19,z],at,.03,.03,hood)
    props.post([x,y-.33,z],.29,.15,hood,.07)
    // A shallow bowl under the hood, seen from the pavement.
    lanterns.post([x,y-.33,z],.26,-.07,glass,.03)
    lights.push(mount==='span'?[x,y-drop,z,18,150,1,.87,.67]:[x,y-drop,z,12,70,1,.84,.62])
  }
}
