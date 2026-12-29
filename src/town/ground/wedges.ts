import {Mesh,Sphere,Vector3,type BufferGeometry,type Frustum,type FrustumArray,type Material} from 'three'

/** What lies far off all around the eye is cut like a cake. Only the pieces in view are drawn. */
export const WEDGES=16
export const wedgeOf=(x:number,z:number)=>Math.floor((Math.atan2(z,x)/(2*Math.PI)+1)*WEDGES)%WEDGES
/** Lowest and highest place of anything far off. Generous, as this only decides what is out of view. */
const LOW=-30,HIGH=320

/** The shader places these shapes around the eye, so their numbers do not say where they are.
 * Whatever hides or sorts by the size of a shape has to take them for everywhere. */
export function everywhere<G extends BufferGeometry>(shape:G){
  shape.boundingSphere=new Sphere(undefined,1e5)
  return shape
}

export class Wedge<G extends BufferGeometry=BufferGeometry> extends Mesh<G,Material>{
  private near=Infinity
  private far=0
  private left=0
  private right=0
  private x=0
  private z=0
  private readonly corner=new Vector3()
  /** `margin` in metres is how far its shader may move something. */
  constructor(geometry:G,material:Material,private readonly number:number,private readonly margin:number){
    super(geometry,material)
    this.visible=false
  }
  /** Forget its size. Follow with `hold` for each of its places. */
  forget(){
    this.near=Infinity
    this.far=this.left=this.right=0
    this.visible=false
  }
  /** Make room for a place, seen from the middle. */
  hold(x:number,z:number){
    const r=Math.hypot(x,z),turn=Math.atan2(z,x)-(this.number+.5)/WEDGES*2*Math.PI,off=turn-Math.round(turn/(2*Math.PI))*2*Math.PI
    this.near=Math.min(this.near,r)
    this.far=Math.max(this.far,r)
    this.left=Math.min(this.left,off)
    this.right=Math.max(this.right,off)
    this.visible=true
  }
  centre(x:number,z:number){
    this.x=x
    this.z=z
  }
  /** Out of view when all its corners lie behind one side of the view. */
  override intersectsFrustum(frustum:Frustum|FrustumArray){
    if(!('planes' in frustum))return true
    const {near,far,left,right,corner}=this,middle=(this.number+.5)/WEDGES*2*Math.PI,long=far/Math.cos((right-left)/2)
    return frustum.planes.every(plane=>{
      for(const side of [left,right])for(const r of [near,long])for(const y of [LOW,HIGH]){
        const turn=middle+side
        if(plane.distanceToPoint(corner.set(this.x+Math.cos(turn)*r,y,this.z+Math.sin(turn)*r))>=-this.margin)return true
      }
      return false
    })
  }
}
