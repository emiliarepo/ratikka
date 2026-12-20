import type {Group} from 'three'
import {Batch,xyz,type Point,type LinePose} from '../view/mesh.js'
import {islandSigns} from './rail-signs.js'

export type AirportTunnel={tubes:Point[][],airport:Point[],aviapolis:Point[]}

function frames(points:Point[]){
  return points.map(([x,y,z],i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
    const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)
    return {x,y,z,tx:dx/len,tz:dz/len}
  })
}

function arch(p:LinePose,j:number,n:number,width:number,rise:number){
  const angle=Math.PI*j/n
  return xyz(p,width*Math.cos(angle),1.2+rise*Math.sin(angle))
}

function tube(points:Point[],structures:Batch[]){
  const poses=frames(points)
  let m=new Batch()
  for(let i=1;i<poses.length;i++){
    if(i%30===1){
      m=new Batch()
      structures.push(m)
    }
    const a=poses[i-1],b=poses[i]
    m.stripe(a,b,-4,4,-.46,0x353639)
    for(let j=0;j<12;j++){
      const colour=[0x302f2e,0x363537,0x3a393a,0x323234][(i+j*j)%4]
      m.quad(arch(a,j,12,4,6.1),arch(a,j+1,12,4,6.1),
        arch(b,j+1,12,4,6.1),arch(b,j,12,4,6.1),colour)
    }
    for(const side of [-1,1]){
      const r=side*4
      m.quad(xyz(a,r,-.46),xyz(b,r,-.46),xyz(b,r,1.2),xyz(a,r,1.2),0x47474a)
      m.stripe(a,b,side*2.7,r,.11,0x5c5b5c)
      m.beam(xyz(a,side*3.85,.85),xyz(b,side*3.85,.85),.08,.08,0x929190)
    }
    if(i%3===0)m.axis(a,3.8,1.85,0,.13,.14,1.3,0xfff6cf)
  }
}

// Join the two individual bores to the single vaulted room. Each half
// shares its outer edge with the hall and its inner edge with one tube.
function endWall(m:Batch,p:LinePose,rise:number,tracks:LinePose[]){
  for(const [index,t] of tracks.entries()){
    const side=index===0?-1:1
    const outer=(j:number)=>arch(p,12-side*j,24,13.5,rise)
    const inner=(j:number)=>arch(t,side<0?j:12-j,12,4,6.1)
    for(let j=0;j<12;j++)m.quad(outer(j),outer(j+1),inner(j+1),inner(j),0x38383c)
    const foot=xyz(p,0,-.47)
    m.quad(outer(0),inner(0),xyz(t,-side*4,-.46),foot,0x444448)
    m.quad(outer(12),inner(12),xyz(t,side*4,-.46),xyz(p,side*13.5,-.47),0x444448)
  }
}

function hall(points:Point[],airport:boolean,root:Group,structures:Batch[],bores:Point[][]){
  const m=new Batch()
  structures.push(m)
  const poses=frames(points)
  const sign=airport?islandSigns('Lentoasema','Flygplatsen',root,m):islandSigns('Aviapolis','Aviapolis',root,m)
  const width=13.5,rise=airport?10.3:13.9
  endWall(m,poses[0],rise,bores.slice(0,2).map(path=>frames(path).at(-1)!))
  endWall(m,poses.at(-1)!,rise,bores.slice(2).map(path=>frames(path)[0]))
  for(let i=1;i<poses.length;i++){
    const a=poses[i-1],b=poses[i]
    m.stripe(a,b,-width,width,-.47,0x4c4947)
    for(let j=0;j<24;j++){
      const pale=j>=9&&j<15
      const shade=pale?0xd9d9d3:[0x47474c,0x515158,0x5e5e61,0x52545a][(j*j+i)%4]
      const v=arch(a,j,24,width,rise),w=arch(a,j+1,24,width,rise)
      m.quad(v,w,arch(b,j+1,24,width,rise),arch(b,j,24,width,rise),shade)
      m.beam(v,w,.095,.1,pale?0xb7b9b9:0x88898b)
      if(j%3===0)m.beam(v,arch(b,j,24,width,rise),.07,.08,0xb4b6b5)
    }
    for(const side of [-1,1]){
      const edge=side*width
      m.quad(xyz(a,edge,-.47),xyz(a,edge,1.2),xyz(b,edge,1.2),xyz(b,edge,-.47),0x595858)
      m.stripe(a,b,edge,edge-side*1.35,.18,0xa7a6a4)
      m.beam(xyz(a,edge-side*.42,1.42),xyz(b,edge-side*.42,1.42),.2,.35,0xc0c0bc)
      m.beam(xyz(a,side*3.7,5.3),xyz(b,side*3.7,5.3),.2,.22,0x414044)
      m.beam(xyz(a,side*3.7,5.17,.23),xyz(b,side*3.7,5.17,-.23),.24,.09,0xffffee)
      m.beam(xyz(a,side*3.7,5.38),xyz(a,side*3.7,rise+.9),.055,.055,0x616163)
    }
    if(i%5===3)sign(a,rise+1)
  }
}

export function airportTunnel(data:AirportTunnel,root:Group,structures:Batch[]){
  for(const path of data.tubes)tube(path,structures)
  hall(data.aviapolis,false,root,structures,data.tubes.slice(0,4))
  hall(data.airport,true,root,structures,data.tubes.slice(2))
  const portals=[data.tubes[0],data.tubes[1],data.tubes[4].slice().reverse(),data.tubes[5].slice().reverse()]
  const mouths=portals.map(p=>frames(p)[0])
  return (east?:number,south?:number,size=0)=>{
    let code=''
    for(const {x,y,z,tx,tz} of mouths){
      if(east!==undefined&&south!==undefined&&
        (east>x+35||east+size<x-35||south>z+35||south+size<z-35))continue
      code+=`{vec2 rel=worldPos.xz-vec2(${x.toFixed(3)},${z.toFixed(3)}),axis=vec2(${tx.toFixed(6)},${tz.toFixed(6)});
        float s=dot(rel,axis),r=abs(dot(rel,vec2(-axis.y,axis.x)));
        if(s> -5.0 && s<30.0 && r<4.05 && worldPos.y<${(y+7.3).toFixed(3)})discard;}`
    }
    return code
  }
}
