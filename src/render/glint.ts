import type {Node} from 'three/webgpu'
import {max} from 'three/tsl'

/** What a drop, a flake or a crumb gives back of the lamplight `lit` that comes to it: `most` at best, however close the lamp hangs. Without an end to it a
 * drop under a street lamp was 25 times as bright as paper, and a few in a second flashed over the whole picture. */
export const glint=(lit:Node<'vec3'>,most:Node<'float'>|number):Node<'vec3'>=>lit.div(max(lit.x,max(lit.y,lit.z)).div(most).add(1))
