import {DataTexture,LinearFilter,RGBAFormat,RGFormat} from 'three'
import {texture} from 'three/tsl'
import {number,pair} from './gpu/nodes.js'
import {initialLevel} from './levels.js'

// Four samples a metre, centred in whole metres so the wheel paths never slide.
export const rutSide=512,rutSpan=128
/** Bytes to a sample. A phone goes without the third channel. */
export const rutDepth=initialLevel.compact?2:4

/** What was repaired in the street lies below that picture, in the same texture, as a shader has no place left for another one, and after it
 * which way the stones of the streets run. Each of the two is a shelf: a list for every square of so many metres, of up to so many things, and
 * then the things, of a few texels each. See ground/shelf.ts. */
export const MARK_CELL=2,MARK_SIDE=128,MARKS=1023,MARK_TEXELS=4,CELL_MARKS=6
/** The texels of all lists of a shelf. A texel names three things. */
export const listTexels=MARK_SIDE*MARK_SIDE*CELL_MARKS/3
/** The first texel of the second shelf. */
export const firstWay=listTexels+MARKS*MARK_TEXELS
export const rutRows=rutSide+(initialLevel.compact?0:Math.ceil(2*firstWay/rutSide))

// Red holds wheel pressure on the carriageway, green holds winter foot traffic or joints in the track bed,
// and blue what keeps the rain off outside winter: 1 below a roof and up to .62 below a tree. Alpha holds how much of red and green
// was not in the last map. That share comes with `rutFresh`, which goes from 0 to 1 after each new map. A phone has no channel for it.
export const ruts=new DataTexture(new Uint8Array(rutSide*rutRows*rutDepth),rutSide,rutRows,rutDepth===2?RGFormat:RGBAFormat)
ruts.magFilter=ruts.minFilter=LinearFilter
ruts.needsUpdate=true
export const wheelMarks=texture(ruts),rutCentre=pair(),rutFresh=number(1)
