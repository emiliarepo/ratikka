import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {StationBatch} from './station-batch.js'
import {xyz,type Batch,type LinePose} from '../../render/mesh.js'

// Both sides share a texture. Allocate its full canvas only when a face is drawn.
export function boardMaterial(width:number,height:number,draw:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  const material=new MeshBasicMaterial({map})
  material.onBeforeRender=()=>{
    canvas.width=width
    canvas.height=height
    draw(canvas.getContext('2d')!)
    map.needsUpdate=true
    material.onBeforeRender=MeshBasicMaterial.prototype.onBeforeRender
  }
  return material
}

export function platformBoard(root:Group,m:Batch,p:LinePose,r:number,h:number,s:number,track:string,name:string,sv:string){
  const material=boardMaterial(768,192,c=>{
    c.fillStyle='#112861'
    c.fillRect(0,0,768,192)
    c.fillStyle='white'
    c.font='bold 132px Arial'
    c.fillText(track,32,144,122)
    c.fillRect(172,18,4,156)
    c.font='bold 85px Arial'
    c.fillText(name,202,86,544)
    c.font='65px Arial'
    c.fillText(sv,202,164,544)
  })
  if(m instanceof StationBatch)m.names.push(xyz(p,r,h,s))
  const panel=new PlaneGeometry(2.64,.66)
  m.axis(p,r,h,s,2.68,.7,.1,0x29354a)
  for(const side of [-1,1]){
    const face=new Mesh(panel,material)
    face.position.set(...xyz(p,r,h,s+side*.052))
    face.rotation.y=Math.atan2(side*p.tx,side*p.tz)
    if(side===1)face.userData.dispose=()=>{panel.dispose();material.dispose();material.map?.dispose()}
    root.add(face)
  }
}
