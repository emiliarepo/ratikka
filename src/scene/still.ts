import {Quaternion,Vector3,type PerspectiveCamera} from 'three'
import type {RealLight} from '../render/real/index.js'

/** Metres, and a share of a turn, that an eye may still drift while it comes to rest. */
const NEAR=.002,ALIKE=1-1e-7
/** Pictures without a move before the light is followed. */
const QUIET=4

/** Holds a street still while the card follows its light, and lets it go when the eye, the lens, the sky or the window changes. */
export class Still{
  private readonly place=new Vector3()
  private readonly turn=new Quaternion()
  private fov=0
  private told=''
  private quiet=0
  private light?:RealLight
  /** `make` gathers the light and `other` tells everything but the eye that a picture depends on. */
  constructor(private readonly camera:PerspectiveCamera,private readonly make:()=>RealLight,private readonly other:()=>string,private readonly failed:(error:unknown)=>void){}
  private same(){
    const {camera}=this
    return this.told===this.other()&&camera.fov===this.fov&&camera.position.distanceTo(this.place)<NEAR&&Math.abs(camera.quaternion.dot(this.turn))>ALIKE
  }
  private note(){
    this.place.copy(this.camera.position)
    this.turn.copy(this.camera.quaternion)
    this.fov=this.camera.fov
    this.told=this.other()
  }
  /** Whether light is followed now. */
  get on(){return !!this.light}
  /** What is being followed, for checks. */
  get now(){return this.light}
  /** After a picture of the game: begins once nothing has moved for a moment. */
  rest(busy:boolean){
    if(this.light)return
    this.quiet=!busy&&this.same()?this.quiet+1:0
    this.note()
    if(this.quiet<QUIET)return
    const light=this.light=this.make()
    light.start().catch((error:unknown)=>{
      if(this.light===light)this.failed(error)
    })
  }
  /** Puts the light on the screen. False if the eye has moved on, or if there is nothing to show yet. */
  frame():'moved'|'waits'|'drawn'{
    const {camera,light}=this
    if(!light||!this.same())return 'moved'
    // The last hair of a move would blur the picture.
    camera.position.copy(this.place)
    camera.quaternion.copy(this.turn)
    camera.updateMatrixWorld(true)
    return light.frame()?'drawn':'waits'
  }
  dispose(){
    this.light?.dispose()
    this.light=undefined
  }
}
