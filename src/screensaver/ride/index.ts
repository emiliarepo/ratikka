import type {Host,Part} from '../part.js'

/** The game drives by itself and films itself. */
export function createRide({stage}:Host):Part{
  return {
    ready:Promise.resolve(),
    frame(seconds){stage.frame(seconds,{})},
    caption:()=>undefined,
    dispose(){},
  }
}
