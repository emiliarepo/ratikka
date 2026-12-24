import {DataTexture} from 'three'
import {skyUniforms} from '../web/render/weather.js'

/** Weather for tests that build city materials without drawing them. */
export const calm=()=>({u:{grains:{value:new DataTexture()},...skyUniforms()}})
