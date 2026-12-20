import type {HallFloor} from '../west/contact.js'

// Design platform and terrain proxy. Neither threshold is surveyed in N2000.
export const platform=-14.7,hall=10.433
export const bank={run:26.5,rise:hall-platform,centre:.85}
export const opening={left:-5.7,right:2.75}
export const readers=[-1.4,.85,2.44]
export const cars=[-4.55,-2.25],depth=1.15,liftU=11.1
export const lower=liftU-depth,upper=liftU+depth
// Project node 10130123192 onto the glazed edge. Positive distance follows
// footway 1107073747 out to the shared path. Heights use the 2 m ground grid.
const length=Math.hypot(14.65,5.9)
export const normalU=14.65/length,normalV=5.9/length
export const halfWidth=1.5,apronWidth=2.65,apronEnd=5.55
export function entrance(d:number,lateral=0):[number,number]{
  return [41.45+d*normalU-(3.101+lateral)*normalV,-14.9+d*normalV+(3.101+lateral)*normalU]
}
const [doorU,doorV]=entrance(0)
export function doorway(u:number,v:number){
  return {d:(u-doorU)*normalU+(v-doorV)*normalV,lateral:(v-doorV)*normalU-(u-doorU)*normalV}
}
export const apronHeight=(d:number)=>hall-.2*Math.min(1,Math.max(0,d)/5.305)
export function besideDoor(u:number,v:number){
  const {d,lateral}=doorway(u,v)
  return Math.abs(d)<.3&&Math.abs(lateral)<=apronWidth&&Math.abs(lateral)>halfWidth-.3
}
export function pavement(u:number,v:number,y:number){
  const {d,lateral}=doorway(u,v)
  if(d<0||d>apronEnd||Math.abs(lateral)>apronWidth||Math.abs(y-apronHeight(d))>.15)return
  if(besideDoor(u,v))return
  return apronHeight(d)
}
export const floors:HallFloor[]=[
  {y:platform,plan:[[0,-5.7],[lower,-5.7],[lower,-1.05],[0,-1.05]],open:[1,3]},
  {y:hall,plan:[[upper,-5.7],[20.3,-5.7],[25,-14.9],[41.45,-14.9],
    entrance(0,-halfWidth),entrance(0,halfWidth),[35.55,-.25],
    [34.4,2.75],[bank.run,2.75],[bank.run,-1.05],[upper,-1.05]],open:[4,8,10]},
]
