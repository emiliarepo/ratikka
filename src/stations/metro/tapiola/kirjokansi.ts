import type {Group} from 'three'
import type {Tile} from '../../../town/ground/spatial.js'
import {Fabric} from '../../../town/landmarks/civic/fabric.js'
import {paint,type Point} from '../../../render/mesh.js'

// Geometry20's eight retail roof faces in tile-local centimetres. Street cuts
// below the deck can change independently of this fit.
function fits(tile:Tile){
  if(tile.key!=='-41_-4')return false
  const mall=tile.buildings.find(b=>b.id==='bw542372266')
  if(!mall)return false
  const faces=mall.renderTri??mall.tri
  let hash=2166136261
  for(let i=0;i<faces.length;i+=9){
    if(faces[i+1]!==2660||faces[i+4]!==2660||faces[i+7]!==2660)continue
    for(let j=i;j<i+9;j++)hash=Math.imul(hash^faces[j],16777619)
  }
  return hash===0x17a2060f
}

type Court=readonly [west:number,east:number,north:number,south:number]

// Metres from the NW corner along the podium. The western tower belongs
// to -42_-4, but its entire 37 x 41 m corner stays clear in this tile.
const paving:Court[]=[
  [7,52,7,18],[41,52,18,45],[7,70,45,54],[70,94,45,54],[81,94,8,45],
  [57,70,37,45],[7,29,54,87],[57,70,54,87],[70,111,54,60],
]
const beds:Court[]=[
  [19,51,8,13],[44,51,16,36],[13,28,46,51],[13,23,51,82],
  [23,28,64,82],[58,69,38,53],[58,69,81,86],[89,93,12,43],
]

function crown(m:Fabric,x:number,y:number,z:number,r:number,h:number,color:number){
  const ring:Point[]=[]
  for(let j=0;j<7;j++){
    const a=j*2*Math.PI/7+x
    ring.push([x+r*Math.cos(a),y+h*(j%2?.4:.57),z+r*Math.sin(a)])
  }
  const shoulder=([u,,v]:Point):Point=>[x+(u-x)*.72,y+h*.84,z+(v-z)*.72]
  for(const [j,a] of ring.entries()){
    const b=ring[(j+1)%ring.length]
    if(h>2){
      const c=shoulder(a),d=shoulder(b)
      m.quad(a,c,d,b,color)
      m.triangle(c,[x+.2*r,y+h,z],d,color)
    }else m.triangle(a,[x+.2*r,y+h,z],b,color)
    m.triangle(a,b,[x,y,z],color)
  }
}

export function ainoaGarden(tile:Tile,group:Group):()=>void{
  if(!fits(tile))return ()=>{}
  const m=new Fabric()
  for(const [l,r,n,s] of paving){
    const along=s-n>r-l
    const end=along?s:r
    const at=(u:number,v:number,h=.14):Point=>along?[v,h,u]:[u,h,v]
    const a=along?l:n,b=along?r:s,start=along?n:l
    for(const v of [a,b])m.quad(at(start,v,0),at(end,v,0),at(end,v),at(start,v),0x92897b)
    for(const u of [start,end])m.quad(at(u,a,0),at(u,b,0),at(u,b),at(u,a),0x92897b)
    for(let i=start;i<end;i+=4){
      const j=Math.min(i+4,end),band=Math.min(i+.22,j)
      m.quad(at(i,a),at(i,b),at(band,b),at(band,a),0xa69e90)
      m.quad(at(band,a),at(band,b),at(j,b),at(j,a),0xc4bbaa)
    }
  }
  for(const [l,r,n,s] of beds){
    m.block(l,r,n,s,.12,.48,0x948878)
    m.block(l+.24,r-.24,n+.24,s-.24,.44,.55,0x819451)
    const along=s-n>r-l
    for(let i=2;i<(along?s-n:r-l)-1;i+=2.5){
      const offset=1.75+.25*Math.sin(i)
      crown(m,l+(along?offset:i),.36,n+(along?i:offset),1.14+.24*Math.cos(i),1.1+.36*Math.sin(i+l),
        [0x53713a,0x709247,0x8e9845,0x496847][Math.floor(i)%4])
    }
  }
  for(const [x,z,h] of [[48,21,3.8],[48,29,4.6],[19,57,4],[19,72,5],[25,77,3.6],[63,48,5],[66,45,4.1]]){
    m.post([x,.53,z],.13,2.1,0x6a5942,.08,5)
    crown(m,x,1.65,z,2.15,h-1,0x446636)
    crown(m,x-.54,2.2,z+.34,1.66,h-.94,0x678743)
  }
  // Timber seats along the raised borders.
  for(const [x,z] of [[28,48],[23,58],[51,26],[69,43],[69,49],[88.46,27]]){
    m.block(x,x+.54,z-1.6,z+1.6,.12,.51,0x51483e)
    m.block(x-.06,x+.61,z-1.7,z+1.7,.49,.61,0xaf8052)
  }
  const material=paint()
  const mesh=m.add(group,material,'AINOA · Kirjokansi',true)
  mesh?.geometry.rotateY(.269).translate(-7912.02,26.6,-643.64)
  return ()=>{
    mesh?.removeFromParent()
    mesh?.userData.dispose()
    material.dispose()
  }
}
