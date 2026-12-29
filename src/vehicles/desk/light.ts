import {smoothstep} from 'three/tsl'
import {tones} from '../../render/rainlight/shaders.js'

/** How much day there is in the sky, from 0 at night to 1. */
export const skyLight=smoothstep(.04,.44,tones.skyMid.b)
