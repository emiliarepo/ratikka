import {Mesh,MeshBasicMaterial,type Group} from 'three'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {stationName} from '../../parts/platforms/wayfinding.js'
import type {Station} from '../../parts/platforms/frame.js'
import type {Plan} from '../../parts/access/passage.js'
import {gleam,type Finish} from '../../parts/platforms/gleam.js'

export function liftReflection({fi,sv}:Station){
  return batchArtwork(768,576,c=>{
    c.fillStyle='#192832';c.fillRect(0,0,768,576)
    stationName(c,99,36,fi,sv,768)
    c.fillStyle='#fbfff9';c.fillRect(0,136,768,36)
    for(const mid of [192,576]){
      c.fillStyle='#b9ccdb';c.fillRect(mid-34,184,68,17)
      const gradient=c.createLinearGradient(0,208,0,576)
      gradient.addColorStop(0,'#bec6c4');gradient.addColorStop(.33,'#243544')
      gradient.addColorStop(.82,'#42575f');gradient.addColorStop(1,'#eaf6ff')
      c.fillStyle=gradient;c.fillRect(mid-121,208,242,368)
      for(let i=-2;i<=2;i++){
        c.fillStyle='#d2d7d4';c.fillRect(mid+55*i-7,211,14,355)
        c.fillStyle='#fffee8';c.fillRect(mid+55*i-7,211,4,355)
      }
    }
  })
}

/** Finish the surface that the group got last. */
export function reflectGrille(group:Group,axis:Plan,finish:Finish){
  const slab=group.children.at(-1)
  if(!(slab instanceof Mesh&&slab.material instanceof MeshBasicMaterial))throw Error('Missing ticket hall floor')
  gleam(slab.material,axis,finish)
}
