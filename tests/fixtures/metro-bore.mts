import {Group} from 'three'
import type {createBores} from '../../web/stations/tunnel/index.js'

/** A copy of the complete tunnels. The game only keeps the sections near the camera. */
export function wholeBore(bore:ReturnType<typeof createBores>){
  const whole=new Group(),sections=new Set(bore.chunks.map(c=>c.group))
  for(const part of bore.group.children)if(!(part instanceof Group&&sections.has(part)))whole.add(part.clone())
  for(const {group,centre} of bore.chunks){
    bore.update(centre)
    whole.add(group.clone())
  }
  whole.updateMatrixWorld(true)
  return whole
}
