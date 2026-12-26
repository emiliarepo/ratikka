import type {PanelledFloor} from '../../parts/hall/deck.js'
import {twoLanes,type Flight} from '../../parts/hall/flights.js'
import {doorFrame,type GlazedDoor} from '../../parts/hall/glazed-door.js'

// Design platform and terrain proxy. Neither threshold is surveyed in N2000.
export const platform=-14.7,hall=10.433
// One straight flight at about 30 degrees, including both flat ends and transitions.
const head=26.5,run=45.7
export const bank={head,foot:head-run,run,rise:hall-platform,centre:.85}
export const flight:Flight={u:bank.foot,v:bank.centre,low:platform,run,rise:bank.rise,up:[1,0],lanes:twoLanes,tread:.49}
export const opening={left:-5.7,right:-1.05,foot:bank.foot,shaftEnd:-6,shaftRight:2.75}
export const underpass=-11
export const readers=[-1.4,.85,2.44]
export const cars=[-4.55,-2.25],depth=1.15,liftU=11.1
export const liftBank={cars,depth,hall,platform,width:1.04,door:.75,travel:12,
  station:'Kaitaa',destination:'Kaitaantie'}
export const lower=liftU-depth,upper=liftU+depth
// Project node 10130123192 onto the glazed edge. Positive distance follows
// footway 1107073747 out to the shared path. The apron meets the packed pavement at its outer edge.
const length=Math.hypot(14.65,5.9)
export const halfWidth=1.5,apronWidth=2.65,apronEnd=5.55
export const door:GlazedDoor={u:41.45,v:-14.9,along:3.101,normal:[14.65/length,5.9/length],
  level:hall,toe:10.124,halfWidth,apronWidth,apronEnd}
export const {entrance,doorway,apronHeight}=doorFrame(door)
export function besideDoor(u:number,v:number){
  const {d,lateral}=doorway(u,v)
  return Math.abs(d)<.32&&Math.abs(lateral)<=apronWidth&&Math.abs(lateral)>halfWidth-.32
}
export function pavement(u:number,v:number,y:number){
  const {d,lateral}=doorway(u,v)
  if(!(d>=0&&d<=apronEnd&&Math.abs(lateral)<=apronWidth&&Math.abs(y-apronHeight(d))<=.15))return
  if(besideDoor(u,v))return
  return apronHeight(d)
}
export const floors:PanelledFloor[]=[
  {y:platform,plan:[[0,-5.7],[lower,-5.7],[lower,-1.05],[0,-1.05]],open:[1,3]},
  {y:hall,plan:[[upper,-5.7],[20.3,-5.7],[25,-14.9],[41.45,-14.9],
    entrance(0,-halfWidth),entrance(0,halfWidth),[35.55,-.25],
    [34.4,2.75],[head,2.75],[head,-1.05],[upper,-1.05]],open:[4,8,10],windows:[2,3,5,6]},
]
