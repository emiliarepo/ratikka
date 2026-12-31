import * as T from 'three'
import {onMains} from '../../../render/dress.js'

// One small atlas of typeset lettering, no external artwork or fonts.
export function signage(group:T.Group){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=256
  const pen=canvas.getContext('2d')
  if(!pen)throw Error('Missing canvas for Olympia lettering')
  const word=(label:string,x:number,y:number,width:number,size:number,color='#fff9eb')=>{
    pen.font='900 '+size+'px Arial, sans-serif'
    pen.fillStyle=color
    pen.save()
    pen.translate(x,y)
    pen.scale(width/pen.measureText(label).width,1)
    pen.shadowColor='#172b46'
    pen.shadowOffsetX=1;pen.shadowOffsetY=3;pen.shadowBlur=1
    pen.fillText(label,0,0)
    pen.restore()
  }
  word('OLYMPIA',10,86,533,104)
  word('TERMINAALI',568,44,441,47)
  word('TERMINALEN',568,86,441,47)
  word('PORT OF HELSINKI',9,161,475,55,'#8bd6ef')
  word('BISTRO O',542,161,452,56,'#ffdea4')
  word('P',17,236,36,54)
  word('3,4 m',83,237,137,48,'#292d37')
  word('TALLINK SILJA',295,235,405,45,'#79b9fa')
  word('SISÄÄN   •   IN',751,232,259,34,'#ffffff')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mat=onMains(new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide}))
  mat.forceSinglePass=true
  const xyz:number[]=[],uv:number[]=[],idx:number[]=[]
  function sign(x:number,y:number,z:number,w:number,h:number,l:number,t:number,r:number,b:number,turn=0){
    const j=xyz.length/3,dx=w*Math.cos(turn)/2,dz=w*Math.sin(turn)/2
    xyz.push(x-dx,y,z-dz,x+dx,y,z+dz,x+dx,y+h,z+dz,x-dx,y+h,z-dz)
    uv.push(l/1024,1-b/256,r/1024,1-b/256,r/1024,1-t/256,l/1024,1-t/256)
    idx.push(j,j+1,j+2,j,j+2,j+3)
  }
  sign(40.34,12.53,9.47,10.84,1.028,0,0,1024,98)
  for(const side of [-1,1]){
    const x=side<0?-.75:81.25,turn=-side*Math.PI/2
    sign(x,14.24,-15.08,6.32,.68,0,0,1024,98,turn)
    sign(x,15.12,-13.91,3.8,.63,0,103,498,178,turn)
  }
  sign(73.94,12.12,.54,4.25,.78,522,103,1013,178)
  sign(10.02,11.62,-6.27,5.71,.89,278,187,733,251,Math.PI/2)
  sign(55.76,11.66,20.13,.97,.45,74,187,229,253)
  for(const x of [-36,12,30])sign(x,10.45,7.24,.282,.37,3,187,67,252)
  for(const x of [36.53,39.10,41.68,44.25])sign(x,10.816,3.151,.96,.222,737,193,1020,246)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(idx)
  const mesh=new T.Mesh(geo,mat)
  mesh.name='OLYMPIA · Terminaali / Terminalen'
  group.add(mesh)
  return {mesh,dispose(){map.dispose();mat.dispose();geo.dispose()}}
}
