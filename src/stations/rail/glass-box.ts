import {xyz,type Batch,type Ink,type LinePose} from '../../render/mesh.js'
import type {StationBatch} from './station-batch.js'

/** A bench on both sides of a pane, between glass ends and under a glass lid. The panes go into a batch of their own. */
export function glassBox(p:LinePose,floor:number,s:number,m:StationBatch,panes:Batch,{glass,frame,wood}:{glass:Ink,frame:Ink,wood:Ink}){
  m.seats.push(xyz(p,0,floor,s))
  panes.axis(p,0,floor+1.2,s,.03,2,3,glass)
  panes.axis(p,0,floor+2.28,s,1.62,.03,3.1,glass)
  m.solid.whole(()=>{
    for(const e of [-1,1]){
      panes.axis(p,0,floor+1.2,s+e*1.5,1.5,2,.03,glass)
      m.solid.axis(p,0,floor+2.24,s+e*1.5,1.55,.05,.05,frame)
      m.solid.axis(p,e*.75,floor+2.24,s,.05,.05,3,frame)
      m.solid.axis(p,e*.36,floor+.46,s,.38,.06,2.6,wood)
      for(const f of [-1,1]){
        m.solid.axis(p,f*.75,floor+1.13,s+e*1.5,.05,2.26,.05,frame)
        m.solid.axis(p,e*.36,floor+.22,s+f,.3,.43,.06,frame)
      }
    }
  })
}

/** A bench against each open side of a platform windscreen. */
export function screenBench(m:StationBatch,glass:Batch,p:LinePose,row:number,s:number,length:number,steel:Ink,side?:1|-1){
  m.seats.push(xyz(p,row,0,s))
  glass.axis(p,row,1.15,s,.02,1.9,length,0x91bbc7)
  for(const end of [-1,1])m.solid.axis(p,row,1.1,s+end*length/2,.06,2.2,.06,steel)
  for(const e of side?[side]:[-1,1]){
    const r=row+e*.3
    m.solid.axis(p,r,.46,s,.42,.07,length-.5,0x935e3b)
    for(const d of [-1,1])m.axis(p,r,.21,s+d*(length/2-.6),.34,.42,.08,steel)
  }
}
