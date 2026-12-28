import type {ShapeKit} from './kit.js'

export function sofaShape({box}:ShapeKit){
  box(0xad4a22,0,.05,0,1.96,.21,.76)
  box(0xc45628,0,.4,-.31,1.96,.61,.18,-.12)
  for(const side of [-1,1]){
    box(0xcc622e,.9*side,.29,0,.2,.4,.78)
    box(0xe57841,.4*side,.225,.06,.78,.15,.61)
    box(0xd96834,.4*side,.49,-.17,.77,.44,.17,-.16)
    for(const z of [-.3,.3])box(0x5b3020,.85*side,-.11,z,.08,.15,.08)
  }
}
