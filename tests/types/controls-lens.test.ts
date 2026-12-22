import type {ControlAxes} from '../../src/ui/controls.js'
import type {InputLens} from '../../src/gamepad/index.js'
import type {Lens} from '../../src/view/lens.js'
import type {FlightInput} from '../../src/lento/flight.js'
import type {Fleet} from '../../src/view/fleet.js'
import type {DeskStage} from '../../src/desk/index.js'
export function compatible(lens:Lens,axes:ControlAxes):[InputLens,FlightInput]{
  return [lens,axes]
}

export function deskFleet(fleet:Fleet):DeskStage['fleet']{
  return fleet
}
