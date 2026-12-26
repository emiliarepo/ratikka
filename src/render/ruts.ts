import {DataTexture,LinearFilter,RedFormat} from 'three'
import {texture} from 'three/tsl'
import {pair} from './gpu/nodes.js'

// Four samples a metre, centred in whole metres so the wheel paths never slide.
export const rutSide=512,rutSpan=128

export const ruts=new DataTexture(new Uint8Array(rutSide*rutSide),rutSide,rutSide,RedFormat)
ruts.magFilter=ruts.minFilter=LinearFilter
ruts.needsUpdate=true
export const wheelMarks=texture(ruts),rutCentre=pair()
