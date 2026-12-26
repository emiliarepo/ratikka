import {MeshBasicMaterial} from 'three'
import {Batch,type Point} from './mesh.js'
import type {Lamp} from './optics/lamps.js'

/** Service tubes under a deck stay on even at noon. Keep the centre of each
 * luminous face and its pool together when the track curves. */
export class ServiceLights extends Batch {
  readonly lamps:Lamp[]=[]
  readonly bulbs=new MeshBasicMaterial({vertexColors:true,color:0xfff2d9})
  constructor(){
    super()
    this.bulbs.color.multiplyScalar(4)
  }
  tube(a:Point,b:Point,width:number,height:number){
    this.beam(a,b,width,height,0xffffff)
    // The light reaches the near rail four metres down and overlaps the next pool.
    this.lamps.push([(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,8,35,1,.95,.84])
  }
}
