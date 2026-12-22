import {BufferGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshLambertMaterial,Texture} from 'three'
import type {Tile} from '../../../town/ground/spatial.js'
import {paint} from '../../parts/platforms/finishes.js'

const ventilation='bw713931445'
const service='bw1234020175'
export const squareShells=new Set([ventilation,service])

// One atlas for the louvred enclosure and the lower return facing the square.
// The coloured courses are an original simplified motif, not a photo texture.
function cladding(){
  if(typeof document==='undefined')return new Texture()
  return paint(1024,512,c=>{
    c.fillStyle='#dedede';c.fillRect(0,0,1024,512)
    c.fillStyle='#afb5b8';c.fillRect(0,0,1024,12)
    c.fillStyle='#858a8c';c.fillRect(0,234,1024,22)
    const colours=['#505d96','#b16878','#cb835d','#d5aa45']
    for(let i=0;i<4;i++){
      c.fillStyle=colours[i]
      for(let j=0;j<5;j++){
        c.fillRect(0,45+i*41+j*5,1024,1.8)
        c.fillRect(387+i*169+j*7,12,2,222)
      }
    }
    for(const [x,y,w,h] of [[22,21,132,161],[165,21,184,161],[520,54,201,128],[731,38,77,144]]){
      c.fillStyle='#272e33';c.fillRect(x,y,w,h)
      c.fillStyle='#50565a'
      for(let v=y+4;v<y+h-2;v+=5)c.fillRect(x+3,v,w-6,2)
      c.fillStyle='#717578'
      for(let u=x+46;u<x+w-4;u+=46)c.fillRect(u,y,3,h)
      c.fillRect(x,y+h*.51,w,4)
    }
    c.fillStyle='#b9bdbb';c.fillRect(0,256,1024,256)
    c.fillStyle='#838b8d';c.fillRect(0,268,1024,6)
    for(let i=0;i<1024;i+=64)c.fillRect(i,276,2,216)
    c.fillStyle='#626b70';c.fillRect(0,488,1024,24)
  })
}

// Project onto the original axes, so a doorway cut cannot restart the pattern.
export function squareFront(tile:Tile,group:Group){
  const vertices:number[]=[],uv:number[]=[]
  for(const b of tile.buildings){
    if(!squareShells.has(b.id))continue
    const [a,d,e]=b.rings[0][0]
    const long=b.id===ventilation?d:e,origin=b.id===ventilation?a:d
    const dx=long[0]-origin[0],dz=long[1]-origin[1],length2=dx*dx+dz*dz
    const tri=b.renderTri??b.tri
    const base=Number(b.base),height=Number(b.top)-base
    for(let i=0;i<tri.length;i+=9){
      const flat=tri[i+1]===tri[i+4]&&tri[i+1]===tri[i+7]
      // The opposite wall is slightly skewed in the measured footprint.
      // Compare along-wall and across-wall distances on the longer edge.
      const ax=tri[i+3]-tri[i],az=tri[i+5]-tri[i+2]
      const bx=tri[i+6]-tri[i],bz=tri[i+8]-tri[i+2]
      const [x0,z0]=ax*ax+az*az>bx*bx+bz*bz?[ax,az]:[bx,bz]
      const side=Math.abs(x0*dz-z0*dx)>Math.abs(x0*dx+z0*dz)
      for(let j=i;j<i+9;j+=3){
        const x=tile.x+96+tri[j]*.01,y=tri[j+1]*.01,z=tile.z+96+tri[j+2]*.01
        vertices.push(x,y,z)
        if(flat){uv.push(.5,.02);continue}
        const u=((x-origin[0])*dx+(z-origin[1])*dz)/length2
        const rise=Math.max(0,Math.min(1,(y-base)/height))
        uv.push(side?.56:.005+.99*u,(b.id===ventilation&&!side?.5:0)+.006+.488*rise)
      }
    }
  }
  if(!vertices.length)return
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  const map=cladding(),material=new MeshLambertMaterial({map,side:DoubleSide})
  const mesh=new Mesh(g,material)
  mesh.name='Merituulentori · ventilation enclosure and service wing'
  mesh.receiveShadow=true
  group.add(mesh)
  return ()=>{mesh.removeFromParent();g.dispose();material.dispose();map.dispose()}
}
