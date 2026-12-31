import {number} from '../../render/gpu/nodes.js'

/** How far it is night, from 0 to 1, whatever the mains do. The night that a landmark is given says how far its lamps burn, and is 0 in a dark street without
 * current. Whatever a wall or a pane shows of the day by itself asks this one, or it would shine as at noon there. */
export const hour=number()
