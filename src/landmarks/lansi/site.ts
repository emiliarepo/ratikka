import {radius} from '../../core/walls.js'

// Centre of the 29.97 m entrance. u runs SE (left looking from the tram),
// v runs SW towards the sea. Heights in the model remain N2000 metres.
export const east=-1712.7,south=2186.3,angle=.4904
const c=Math.cos(angle),s=Math.sin(angle)
export type Plan=readonly [u:number,v:number]
export function world(u:number,v:number):Plan{return [east+c*u-s*v,south+s*u+c*v]}

// The floor of the suspended hall is carried by narrow blades parallel
// to the queuing lanes. Keep both outer lanes and the central aisles open.
export const blades:Plan[]=[]
for(const side of [-1,1]){
  for(const u of [26,39.8])for(const v of [102,117])blades.push([u*side,v])
  for(const v of [90,103,116])blades.push([15.3*side,v])
}

// Taxi shelter. Concrete fins lean along the rank, clear of the two footways.
export const taxi:Plan[]=[[17.4,-5.7],[22.4,-12.8],[27.4,-19.9],[32.4,-27]]
// Registry b794284. Grounded lift rooms are also in compiler/lansi.py for
// the swept walking test. Numbers in this table describe the cladding limits.
type Core=readonly [left:number,right:number,start:number,end:number,roof:number]
export const cores:readonly Core[]=[
  [85.2,97.8,-495,-455.5,19.1],[85.4,90.5,-505,-495,19.1],
  [91.4,94.7,-523,-495,11.3],[98,101.1,-524.9,-478.1,9.1],
  [88.2,91.2,-452,-445.8,17],[84.3,90.7,-352.8,-337,14],
  [79.7,90.7,-252.8,-195.5,19],[80.5,84.2,-153.3,-146.8,19],
  [80.8,84.1,-75.1,-68.9,19],[57.2,60.4,52.4,61.1,19.8],
  [-55.88,-51.8,64.5,73,17.14],[-55.94,-52.34,206.35,214.94,17.14]
]
export const lift:readonly Plan[]=[[61.5,3.9],[64.3,6],[59.8,12.4],[57.2,10.4]]

// Each row is a portal below one of the two glazed boarding galleries.
// Longitudinal stations leave mapped road crossings between, not on, piers.
export const portals:Plan[]=[]
for(const v of [79,97,118,137,156,175,194])portals.push([-52.84,v])
for(const v of [15,45,65,84,102,121,140,159,178,197])portals.push([54.1,v])
for(const v of [-184,-164,-141,-120,-97,-78,-55,-38])portals.push([87.45,v])
for(const v of [-329,-306,-283,-261])portals.push([87.45,v])
for(const v of [-436,-413,-390,-367,-344])portals.push([94.4,v])

// Collision is available even when the parent has retired the drawing.
export function blocks(x:number,z:number,y:number){
  if(!(x>=-1870&&x<=-1370&&z>=1755&&z<=2410&&y>=1&&y<=26.56))return false
  const dx=x-east,dz=z-south,u=c*dx+s*dz,v=c*dz-s*dx
  const a=Math.abs(u),r=radius
  if(v< -526||v>216||u< -57||u>102)return false
  if(a<15+r&&v>=-r&&v<70.55+r&&y<=19.62)return true
  // The curved return projects past the plan corner of the entrance hall.
  if(v>70&&v<74&&y<11.59&&a>14.7&&a<16.45+.17*(y-2.6)+r&&
     Math.abs(v-70.44-(a-15)*.972)<.13+1.4*r)return true
  if(v>=70.55&&v<115.4+r&&a<(115.4-v)/3+r&&y<11.59)return true
  if(y>=11.59&&v>=70.55&&v<116+Math.max(0,a-7)*.4&&a<Math.min(49,v-55.4)+r&&y<26.56-Math.max(0,a-8)*.18)return true
  if(v>=-29&&v< -4&&u>15&&u<35&&y<7.7){
    const shift=Math.max(0,y-3.5)*.24
    for(const [x,z] of taxi)if(Math.abs(u-x-shift*.58)<.64+r&&Math.abs(v-z+shift*.82)<.64+r)return true
  }
  if(v>86&&v<120&&y<11.59)for(const [x,z] of blades){
    if(Math.abs(u-x)<.33+r&&Math.abs(v-z)<1.76+r)return true
  }
  if(u> -49&&u<48)return false
  for(const [l,h,b,e,top] of cores)if(u>l-r&&u<h+r&&v>b-r&&v<e+r&&y<=top)return true
  if(u>56&&u<65&&v>3&&v<13&&y<17){
    const du=u-60.7,dv=v-8.2
    if(Math.abs(.812*du+.583*dv)<1.72+r&&Math.abs(.812*dv-.583*du)<3.93+r)return true
  }
  for(const [x,z] of portals){
    if(Math.abs(v-z)<.55+r&&Math.abs(Math.abs(u-x)-2.34)<.5+r&&y<11.6)return true
  }
  return false
}
