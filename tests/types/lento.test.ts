import type {PerspectiveCamera} from 'three'
import type {Ground} from '../../src/town/ground/spatial.js'
import type {Session,JourneyInput} from '../../src/travel/session.js'
import {Flight,type FlightInput} from '../../src/ui/photo/flight.js'
import {Bird,birdPad,type BirdPlayer} from '../../src/ui/photo/index.js'
import {Lens,cameras,type CameraFleet,type LensSettings} from '../../src/scene/lens.js'

export function camerasAndFlight(game:Session,ground:Ground,eye:PerspectiveCamera,fleet:CameraFleet,
  settings:LensSettings,input:JourneyInput,player:BirdPlayer){
  const lens=new Lens(eye,ground)
  const pad:string=birdPad
  const flight=new Flight(game.pose,ground,settings.fov)
  const axes:FlightInput={...input,lift:1,slow:true}
  flight.step(1/15,axes)
  for(const view of cameras)lens.choose(game,view)
  lens.next(game)
  lens.fly()
  lens.fly(lens.free)
  lens.look(game,.1,.2)
  lens.zoom(20)
  lens.update(game,fleet,1/60,settings,input)
  const bird=new Bird({...player,game,stage:{...player.stage,lens,camera:eye,city:{...player.stage.city,ground}}})
  bird.update(lens,1/60,axes,settings)
  const done:Promise<void>=bird.leave('map')
  return {pad,done}
}
