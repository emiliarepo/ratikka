import {Group,Mesh,MeshBasicMaterial,PlaneGeometry} from 'three'
import {batchArtwork} from './finishes.js'
import {bindArtwork,type Batch,type Point} from './frame.js'
import {signSymbol} from './wayfinding.js'

/** Freestanding red M beside a western street door. It reads along z, from both sides. */
export function metroPylon(group:Group,mesh:Batch,[x,y,z]:Point){
  mesh.box(x,y-.6,z,.13,5,.13,0x9da1a3)
  mesh.box(x,y+3.5,z,.86,1.12,.24,0xd5141c)
  if(typeof document==='undefined')return ()=>{}
  const map=batchArtwork(128,166,c=>{
    c.fillStyle='#e3171f'
    c.fillRect(0,0,128,166)
    signSymbol(c,'M',8,20,112)
  })
  const plate=new PlaneGeometry(.84,1.09),ink=new MeshBasicMaterial({map})
  const faces=[-1,1].map(s=>{
    const face=new Mesh(plate,ink)
    bindArtwork(face,map)
    face.position.set(x,y+4.06,z+s*.126)
    face.rotation.y=s>0?0:Math.PI
    group.add(face)
    return face
  })
  return ()=>{
    for(const face of faces)face.removeFromParent()
    plate.dispose()
    ink.dispose()
    map.dispose()
  }
}
