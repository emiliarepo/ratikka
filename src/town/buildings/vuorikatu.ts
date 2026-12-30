export interface WalkPoint {x:number; y:number; z:number; blocked:boolean}
export const replacedIds=['b740069','b743320']
/** The brick house beside Kaisa House, and how high the wall is free for shops. */
export const oldHouse={id:'b743320',top:10.3,ring:[[78.28,-159.04],[80.03,-156.92],[82.14,-156.93],[82.38,-151.69],
  [80.18,-151.59],[81.56,-121.46],[69.39,-120.81],[69.31,-134.3],[67.31,-134.32],
  [51.73,-121.88],[51.79,-119.87],[37.9,-119.13],[34.26,-124.94],[55.54,-140.16],[66.36,-148.77]]} satisfies {id:string;top:number;ring:[number,number][]}
export const D=6.34, rise=3.92/24, top=D+24*rise
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(x,b))
export const point=(u:number,h:number,v:number):[number,number,number]=>[87.16+u+.05*v,h,-160.26+v-.05*u]

// Call after the normal ground query. Keep the two handrails separate from
// the walkable landing and allow approaching the lower lobby doors.
export function yliopistoSurface<T extends WalkPoint>(p:T){
  if(p.x<78||p.x>96||p.z< -171||p.z> -147)return p
  const dx=p.x-87.16,dz=p.z+160.26
  const u=(dx-.05*dz)/1.0025,v=(dz+.05*dx)/1.0025
  if(v< -10||v>12||u< -8||u>7)return p
  let y=p.y,blocked=p.blocked
  if(v>=0&&v<8.68){
    if((u> -4.95&&u< -3.12)||(u>3.12&&u<6.56)){
      const n=clamp(Math.floor(v/.32)+1,1,12)+clamp(Math.floor((v-4.84)/.32)+1,0,12)
      y=D+n*rise
      blocked=false
    }else if(Math.abs(u)<2.33&&v<5.02){y=D;blocked=false}
    else blocked=true
  }else if(v>=8.68&&u> -6.9&&u<6.6){
    y=top
    blocked=v<9.3&&Math.abs(u)<3.05
  }else if(v<0){
    if(v> -.25&&Math.abs(u)<2.92&&Math.abs(u)>2.35)blocked=true
    if(Math.hypot(u+1.6,v+2.55)<.32)blocked=true
    if(v> -5.8&&u> -5.3&&u<6.8)y=D
  }
  return {...p,y,blocked}
}
