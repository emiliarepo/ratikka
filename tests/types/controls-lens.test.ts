import type {ControlAxes} from '../../src/ui/controls.js'
import type {InputLens} from '../../src/ui/gamepad/index.js'
import type {Lens} from '../../src/scene/lens.js'
import type {FlightInput} from '../../src/ui/photo/flight.js'
import type {Fleet} from '../../src/scene/fleet.js'
import type {DeskStage} from '../../src/vehicles/desk/index.js'
export function compatible(lens:Lens,axes:ControlAxes):[InputLens,FlightInput]{
  return [lens,axes]
}

export function deskFleet(fleet:Fleet):DeskStage['fleet']{
  return fleet
}
