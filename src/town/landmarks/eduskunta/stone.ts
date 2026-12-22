import {ShapeUtils,Vector2} from 'three'
import {Batch,type Point} from '../../../render/mesh.js'

export const rose=0xc4aea6,light=0xd9c9bf,shade=0xa79087,metal=0x464140
const blocks=[0xc0aaa2,0xc4aea5,0xc5b0a9,0xc1ada7,0xc9b4ab,0xc3aca3]
export type Plan=[u:number,v:number]
export function rect(a:number,b:number,l:number,r:number):Plan[]{
  return [[a,l],[b,l],[b,r],[a,r]]
}

export function triangle(m:Batch,a:Point,b:Point,c:Point,color:number){
  const i=m.p.length/3
  m.vertex(a,color);m.vertex(b,color);m.vertex(c,color)
  m.i.push(i,i+1,i+2)
}

// Omit the contact face when a moulding sits flush against a wall or another course.
export function block(m:Batch,x:number,width:number,base:number,top:number,back:number,front:number,
  color:number,...hidden:('base'|'top'|'back')[]){
  const l=x-width/2,r=x+width/2
  panel(m,x,width,base,top,front,color)
  if(!hidden.includes('back'))panel(m,x,width,base,top,back,color)
  for(const u of [l,r])m.quad([u,base,back],[u,base,front],[u,top,front],[u,top,back],color)
  if(!hidden.includes('base'))m.quad([l,base,back],[r,base,back],[r,base,front],[l,base,front],color)
  if(!hidden.includes('top'))m.quad([l,top,back],[l,top,front],[r,top,front],[r,top,back],color)
}

export function panel(m:Batch,x:number,width:number,base:number,top:number,z:number,color:number){
  const l=x-width/2,r=x+width/2
  m.quad([l,base,z],[r,base,z],[r,top,z],[l,top,z],color)
}

// A single skin per wall, with real open light wells through the roofs.
export function storey(m:Batch,outline:Plan[],courts:Plan[][],base:number,top:number,wall:number,roof:number){
  const paths=[outline,...courts].map(row=>row.map(([u,v])=>new Vector2(u,v)))
  for(const [j,row] of paths.entries())for(let i=0;i<row.length;i++){
    const a=row[i],b=row[(i+1)%row.length]
    m.quad([a.x,base,a.y],[b.x,base,b.y],[b.x,top,b.y],[a.x,top,a.y],j?shade:wall)
  }
  const vertices:Point[]=paths.flat().map(p=>[p.x,top,p.y])
  for(const [a,b,c] of ShapeUtils.triangulateShape(paths[0],paths.slice(1)))
    triangle(m,vertices[a],vertices[c],vertices[b],roof)
}

// Staggered Kalvola courses. Adjacent stones share an edge instead of
// drawing a second wall and hundreds of nearly coplanar joint decals.
export function courses(m:Batch,l:number,r:number,base:number,top:number,z:number,detail:boolean){
  if(!detail)return panel(m,(l+r)/2,r-l,base,top,z,rose)
  const rows=Math.round((top-base)/.55),pitch=(top-base)/rows
  for(let i=0;i<rows;i++){
    const y=base+i*pitch
    let x=l
    for(let j=0;x<r;j++){
      const n=(j*31+i*19+i*j*7)%29
      const end=Math.min(r,x+(!j&&i%2 ? .82 : 1.13+.042*n))
      panel(m,(end+x)/2,end-x,y,y+pitch,z,blocks[n%blocks.length])
      x=end
    }
  }
}

export function arch(m:Batch,x:number,y:number,z:number,r:number,outer:number,depth:number,n:number){
  const at=(i:number,d:number,v:number):Point=>[x+d*Math.cos(i*Math.PI/n),y+d*Math.sin(i*Math.PI/n),v]
  for(let i=0;i<n;i++){
    const a=at(i,r,z),b=at(i+1,r,z)
    triangle(m,[x,y,z],a,b,0x353537)
    m.quad(a,b,at(i+1,r,z+depth),at(i,r,z+depth),shade)
    m.quad(at(i,r,z+depth),at(i+1,r,z+depth),at(i+1,outer,z+depth),at(i,outer,z+depth),rose)
  }
}
