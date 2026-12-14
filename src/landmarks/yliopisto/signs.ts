import * as T from 'three'
import {D,point} from '../../core/vuorikatu.js'

export function campusSigns(group:T.Group,lit:T.MeshBasicMaterial[],textures:T.Texture[]){
  function paint(w:number,h:number,draw:(g:CanvasRenderingContext2D,w:number,h:number)=>void){
    const cv=document.createElement('canvas')
    cv.width=1024;cv.height=Math.round(1024*h/w)
    const g=cv.getContext('2d')
    if(!g)throw Error('Missing canvas for the Vuorikatu signs')
    draw(g,cv.width,cv.height)
    const map=new T.CanvasTexture(cv)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;textures.push(map)
    return map
  }
  function panel(u:number,v:number,y:number,w:number,h:number,angle:number,map:T.CanvasTexture){
    const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide})
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat)
    mesh.position.set(...point(u,y,v));mesh.rotation.y=Math.PI+angle+.05
    group.add(mesh);lit.push(mat)
  }
  const entrance=paint(5.22,.61,(g,w,h)=>{
    g.fillStyle='#e33018';g.fillRect(0,0,w,h)
    g.fillStyle='#ecf0ea';g.fillRect(0,h*.59,w,h*.41)
    g.fillStyle='#1456a1';g.fillRect(0,h*.59,85,h*.41);g.fillRect(w-60,h*.59,60,h*.41)
    g.fillStyle='white';g.font='bold 45px sans-serif';g.fillText('M  Helsingin yliopisto    Helsingfors universitet',17,51,w-34)
    g.font='bold 36px sans-serif';g.fillText('A',w-44,h-11);g.fillText('↕',30,h-10)
  })
  panel(0,4.63,D+2.855,5.22,.61,0,entrance)
  // All four sides of the cube use identical full-resolution artwork.
  const metro=paint(1.12,1.38,(g,w,h)=>{
    g.fillStyle='#ff3b0a';g.fillRect(0,0,w,h)
    g.fillStyle='white';g.font='900 1100px sans-serif';g.textAlign='center';g.fillText('M',w/2,1010,900)
  })
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2
    panel(-1.6-.564*Math.sin(a),-2.55-.564*Math.cos(a),D+5.11,1.12,1.38,a,metro)
  }
}
