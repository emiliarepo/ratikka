import type {HallFloor} from '../west/contact.js'

// Local u leaves the east end of the island, v points toward Meriusva.
export const platform=-24, middle=-8.05, hall=10
export const liftU=22.4, depth=1.2, cars=[.4,4.6]
export const front=liftU-depth, back=liftU+depth
export const opening={left:-7.9,right:6.2}
export const readers=[31.2,33.6,35.4,37.8]
export const pitch=1.8
export const lanes=[-pitch,0,pitch]
export const banks=[
  {u:0,v:-5,y:platform,run:25,rise:middle-platform,turn:false},
  {u:34.5,v:2,y:middle,run:28,rise:hall-middle,turn:true},
]
export const floors:HallFloor[]=[
  {y:platform,plan:[[0,-1.2],[front,-1.2],[front,6.2],[0,6.2]],open:[1,3]},
  {y:middle,plan:[[25,-7.9],[39,-7.9],[39,2],[37.4,2],[31.6,2],[25,2],[25,-2.1]],open:[3,6]},
  {y:hall,plan:[[back,-1.2],[31.6,-1.2],[31.6,24],[31.6,30],[37.4,30],[37.4,24],[37.4,2],
    [43,2],[43,43.2],[23.6,35.9],[back,6.2]],open:[3,10]},
]
