import type {BufferGeometry,Matrix4} from 'three'

/** A shape that stands still, and where. */
export interface Source {geometry:BufferGeometry;matrix:Matrix4}
/** Things along a street that come and go without a mesh of their own, for the snow on them. The same object stands for the same thing, and `most`
 * is the most snow that stays there, in metres. */
export interface Loose {x:number;z:number;most?:number;sources():readonly Source[]}
