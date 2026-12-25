import {PASILA_SOUTH,pasilaSouth} from '../../town/landmarks/tripla/stairs.js'
export {DOORWAY,PASILA_DOORS,PASILA_SOUTH,inDoorway,pasilaSouth} from '../../town/landmarks/tripla/stairs.js'

/**
 * Where things stand in the station building of Pasila, in metres across the tracks (u, east) and along them
 * (v, south). The outline, the walking lines and the stairs are those of OpenStreetMap's indoor map, which agrees
 * with HSL's diagram. The sizes of single rooms are estimates from the photographs in docs/ring-stations.md.
 */
export type Room=readonly [u0:number,u1:number,v0:number,v1:number]

/** Metres across the tracks (u) and along them (v, south). */
export interface Tube {id:string,tracks:string
  /** The middle of the tube and of the lift, and the clear width between its walls. */
  step:number,car:number,width:number
  /** The last step, at the glass front of the building. */
  head:number}

/** A row of shops stands between the hall and the street, with a lobby behind each street door. */
export const PASILA_ROW=-71.2
/** The two arms of the building reach further north over the tracks than the front between them. */
export const PASILA_ARMS=-141.2,PASILA_FRONT=-117.2
export const PASILA_LOW=24.02,PASILA_TOP=31.94
/** Level metres from the first step to the last, and from the doors on the platform to the first step. */
export const PASILA_RUN=17.8,PASILA_PORCH=3.75
/** From the platforms of tracks 11, 9–10, 7–8, 5–6, 3–4 and 1–2 to the hall. */
export const pasilaTubes:readonly Tube[]=[
  {id:'w688162493',tracks:'11',step:-25.8,car:-29.35,width:3.75,head:PASILA_ARMS},
  {id:'w483390443',tracks:'9–10',step:-14,car:-10.52,width:3.2,head:PASILA_ARMS},
  {id:'w484424550',tracks:'7–8',step:5.8,car:2.6,width:3.2,head:PASILA_FRONT},
  {id:'w484424548',tracks:'5–6',step:25.7,car:22.98,width:3.2,head:PASILA_FRONT},
  {id:'w484424546',tracks:'3–4',step:45.3,car:41.7,width:3.2,head:PASILA_FRONT},
  {id:'w483390435',tracks:'1–2',step:63.7,car:60.35,width:3.2,head:PASILA_ARMS}
]
export const footOf=({head}:Tube)=>head-PASILA_RUN
export const doorsOf=({head}:Tube)=>head-PASILA_RUN-PASILA_PORCH

export const pasilaHallRoom:Room=[-11.24,59.64,PASILA_FRONT,-62]
/** The arms, and the ways through the towers from them to the hall. */
export const pasilaArms={
  west:[-30.9,-9.2,PASILA_ARMS,PASILA_FRONT],westWay:[-24,-11.24,PASILA_FRONT,-104.6],
  east:[59,67.9,PASILA_ARMS,PASILA_FRONT],eastWay:[59.64,67.9,PASILA_FRONT,-104.6]
} satisfies Record<string,Room>
/** The platforms fall slowly towards the south. */
const SOUTH_LOW=23.56-.003*PASILA_SOUTH.foot
export const southHeight=(v:number)=>SOUTH_LOW+(PASILA_TOP-SOUTH_LOW)*(PASILA_SOUTH.foot-v)/(PASILA_SOUTH.foot-PASILA_SOUTH.head)
/** Openings in the floor over the stairs. */
export const pasilaWells:readonly Room[]=pasilaSouth.map(({u})=>[u-PASILA_SOUTH.half-.13,u+PASILA_SOUTH.half+.13,PASILA_SOUTH.head,PASILA_SOUTH.open])
/** What is left of a room round the wells in it. */
export function besideWells(room:Room):Room[]{
  let rest:Room[]=[room]
  for(const [a,b,c,d] of pasilaWells)rest=rest.flatMap(q=>{
    const [u0,u1,v0,v1]=q,l=Math.max(a,u0),r=Math.min(b,u1),n=Math.max(c,v0),s=Math.min(d,v1)
    if(l>=r||n>=s)return [q]
    return ([[u0,u1,v0,n],[u0,u1,s,v1],[u0,l,n,s],[r,u1,n,s]] as Room[]).filter(([p,o,e,f])=>o-p>.001&&f-e>.001)
  })
  return rest
}
/** Closed doors to Tripla and to Opastinsilta, in the long walls between two shops. */
export const pasilaClosed=[-81.8,-74.4] as const
/** The floor before the stairs that stand behind the long walls. */
const thresholds:readonly Room[]=pasilaSouth.filter(q=>!q.indoors).map(({u})=>[u-PASILA_SOUTH.half-.13,u+PASILA_SOUTH.half+.13,-104.6,PASILA_SOUTH.head])
export const pasilaRooms:readonly Room[]=[pasilaHallRoom,...Object.values(pasilaArms),...thresholds]

