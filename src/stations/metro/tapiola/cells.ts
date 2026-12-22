import type { Point } from '../../parts/platforms/frame.js'
import {mitredSections,type Gallery} from './layout.js'

export interface Cell {room:Gallery; polygon:Point[]; cover:Point[][]}
export const cross=(a:Point,b:Point,c:Point)=>(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0])
const eps=1e-6
const signed=(a:Point[])=>{
  let s=0
  for(let i=0;i<a.length;i++){
    const p=a[i],q=a[(i+1)%a.length]
    s=s+p[0]*q[2]-p[2]*q[0]
  }
  return s
}
const none:Point[]=[]

function mix(a:Point,b:Point,t:number):Point{
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
}
function clip(p:Point[],a:Point,b:Point,s:number){
  let kept=0,away=0
  for(const u of p){
    const d=cross(a,b,u)*s
    if(d>=-eps)kept++
    if(d<-eps)away++
  }
  // Most polygons lie on one side of the line and need no copy.
  if(!kept)return none
  if(!away)return p.length>=3&&Math.abs(signed(p))>eps?p:none
  const out:Point[]=[]
  for(let i=0;i<p.length;i++){
    const u=p[i],v=p[(i+1)%p.length]
    const du=cross(a,b,u),dv=cross(a,b,v)
    if(du*s>=-eps)out.push(u)
    if(du*s>eps&&dv*s< -eps||du*s< -eps&&dv*s>eps)out.push(mix(u,v,du/(du-dv)))
  }
  return out.length>=3&&Math.abs(signed(out))>eps?out:none
}

export function slabPanels(p:Point[]):Point[][]{
  const x=p.map(v=>v[0]),z=p.map(v=>v[2])
  const width=Math.max(...x)-Math.min(...x),depth=Math.max(...z)-Math.min(...z)
  if(Math.max(width,depth)<=6)return [p]
  const axis=width>depth?x:z,middle=(Math.min(...axis)+Math.max(...axis))/2
  const edge=(t:number):Point=>width>depth?[middle,0,t]:[t,0,middle]
  return [-1,1].flatMap(sign=>{
    const panel=clip(p,edge(0),edge(1),sign)
    return panel.length?slabPanels(panel):[]
  })
}

function difference(p:Point[],q:Point[]){
  const out:Point[][]=[]
  for(let i=0;i<q.length&&p.length;i++){
    const a=q[i],b=q[(i+1)%q.length],r=clip(p,a,b,-1)
    if(r.length)out.push(r)
    p=clip(p,a,b,1)
  }
  return out
}
function inside(p:Point,shape:Point[]){
  return p[1]===shape[0][1]&&shape.every((a,i)=>cross(a,shape[(i+1)%shape.length],p)>=-eps)
}

export function galleryCells(rooms:Gallery[],openings:Point[][]=[]){
  for(const q of openings)if(signed(q)<0)q.reverse()
  const cut=(p:Point)=>openings.some(q=>inside(p,q))
  const cells:Cell[]=[]
  // Draw axial gallery last, preserving the room height/ceiling detail
  // where halls meet. Subtract earlier coplanar floors once.
  function add(room:Gallery,polygon:Point[]){
    if(signed(polygon)<0)polygon.reverse()
    let cover=[polygon]
    for(const cell of cells)if(cell.polygon[0][1]===polygon[0][1])cover=cover.flatMap(p=>difference(p,cell.polygon))
    for(const q of openings)if(q[0][1]===polygon[0][1])cover=cover.flatMap(p=>difference(p,q))
    cells.push({room,polygon,cover})
  }
  for(const room of rooms){
    const {waypoints,half}=room
    for(let i=1;i<waypoints.length;i++){
      const [[a,b],[d,c]]=mitredSections(waypoints.slice(i-1,i+1),half)
      add(room,[a,b,c,d])
    }
    for(let i=0;i<waypoints.length;i++){
      const p=waypoints[i]
      const shared=rooms.some(r=>r!==room&&r.waypoints.some(q=>q.every((x,j)=>Math.abs(x-p[j])<.001)))
      if(!shared&&(i===0||i===waypoints.length-1))continue
      const ring:Point[]=Array.from({length:8},(_,k)=>{
        const angle=2*Math.PI*k/8
        return [p[0]+half*Math.cos(angle),p[1],p[2]+half*Math.sin(angle)]
      })
      if(room.id==='helmakujaEntrance'&&i===1){
        const [[l,r]]=mitredSections(waypoints.slice(0,2),half)
        add(room,clip(ring,l,r,Math.sign(cross(l,r,p))))
      }else add(room,ring)
    }
  }

  const shapes=[...cells.map(c=>c.polygon),...openings]
  function boundary(){
    const out:{room:Gallery;a:Point;b:Point}[]=[],seen=new Set<string>()
    for(const {room,polygon} of cells)for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length]
      const len=Math.hypot(b[0]-a[0],b[2]-a[2]), cuts=[0,1]
      // Split at all same-level intersections before testing outside.
      for(const q of shapes)if(q!==polygon&&a[1]===q[0][1])for(let j=0;j<q.length;j++){
        const u=q[j],v=q[(j+1)%q.length]
        const d=cross(u,v,a),e=cross(u,v,b)
        if(Math.abs(e-d)>eps){
          const t=d/(d-e)
          if(t>eps&&t<1-eps){
            const p=mix(a,b,t)
            if((p[0]-u[0])*(p[0]-v[0])+(p[2]-u[2])*(p[2]-v[2])<=eps)cuts.push(t)
          }
        }
      }
      cuts.sort((x,y)=>x-y)
      for(let j=1;j<cuts.length;j++){
        const t=cuts[j-1],u=cuts[j]
        if((u-t)*len<.003)continue
        const p=mix(a,b,(t+u)*.5)
        if(cut(p))continue
        p[0]+=(b[2]-a[2])*.007/len
        p[2]-=(b[0]-a[0])*.007/len
        if(cells.some(c=>inside(p,c.polygon)))continue
        const l=mix(a,b,t),r=mix(a,b,u), key=[...l,...r].map(x=>Math.round(x*1000)).join('/')
        if(!seen.has(key)){out.push({room,a:l,b:r});seen.add(key)}
      }
    }
    return out
  }
  return {cells,boundary:boundary(),cut,walkable:(p:Point)=>!cut(p)&&cells.some(c=>inside(p,c.polygon))}
}
