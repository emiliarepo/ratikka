import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {group,xyz,type Batch,type LinePose} from '../view/mesh.js'

export function islandSigns(name:string,sv:string,root:Group,m:Batch){
  const signs=group(name)
  root.add(signs)
  const panel=new PlaneGeometry(3.55,.76)
  const labels=[1,2].map(track=>{
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=220
    const c=canvas.getContext('2d')!
    c.fillStyle='#122963'
    c.fillRect(0,0,1024,220)
    c.fillStyle='white'
    c.font='bold 158px Arial'
    c.fillText(String(track),52,167)
    c.fillRect(190,22,4,176)
    c.font='bold 98px Arial'
    c.fillText(name,228,name===sv?145:98,770)
    if(name!==sv){
      c.font='74px Arial'
      c.fillText(sv,228,185,770)
    }
    const map=new CanvasTexture(canvas)
    map.colorSpace=SRGBColorSpace
    return new MeshBasicMaterial({map})
  })
  signs.userData.dispose=()=>{
    for(const label of labels){label.map?.dispose();label.dispose()}
    panel.dispose()
    signs.clear()
  }
  return (p:LinePose,height:number)=>{
    for(const side of [-1,1]){
      const r=side*2.35
      m.axis(p,r,3.54,0,.13,.82,3.62,0x353942)
      for(const s of [-1.4,1.4])m.beam(xyz(p,r,3.93,s),xyz(p,r,height,s),.046,.046,0x474853)
      const face=new Mesh(panel,labels[side<0?0:1])
      face.position.set(...xyz(p,r+side*.07,3.54))
      face.rotation.y=Math.atan2(-side*p.tz,side*p.tx)
      signs.add(face)
    }
  }
}
