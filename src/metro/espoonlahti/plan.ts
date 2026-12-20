import type {HallFloor} from '../west/contact.js'

// Design levels only. u points out of each end, w towards the lift passage.
export const platform=-13.5,hall=13.2,square=20
export const rise=hall-platform,run=rise*Math.sqrt(3)+2*.55+1.05
export const foot=3.5,head=foot+run,centre=-2,roof=4.19
export const cars=[1.9,4.1],depth=1.15
export const transfer={u:68,w:-28.8}
export const opening={left:-5.2,right:4.8,height:roof}
type Corner=[number,number]
export function endPlan(west:boolean,near:Corner,far:Corner){
  const lift=west?31.9:29.5
  const lower=lift-depth,upper=lift+depth
  const branch:Corner[]=west?
    [[58,-13],[65,-27.65],[66.85,-27.65],[69.15,-27.65],[72,-27.65],[59,-4.8]]:
    [[54,-13],[59,-13]]
  const floors:HallFloor[]=[
    {y:platform,plan:[[0,-4.8],[foot,-4.8],[foot,.8],[lower,.8],[lower,5.2],[0,5.2]],open:[1,3,5]},
    {y:hall,plan:[[upper,.8],[head,.8],[head,-4.8],
      [54,-4.8],[west?55.5:54,-8],near,far,...branch,[59,5.2],[upper,5.2]],
      open:west?[1,5,9,14]:[1,5,10]},
  ]
  if(west)floors.push({y:square,plan:[[66.85,-29.95],[66.85,-34],[69.15,-34],[69.15,-29.95]],open:[3]})
  return {lift,floors}
}
