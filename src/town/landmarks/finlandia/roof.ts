import {ShapeUtils,Vector2} from 'three'
import {Batch,lerp3,type Point} from '../../../render/mesh.js'

export type Plan=[x:number,z:number]
export const marble=0xe6e5de,edge=0xa9ada9,slate=0x5d686b,granite=0x393e42
const slabs=[0xe9e9e3,0xe5e6e1,0xdddeda,0xe8e8e2,0xe1e2de]
export const lift=([x,z]:Plan,y:number):Point=>[x,y,z]
const plan=([x,,z]:Point):Plan=>[x,z]

export function triangle(m:Batch,a:Point,b:Point,c:Point,ink:number){
  const i=m.p.length/3
  m.vertex(a,ink);m.vertex(b,ink);m.vertex(c,ink)
  m.i.push(i,i+1,i+2)
}

// Cut the roof around each raised volume. No horizontal faces under the hall.
export function terrace(m:Batch,rim:Point[],opening:Point[]=[]){
  const loops=(opening.length?[rim,opening]:[rim]).map(r=>r.map(p=>new Vector2(...plan(p))))
  const points=[...rim,...opening]
  for(const [a,b,c] of ShapeUtils.triangulateShape(loops[0],loops.slice(1)))
    triangle(m,points[a],points[c],points[b],slate)
}

// Surveyed N2000 ridges. The low end of the fan faces the tracks. The small
// reverse fold between the two tall faces is conspicuous from Töölönlahti.
const low:Point[]=[[-36.76,23.19,-47.18],[-38.6,20,-34.76],[-35.69,20,-29.92],
  [-32.62,20,-24.82],[-24.26,23.51,-26.3]]
const high:Point[]=[[-13.17,35.6,-70.89],[-3.04,35.6,-63.1],[4.44,35.6,-48.03],
  [2.09,34.68,-46.95],[2.34,34.68,-31.05]]

function casing(m:Batch,rim:Point[],base:number,detail:boolean){
  for(const [i,a] of rim.entries()){
    const b=rim[(i+1)%rim.length]
    const count=detail?Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/1.1):1
    for(let j=0;j<count;j++){
      const l=lerp3(a,b,j/count),r=lerp3(a,b,(j+1)/count)
      const foot=(p:Point):Point=>[p[0],base,p[2]]
      const lip=(p:Point):Point=>[p[0],p[1]-.14,p[2]]
      m.quad(foot(l),foot(r),lip(r),lip(l),detail?slabs[(i+j*3)%slabs.length]:marble)
      m.quad(lip(l),lip(r),r,l,edge)
    }
  }
}

export function auditorium(m:Batch,rim:Plan[],detail:boolean){
  const outline=[...high,...low.toReversed()]
  terrace(m,rim.map(p=>lift(p,18.85)),outline.map(p=>lift(plan(p),18.85)))
  casing(m,outline,18.85,detail)
  // Seams run up the rake, converging above the street-side windows.
  for(const [i,j] of [[0,0],[1,1],[2,3]]){
    const n=detail?14:4
    for(let k=0;k<n;k++){
      const u=k/n,v=(k+1)/n,w=v-(detail ? .003 : .009)
      const a=(t:number)=>lerp3(low[i],low[i+1],t)
      const b=(t:number)=>lerp3(high[j],high[j+1],t)
      m.quad(a(u),b(u),b(w),a(w),k%3===0?0x78807e:0x808886)
      m.quad(a(w),b(w),b(v),a(v),0x485151)
    }
  }
  triangle(m,low[2],high[2],high[3],granite)
  triangle(m,low[3],high[4],low[4],slate)
}

export function chamber(m:Batch,rim:Plan[],detail:boolean){
  const hall:Plan[]=[[-19.59,6.68],[-14.55,.81],[7.7,12.26],[-2.7,17.22],[-8.23,20.44],[-13.49,14.18]]
  const cap=hall.map(p=>lift(p,20.05))
  terrace(m,rim.map(p=>lift(p,16.86)),hall.map(p=>lift(p,16.86)))
  casing(m,cap,16.86,detail)
  terrace(m,cap)
}
