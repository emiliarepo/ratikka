import {DataTexture,LinearFilter,RGFormat} from 'three'
import {texture} from 'three/tsl'
import {pair} from './gpu/nodes.js'

// Four samples a metre, centred in whole metres so the wheel paths never slide.
export const rutSide=512,rutSpan=128

// Red holds wheel pressure on the carriageway, green holds winter foot traffic or joints in the track bed.
export const ruts=new DataTexture(new Uint8Array(rutSide*rutSide*2),rutSide,rutSide,RGFormat)
ruts.magFilter=ruts.minFilter=LinearFilter
ruts.needsUpdate=true
export const wheelMarks=texture(ruts),rutCentre=pair()
