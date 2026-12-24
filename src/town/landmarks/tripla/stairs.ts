/** The middle of the two doors to the street, in metres across the tracks: nodes 6817208063 and 6817208065 of OpenStreetMap. */
export const PASILA_DOORS=[-4.4,53.5] as const
/** Half of what stands open in each of them. */
export const DOORWAY=1.45
export const inDoorway=(u:number,by=0)=>PASILA_DOORS.some(door=>Math.abs(u-door)<DOORWAY+by)
/** Stairs to the southern ends of the platforms, which lie under the hall. They go down towards the south, and the floor
 * is open over them from the first step at `head` to `open`. */
export const PASILA_SOUTH={head:-104,open:-97,foot:-89,half:1.12} as const
export const pasilaSouth:readonly {id:string,tracks:string,u:number,
  /** Inside the hall, between two shops. The others stand behind its long walls. */
  indoors:boolean}[]=[
  {id:'etelä-9-10',tracks:'9–10',u:-13.1,indoors:false},{id:'etelä-7-8',tracks:'7–8',u:5.4,indoors:true},
  {id:'etelä-5-6',tracks:'5–6',u:25,indoors:true},{id:'etelä-3-4',tracks:'3–4',u:43.7,indoors:true},{id:'etelä-1-2',tracks:'1–2',u:61.9,indoors:false}
]
/** Where one of those stairs takes the place of the platform. */
export const onSouthStair=(u:number,v:number)=>v>=PASILA_SOUTH.head&&v<=PASILA_SOUTH.foot&&pasilaSouth.some(q=>Math.abs(u-q.u)<PASILA_SOUTH.half+.35)
