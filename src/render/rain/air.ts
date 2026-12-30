import {number,pair} from '../gpu/nodes.js'

/** The rain of this picture, for whatever has no sky of its own to ask: how hard it falls, how wet the street is, both from 0 to 1, and seconds
 * that run as long as anything is wet. */
export const raining=number(),soaking=number(),rainClock=number()
/** How far the air between the houses has moved since the rain began, in metres east and south. What hangs in it moves as far. */
export const airDrift=pair()
