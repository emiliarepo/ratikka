import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {xyz,type Batch,type LinePose} from '../view/mesh.js'

export function platformBoard(root:Group,m:Batch,p:LinePose,r:number,h:number,s:number,track:string,name:string,sv:string){
  const board=document.createElement('canvas')
  board.width=768
  board.height=192
  const c=board.getContext('2d')!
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
  const map=new CanvasTexture(board)
  map.colorSpace=SRGBColorSpace
  const panel=new PlaneGeometry(2.64,.66),material=new MeshBasicMaterial({map})
  m.axis(p,r,h,s,2.68,.7,.1,0x29354a)
  for(const side of [-1,1]){
    const face=new Mesh(panel,material)
    face.position.set(...xyz(p,r,h,s+side*.052))
    face.rotation.y=Math.atan2(side*p.tx,side*p.tz)
    if(side===1)face.userData.dispose=()=>{panel.dispose();material.dispose();map.dispose()}
    root.add(face)
  }
}
