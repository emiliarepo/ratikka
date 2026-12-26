import type {PanelledFloor} from '../../parts/hall/deck.js'
import {threeLanes,type Flight} from '../../parts/hall/flights.js'
import {doorFrame,type GlazedDoor} from '../../parts/hall/glazed-door.js'

// Local u leaves the east end of the island, v points toward Meriusva.
export const platform=-24, middle=-8.05, hall=10.34,roof=4.19
export const liftU=22.4, depth=1.2, cars=[.4,4.6]
export const liftBank={cars,depth,hall,platform,width:1.23,door:.8,travel:20,
  station:'Kivenlahti',destination:'Kivenlahdentori'}
export const front=liftU-depth, back=liftU+depth
export const opening={left:-7.9,right:6.2}
export const columns=[30.5,38.5]
// The reader line stands clear of the upper comb. ALA's hall view 2441 puts blue barriers in the same row.
export const readers=[31.2,33.5,35.2,37.8],readerV=33.6,columnV=31.4
export const barriers=[[24.2,25.8],[37.95,39.3]] as const
export const banks:Flight[]=[
  {u:0,v:-5,low:platform,run:25,rise:middle-platform,up:[1,0],lanes:threeLanes,tread:.49},
  {u:34.5,v:1.45,low:middle,run:28.55,rise:hall-middle,up:[0,1],lanes:threeLanes,tread:.49},
]
// Normal to the two street edges of w925828083 at node 8592065117.
const across=-.354
export const canopyDepth=3.7,facade=[-10,9.9] as const
export const halfWidth=1.5,vestibule=2.5,apronWidth=3.2,apronEnd=17.4
export const door:GlazedDoor={u:32.983,v:39.492,normal:[across,Math.sqrt(1-across**2)],
  level:hall,toe:10.13,halfWidth,apronWidth,apronEnd}
export const {entrance,doorway,apronHeight}=doorFrame(door)
export const floors:PanelledFloor[]=[
  {y:platform,plan:[[0,-1.2],[front,-1.2],[front,6.2],[0,6.2]],open:[1,3]},
  {y:middle,plan:[[25,-7.9],[39,-7.9],[39,1.45],[37.4,1.45],[31.6,1.45],[25,1.45],[25,-2.1]],open:[3,6]},
  {y:hall,plan:[[back,-1.2],[31.6,-1.2],[31.6,24],[31.6,30],[37.4,30],[37.4,24],[37.4,1.45],
    [43,2],entrance(0,facade[0]),entrance(0,-halfWidth),entrance(0,halfWidth),entrance(0,facade[1]),[back,6.2]],open:[3,9,12],windows:[8,10],guards:[2,4]},
]
