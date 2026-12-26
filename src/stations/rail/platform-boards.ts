import {Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {drawnPicture} from '../../render/drawn.js'
import {StationBatch} from './station-batch.js'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'

// Both sides share a picture, painted when a face is first drawn.
export function boardMaterial(width:number,height:number,draw:(c:CanvasRenderingContext2D)=>void){
  const map=drawnPicture(width,height,draw)
  map.colorSpace=SRGBColorSpace
  return new MeshBasicMaterial({map})
}

/** All copies of a double-sided sign on one platform share one panel and one painted face. */
export function platformSign(root:Group,width:number,height:number,material:MeshBasicMaterial){
  const panel=new PlaneGeometry(width,height)
  let first=true
  return (p:LinePose,r:number,h:number,s:number,offset:number)=>{
    for(const side of [-1,1]){
      const face=new Mesh(panel,material)
      face.position.set(...xyz(p,r,h,s+side*offset))
      face.rotation.y=Math.atan2(side*p.tx,side*p.tz)
      if(first)face.userData.dispose=()=>{panel.dispose();material.dispose();material.map?.dispose()}
      first=false
      root.add(face)
    }
  }
}

const directionPanels={
  wide:{width:4,height:.64,pixels:164,font:84,baseline:113,limit:975},
  compact:{width:3.04,height:.57,pixels:192,font:92,baseline:130,limit:955},
}

export function directionBoard(root:Group,center:Point,angle:number,label:string,size:keyof typeof directionPanels){
  const {width,height,pixels,font,baseline,limit}=directionPanels[size]
  const material=boardMaterial(1024,pixels,c=>{
    c.fillStyle='#132758'
    c.fillRect(0,0,1024,pixels)
    c.fillStyle='white'
    c.font=`bold ${font}px Arial`
    c.textAlign='center'
    c.fillText(label,512,baseline,limit)
  })
  const face=new Mesh(new PlaneGeometry(width,height),material)
  face.rotation.y=angle
  face.position.set(...center)
  face.userData.dispose=()=>{material.map?.dispose();face.geometry.dispose();material.dispose()}
  root.add(face)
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
  m.axis(p,r,h,s,2.68,.7,.1,0x29354a)
  platformSign(root,2.64,.66,material)(p,r,h,s,.052)
}