/** The floor of the balcony 4½, the ceiling of the high hall and the edge of floor 5. */
export const PASILA_BALCONY=36.44,PASILA_CEILING=45.2,PASILA_FIFTH=40.94
/** Escalators to the balcony, from the last metre of the hall's middle to the landings before the balcony. */
export const pasilaBelts={foot:-86,head:-97,lanes:[{u:4.2,up:true},{u:5.72,up:false},{u:43.78,up:false},{u:45.3,up:true}]} as const
export const pasilaBalcony:readonly Room[]=[[-11.24,59.64,PASILA_FRONT,-101],[-11.24,-7.4,-101,-75],[55.8,59.64,-101,-75],
  [2.6,7.3,-101.1,-97],[42.2,46.9,-101.1,-97],[-11.24,59.64,-75,PASILA_ROW]]

/** Rooms with a glass front on the way under the balcony. */
export const pasilaIslands:readonly Room[]=[[-3.4,2.8,-105,-98.6],[8,11.6,-105,-98.6],[18.4,23,-105,-98.6],[27,30.6,-105,-98.6],[37.4,41.5,-105,-98.6],[46,52.2,-105,-98.6]]
export const pasilaBacks:readonly Room[]=[[-8,.8,PASILA_FRONT,-111.4],[9.4,21,PASILA_FRONT,-111.4],[29.4,39.8,PASILA_FRONT,-111.4],[49,59.64,PASILA_FRONT,-111.4]]
/** Between the lobbies of the two street doors. The number of shops is that of OpenStreetMap. */
export const pasilaStreet:readonly Room[]=[2.4,9.8,15.4,21.6,30,37.6,43.4].map((u,i,all)=>[u,all[i+1]??50.6,PASILA_ROW,pasilaHallRoom[3]])
const DEEP=2.9
/** Shops along the long walls, each between two metres along the tracks. */
export const pasilaSides:readonly {side:-1|1,v0:number,v1:number}[]=[[-74.4,-63.4],[-92.4,-81.8],[-104.5,-93]].flatMap(([v0,v1])=>([-1,1] as const).map(side=>({side,v0,v1})))
export const sideRoom=({side,v0,v1}:typeof pasilaSides[number]):Room=>side<0?[pasilaHallRoom[0],pasilaHallRoom[0]+DEEP,v0,v1]:[pasilaHallRoom[1]-DEEP,pasilaHallRoom[1],v0,v1]
/** The two round kiosks under their dishes. */
export const pasilaKiosks:readonly (readonly [u:number,v:number])[]=[[19.9,-91],[30.1,-88]]
export const KIOSK_ROUND=2.55
type Spot=readonly [u:number,v:number]
export const pasilaBenches:readonly Spot[]=[[10.4,-91.4],[38.6,-91.4],[-4.5,-84.5],[51.5,-84.5],[67.1,-127],[67.1,-133]]
/** Round tubs with plants, at the ends of the benches and along the wall to the street. */
export const pasilaPlants:readonly Spot[]=[[-4.5,-80.9],[-4.5,-88.1],[51.5,-80.9],[51.5,-88.1],[24.6,-73],[24.6,-87.6]]
export const PLANT=.72
/** Free-standing adverts with a poster on each side, seen on the way in and from the trains. */
export const pasilaPosters:readonly Spot[]=[[-8.6,-82.4],[57,-82.4],[15.4,-73],[37.6,-73],[25,-82.6]]
export const POSTER={wide:1.44,deep:.3,high:2.5}
export const pasilaBins:readonly Spot[]=[[1.7,-66],[51.2,-66],[10.4,-94.7],[38.6,-94.7]]
/** Slim round columns that rise past the balcony to the ceiling. */
export const pasilaColumns:readonly (readonly [u:number,v:number])[]=[-.4,10,20.8,28.8,39.4,49].map(u=>[u,-97.9] as const)
/** Ticket machines beside the escalators, on the way from the street doors to the trains. */
export const pasilaTickets:readonly Room[]=[[7.6,12.2,-87.2,-86.2],[36.8,41.4,-87.2,-86.2]]
/** Closed rooms on both sides of the corridor to tracks 9 to 11. They leave a lobby before the window. */
export const pasilaCorridor:readonly Room[]=[[-30.9,-24,-135.4,PASILA_FRONT],[-14.6,-9.2,-135.4,-111.4]]
const around=([u,v]:readonly [number,number],du:number,dv=du):Room=>[u-du,u+du,v-dv,v+dv]
/** All that stands on the floor of the hall. */
export const pasilaBlocks:readonly Room[]=[...pasilaCorridor,...pasilaWells,...pasilaIslands,...pasilaBacks,...pasilaStreet,...pasilaSides.map(sideRoom),...pasilaTickets,
  ...pasilaBenches.map(at=>around(at,.42,2.5)),...pasilaColumns.map(at=>around(at,.4)),
  ...pasilaPlants.map(at=>around(at,PLANT)),...pasilaPosters.map(at=>around(at,POSTER.wide/2,POSTER.deep/2)),...pasilaBins.map(at=>around(at,.24)),
  [2.6,6.7,pasilaBelts.head,pasilaBelts.foot],[42.8,46.9,pasilaBelts.head,pasilaBelts.foot]]
