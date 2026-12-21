import type {HallFloor} from '../west/contact.js'

// Local u leaves the east end of the island, v points toward Meriusva.
export const platform=-24, middle=-8.05, hall=10.34,roof=4.19
export const liftU=22.4, depth=1.2, cars=[.4,4.6]
export const front=liftU-depth, back=liftU+depth
export const opening={left:-7.9,right:6.2}
export const columns=[30.5,38.5]
// The reader line stands clear of the upper comb. ALA's hall view 2441 puts blue barriers in the same row.
export const readers=[31.2,33.5,35.2,37.8],readerV=33.6,columnV=31.4
export const barriers=[[24.2,25.8],[37.95,39.3]] as const
export const pitch=1.8
export const lanes=[-pitch,0,pitch]
export const banks=[
  {u:0,v:-5,y:platform,run:25,rise:middle-platform,turn:false},
  {u:34.5,v:1.45,y:middle,run:28.55,rise:hall-middle,turn:true},
]
// Normal to the two street edges of w925828083 at node 8592065117.
const doorU=32.983,doorV=39.492
export const normalU=-.354,normalV=Math.sqrt(1-normalU**2)
export const canopyDepth=3.7,facade=[-10,9.9] as const
export const halfWidth=1.5,vestibule=2.5,apronWidth=3.2,apronEnd=17.4
export function entrance(d:number,lateral=0):[number,number]{
  return [doorU+d*normalU-lateral*normalV,doorV+d*normalV+lateral*normalU]
}
export function doorway(u:number,v:number){
  return {d:(u-doorU)*normalU+(v-doorV)*normalV,lateral:(v-doorV)*normalU-(u-doorU)*normalV}
}
export const grade=(hall-10.13)/apronEnd
export const apronHeight=(d:number)=>hall-grade*Math.max(0,Math.min(apronEnd,d))
export const floors:HallFloor[]=[
  {y:platform,plan:[[0,-1.2],[front,-1.2],[front,6.2],[0,6.2]],open:[1,3]},
  {y:middle,plan:[[25,-7.9],[39,-7.9],[39,1.45],[37.4,1.45],[31.6,1.45],[25,1.45],[25,-2.1]],open:[3,6]},
  {y:hall,plan:[[back,-1.2],[31.6,-1.2],[31.6,24],[31.6,30],[37.4,30],[37.4,24],[37.4,1.45],
    [43,2],entrance(0,facade[0]),entrance(0,-halfWidth),entrance(0,halfWidth),entrance(0,facade[1]),[back,6.2]],open:[3,9,12]},
]
