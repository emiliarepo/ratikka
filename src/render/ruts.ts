import {DataTexture,LinearFilter,RGBAFormat,RGFormat} from 'three'
import {texture} from 'three/tsl'
import {number,pair} from './gpu/nodes.js'
import {initialLevel} from './levels.js'

// Four samples a metre, centred in whole metres so the wheel paths never slide.
export const rutSide=512,rutSpan=128
/** Bytes to a sample. A phone goes without the third channel. */
export const rutDepth=initialLevel.compact?2:4

/** What was repaired in the street lies below that picture, in the same texture, as a shader has no place left for another one. There is a list
 * for every square of so many metres, of up to so many marks, and then the marks, of a few texels each. See ground/repairs.ts. */
export const MARK_CELL=2,MARK_SIDE=128,MARKS=1023,MARK_TEXELS=4,CELL_MARKS=6
/** The first texel of the marks, after the lists. A texel of a list names three marks. */
export const firstMark=MARK_SIDE*MARK_SIDE*CELL_MARKS/3
export const rutRows=rutSide+(initialLevel.compact?0:Math.ceil((firstMark+MARKS*MARK_TEXELS)/rutSide))

// Red holds wheel pressure on the carriageway, green holds winter foot traffic or joints in the track bed,
// and blue what keeps the rain off outside winter: 1 below a roof and up to .62 below a tree. Alpha holds how much of red and green
// was not in the last map. That share comes with `rutFresh`, which goes from 0 to 1 after each new map. A phone has no channel for it.
export const ruts=new DataTexture(new Uint8Array(rutSide*rutRows*rutDepth),rutSide,rutRows,rutDepth===2?RGFormat:RGBAFormat)
ruts.magFilter=ruts.minFilter=LinearFilter
ruts.needsUpdate=true
export const wheelMarks=texture(ruts),rutCentre=pair(),rutFresh=number(1)
