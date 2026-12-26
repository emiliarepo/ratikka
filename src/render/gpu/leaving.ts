import {BufferGeometry,type Object3D} from 'three'

export type Part=Object3D|BufferGeometry
export interface Leaving {
  /** What was disposed of since. */
  readonly parts:ReadonlySet<Part>
  dropped(shape:Object3D):boolean
  stop():void
}
/** Notes which of these shapes are disposed of from now on. Preparing one after that would put it on the
 * graphics card again, and nobody would take it off. */
export function watchLeaving(shapes:readonly Object3D[]):Leaving{
  const parts=new Set<Part>(),geometry=(o:Object3D)=>'geometry' in o&&o.geometry instanceof BufferGeometry?o.geometry:o
  const watched=[...new Set<Part>(shapes.flatMap(o=>[o,geometry(o)]))].map(part=>{
    const note=()=>{parts.add(part)}
    // Three's types know this event of repeated shapes only.
    ;(part as BufferGeometry).addEventListener('dispose',note)
    return {part,note}
  })
  return {parts,dropped:o=>parts.has(o)||parts.has(geometry(o)),
    stop(){for(const {part,note} of watched)(part as BufferGeometry).removeEventListener('dispose',note)}}
}
