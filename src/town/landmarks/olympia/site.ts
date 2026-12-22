import {radius} from '../../buildings/walls.js'

// Origin at the NW corner of the OSM station. u runs SE along the façade,
// v points out towards the trams. Vertical coordinates stay in N2000.
export const east=675.664,south=990.428,angle=Math.atan2(25.411,18.735)
const c=Math.cos(angle),s=Math.sin(angle)
export type Plan=readonly [u:number,v:number]
export function world(u:number,v:number):Plan{return [east+c*u-s*v,south+s*u+c*v]}
export function local(x:number,z:number):Plan{return [c*(x-east)+s*(z-south),c*(z-south)-s*(x-east)]}

// Helsinki register 740267. The inset at the NW end is open on the upper deck.
export const outline:readonly Plan[]=[
  [-.58,-31.91],[81.05,-32.06],[81,-10.75],[82.9,-10.8],[84.28,-9.9],
  [84.28,-.79],[82.8,.31],[45.64,.37],[45.64,2.96],[35.15,2.89],
  [35.13,.33],[10.18,.36],[10.18,-10.67],[-.46,-10.46]
]
export const columns:Plan[]=[]
for(let u=-54;u<=42;u+=6)columns.push([u,6.96])
columns.push([48.15,7.63],[52.5,11.31],[55.36,16.09],[57.7,19.5])
export const tubs=[52,55,58,61,64,67,70,73,76]

export function blocks(x:number,z:number,y:number){
  if(x<625||x>751||z<945||z>1066||y<1.6||y>17.25)return false
  const [u,v]=local(x,z)
  if(v<3.4){
    let inside=false
    for(let i=0,j=outline.length-1;i<outline.length;j=i++){
      const [a,b]=outline[j],[d,e]=outline[i]
      if((b>v)!==(e>v)&&u<a+(v-b)*(d-a)/(e-b))inside=!inside
      const dx=d-a,dz=e-b
      const t=Math.max(0,Math.min(1,((u-a)*dx+(v-b)*dz)/(dx*dx+dz*dz)))
      if((u-a-dx*t)**2+(v-b-dz*t)**2<radius**2)return true
    }
    if(inside)return true
  }
  if(y<8||y>12.41)return false
  for(const [a,b] of columns)if(Math.abs(u-a)<.24+radius&&Math.abs(v-b)<.17+radius)return true
  return y<9.65&&u>50.6-radius&&u<77.4+radius&&Math.abs(v-4.19)<.34+radius
}