/** Where the glass front stands, and which part of it. */
export const pasilaGlass:readonly {from:number,to:number,v:number}[]=[
  {from:-30.9,to:-9.2,v:PASILA_ARMS},{from:-9.2,to:59,v:PASILA_FRONT},{from:59,to:67.9,v:PASILA_ARMS}]

const EDGE=.28,JOIN=.05
const within=(rooms:readonly Room[],u:number,v:number,by=JOIN)=>rooms.some(([a,b,c,d])=>u>=a-by&&u<=b+by&&v>=c-by&&v<=d+by)
/** Free when a person fits: some room holds each side of them. */
const fits=(rooms:readonly Room[],u:number,v:number)=>[[EDGE,0],[-EDGE,0],[0,EDGE],[0,-EDGE]].every(([x,y])=>within(rooms,u+x,v+y))
const onto=(u:number,v:number,end:number)=>Math.abs(v-end)<.4&&pasilaBelts.lanes.some(l=>Math.abs(u-l.u)<.5)
/** On the floor of the hall and its arms: free, or inside a wall. Undefined outside the building. */
export function pasilaFloor(u:number,v:number):'free'|'wall'|undefined{
  if(!within(pasilaRooms,u,v))return undefined
  if(onto(u,v,pasilaBelts.foot)||pasilaSouth.some(q=>Math.abs(u-q.u)<PASILA_SOUTH.half-.1&&Math.abs(v-PASILA_SOUTH.head)<.4))return 'free'
  if(pasilaBlocks.some(([a,b,c,d])=>u>a-EDGE&&u<b+EDGE&&v>c-EDGE&&v<d+EDGE)||pasilaKiosks.some(([a,b])=>Math.hypot(u-a,v-b)<KIOSK_ROUND+EDGE))return 'wall'
  return fits(pasilaRooms,u,v)?'free':'wall'
}
/** The same on the balcony. */
export function pasilaUpstairs(u:number,v:number):'free'|'wall'|undefined{
  if(!within(pasilaBalcony,u,v))return undefined
  return onto(u,v,pasilaBelts.head)||fits(pasilaBalcony,u,v)&&!pasilaColumns.some(([a,b])=>Math.abs(u-a)<.7&&Math.abs(v-b)<.7)?'free':'wall'
}
