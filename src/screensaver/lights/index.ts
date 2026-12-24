import type {Host,Part} from '../part.js'

/** The living map of the city at night. */
export function createLights({stage}:Host):Part{
  return {
    ready:Promise.resolve(),
    frame(seconds){stage.frame(seconds,{})},
    caption:()=>undefined,
    dispose(){},
  }
}
