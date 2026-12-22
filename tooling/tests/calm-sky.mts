import {DataTexture} from 'three'
import {skyUniforms} from '../web/view/weather.js'

/** Weather for tests that build city materials without drawing them. */
export const calm=()=>({u:{grains:{value:new DataTexture()},...skyUniforms()}})
