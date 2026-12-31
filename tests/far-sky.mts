import {vec3} from 'three/tsl'
import {number} from '../web/render/gpu/nodes.js'
import type {SkyUniforms} from '../web/render/weather.js'

/** What the far city asks of the sky, without one. */
export const createSkyUniforms=()=>({night:number(1),snow:number(0),awake:vec3(1,1,1),shutter:number(1),skyMid:vec3(0,0,0)}) as unknown as SkyUniforms
