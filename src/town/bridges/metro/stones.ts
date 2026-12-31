import {Float32BufferAttribute,type Material,type Object3D} from 'three'
import {abs,attribute,positionWorld,round,varying,vec3} from 'three/tsl'
import {raised,ink} from '../../../render/dress.js'
import {ballast} from '../../../render/gpu/ballast.js'
import {lampLit} from '../../../render/lamplight.js'
import {initialLevel} from '../../../render/levels.js'
import {Batch,type LinePose} from '../../../render/mesh.js'
import {rail,trackFace,type TrackSection} from './rail.js'

/** The tracks on the bridges and in the cutting between them. Ultra gives them a bed of broken stone in a mesh of its own. */
export class TrackBed {
  private readonly own=initialLevel.passes===3?new Batch():undefined
  private readonly faces:number[]=[]
  private readonly section:TrackSection={bed:this.faces,ties:this.faces}
  constructor(private readonly main:Batch,private readonly fine:Batch){}
  lay(a:LinePose,b:LinePose,sign:number,bed:'bridge'|'cut'|'bank',at:number,length:number){
    if(this.own)rail(this.own,this.own,a,b,sign,bed,at,length,this.section)
    else rail(this.main,this.fine,a,b,sign,bed,at,length)
  }
  add(root:Object3D,name:string){
    if(!this.own)return
    const material=stony(),mesh=this.own.add(root,material,name,true)
    if(!mesh)return
    mesh.geometry.setAttribute('trackSection',new Float32BufferAttribute(this.faces,2))
    const free=mesh.userData.dispose as ()=>void
    mesh.userData.dispose=()=>{free();material.dispose()}
    return mesh
  }
}

function stony():Material{
  const material=lampLit({vertexColors:false}),section=varying(attribute<'vec2'>('trackSection','vec2'))
  const face=round(section.y),bed=face.equal(trackFace.ballast),stones=ballast(positionWorld.xz,abs(section.x))
  material.colorNode=bed.select(stones.colour.mul(.8),face.equal(trackFace.sleeper).select(stones.sleeper.mul(.62),
    face.equal(trackFace.guard).select(ink.mul(vec3(.42,.27,.1)),ink)))
  material.roughnessNode=face.equal(trackFace.crown).select(.24,.95)
  material.normalNode=raised(stones.height.mul(bed.select(.022,0)))
  return material
}
