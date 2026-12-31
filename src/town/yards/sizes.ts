/** Half the length and half the depth of what people keep in their yards. */
export const sizes={
  shed:[2.3,1.25],beater:[1.35,.45],drier:[1.5,1.5],sandpit:[1.6,1.6],swing:[1.9,.95],rocker:[.45,.25],
  trampoline:[1.75,1.75],table:[1.05,.85],woodpile:[1.3,.4],compost:[.5,.5],flagpole:[.2,.2],greenhouse:[1.35,1],boat:[2.5,1.05],
  post:[.12,.12],barrow:[.65,.32],grill:[.32,.32],skip:[2.1,.95],pallets:[.65,.45],vent:[.25,.25],hedge:[.75,.4],fence:[.95,.06],porch:[1.35,.35],mail:[.55,.25],can:[.35,.4],
} as const
export type Thing=keyof typeof sizes
export const isThing=(kind:string):kind is Thing=>Object.hasOwn(sizes,kind)
/** From further away, and on a phone, only what one still sees. */
export const FAR:ReadonlySet<string>=new Set(['shed','trampoline','greenhouse','boat','skip','fence','hedge','swing','sandpit','flagpole','mail'])
/** Metres from a tram within which a phone shows what stands in the yards. */
const SEEN=60
/** What a phone keeps of the yards of a tile: the large things and every second car, where a tram passes. `tracks` are rows of x, z and a direction. */
export const fewer=<P extends readonly [kind:string,x:number,y:number,z:number,yaw:number,size:number,id?:unknown]>(props:readonly P[],tracks:ArrayLike<number>)=>{
  const near=(x:number,z:number)=>{
    for(let i=0;i<tracks.length;i+=4)if(Math.abs(tracks[i]-x)<SEEN&&Math.abs(tracks[i+1]-z)<SEEN)return true
    return false
  }
  return props.filter(({0:kind,1:x,3:z,6:id})=>!ownId(id)||(FAR.has(kind)||!isThing(kind)&&(kind!=='parked_car'||!(seedOf(id)%2)))&&near(x,z))
}
/** Whether the rules put it there and not the map. */
export const ownId=(id:unknown)=>typeof id==='string'&&/^\w+ \d+ -?\d+ -?\d+$/.test(id)
/** Flat on the ground: the lines of a parking bay and a path that nobody planned. They stop nobody. */
export const FLAT:ReadonlySet<string>=new Set(['bay','trod'])
/** What makes one thing differ from the next of its kind. */
export const seedOf=(id:unknown)=>typeof id==='string'?Number(id.split(' ')[1])||0:0
