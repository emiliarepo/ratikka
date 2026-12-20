import type {HallFloor} from '../west/contact.js'

// Design heights only. Neither threshold is surveyed in N2000.
export const platform=-14.7,hall=2.3
export const bank={run:26.5,rise:hall-platform,centre:.85}
export const opening={left:-5.7,right:2.75}
export const readers=[-1.4,.85,2.44]
export const cars=[-4.55,-2.25],depth=1.15,liftU=11.1
export const lower=liftU-depth,upper=liftU+depth
// Open edges face the island, the lift doors or the upper comb plate.
// The outer glazing stops the indoor walk at A until street fitting.
export const floors:HallFloor[]=[
  {y:platform,plan:[[0,-5.7],[lower,-5.7],[lower,-1.05],[0,-1.05]],open:[1,3]},
  {y:hall,plan:[[upper,-5.7],[20.3,-5.7],[25,-14.9],[41.45,-14.9],[35.55,-.25],
    [34.4,2.75],[bank.run,2.75],[bank.run,-1.05],[upper,-1.05]],open:[6,8]},
]
