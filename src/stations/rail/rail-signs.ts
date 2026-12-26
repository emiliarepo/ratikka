import {boardMaterial} from './platform-boards.js'
import {Mesh,PlaneGeometry,type Group} from 'three'
import {group,xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'

/** Each face points to its own track, whether hung from the roof or fixed to opposite walls. */
export function trackSigns(root:Group,name:string,width:number,height:number,pixels:number,draw:(c:CanvasRenderingContext2D,track:number)=>void){
  const signs=group(name),panel=new PlaneGeometry(width,height)
  root.add(signs)
  const labels=[1,2].map(track=>boardMaterial(1024,pixels,c=>{
    c.fillStyle='#122963'
    c.fillRect(0,0,1024,pixels)
    c.fillStyle='white'
    c.font='bold 158px Arial'
    draw(c,track)
  }))
  signs.userData.dispose=()=>{
    for(const label of labels){label.map?.dispose();label.dispose()}
    panel.dispose()
    signs.clear()
  }
  return (side:number,position:Point,angle:number)=>{
    const face=new Mesh(panel,labels[side<0?0:1])
    face.position.set(...position)
    face.rotation.y=angle
    signs.add(face)
  }
}

export function islandSigns(name:string,sv:string,root:Group,m:Batch){
  const sign=trackSigns(root,name,3.55,.76,220,(c,track)=>{
    c.fillText(String(track),52,167)
    c.fillRect(190,22,4,176)
    c.font='bold 98px Arial'
    c.fillText(name,228,name===sv?145:98,770)
    if(name!==sv){
      c.font='74px Arial'
      c.fillText(sv,228,185,770)
    }
  })
  return (p:LinePose,height:number,centre=3.54)=>{
    for(const side of [-1,1]){
      const r=side*2.35
      m.axis(p,r,centre,0,.13,.82,3.62,0x353942)
      for(const s of [-1.4,1.4])m.beam(xyz(p,r,centre+.39,s),xyz(p,r,height,s),.046,.046,0x474853)
      sign(side,xyz(p,r+side*.07,centre),Math.atan2(-side*p.tz,side*p.tx))
    }
  }
}
