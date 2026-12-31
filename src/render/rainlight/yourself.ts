import * as T from 'three'
import type {Node} from 'three/webgpu'
import {If,abs,dot,float,log2,max,min,mix,select,smoothstep,vec2,vec3} from 'three/tsl'
import {number,pair,triple} from '../gpu/nodes.js'
import {Pass,pick,pictureNode,place,scenePicture} from '../gpu/passes.js'
import type {Display} from '../gpu/display.js'
import {SHADE} from '../shadows.js'
import {PLOT} from '../water/seen.js'
import {LAST,LONG,around,sheet,smooth} from './around.js'

type V3=Node<'vec3'>
/** Texels of the picture of whoever plays, and its upper left corner in the sheet of the mirrors: to the right of the last picture, below the waves. */
export const TALL=512,CORNER=[LONG,LAST+PLOT] as const
const WIDE=256
/** Metres that it holds, up from a little below the soles, and metres to a pane within which it is seen. */
const HIGH=2.1,BELOW=.05,REACH=9
/** Metres to the camera. From there a body has the proportions that it has in a pane one step away. */
const AWAY=3.4
/** Where the soles are, the level way from the body to the pane, and whether there is a picture. */
const soles=triple(),way=pair(0,1),live=number()

/** Where a ray from a mirror at `p` along `r` meets the picture of a body that stands at `feet` and is seen from `side`: the texel, counted from
 * the upper left, and the metres on the way. Below 0 it never does. */
export function onYou(p:V3,r:V3,feet:V3,side:Node<'vec2'>){
  const lead=dot(r.xz,side).negate(),t=select(lead.greaterThan(.15),dot(p.xz.sub(feet.xz),side).div(max(lead,.15)),-1),q=p.add(r.mul(t)).sub(feet)
  return vec3(dot(q.xz,vec2(side.y,side.x.negate())).mul(TALL/HIGH).add(WIDE/2),float(TALL).sub(q.y.add(BELOW).mul(TALL/HIGH)),t)
}

/** What a mirror at `p` shows along `r`, with whoever plays in front of it. No picture of the eye and none around it holds them, as the eye is in
 * their head. So they stand there as an upright picture, taken from the side of the pane. `texel` is how wide a pixel is at one metre. */
export function withYou(image:Node<'vec3'>,p:V3,r:V3,far:Node<'float'>,texel:Node<'float'>){
  const seenAt=onYou(p,r,soles,way).toVar(),out=image.toVar()
  If(live.greaterThan(0).and(far.lessThan(REACH)).and(seenAt.z.greaterThan(0)),()=>{
    const at=seenAt.xy,t=seenAt.z
    const rim=min(min(at.x,float(WIDE).sub(at.x)),min(at.y,float(TALL).sub(at.y)))
    If(rim.greaterThan(2),()=>{
      const soft=log2(max(1,t.add(far).mul(texel).mul(TALL/HIGH))).min(4)
      const seen=smooth(around,at.add(vec2(...CORNER)),soft).toVar()
      out.assign(mix(out,seen.rgb.div(max(seen.a,.01)),seen.a.mul(smoothstep(REACH*.7,REACH,far).oneMinus()).mul(smoothstep(2,10,abs(rim)))))
    })
  })
  return out
}

/** Draws whoever plays for the mirrors of this picture. */
export function createYou(world:T.Scene){
  const camera=new T.PerspectiveCamera(2*Math.atan(HIGH/2/AWAY)*T.MathUtils.RAD2DEG,WIDE/TALL,.5,AWAY+2),view=scenePicture(WIDE,TALL)
  const side=pair(WIDE,TALL),keep=new Pass('Yourself in mirrors',pick(pictureNode(view.texture),place,side)),scene=new T.Scene(),ahead=new T.Vector3()
  const clear=new T.Color(),aim=new T.Vector3(),before=new T.Vector3()
  camera.layers.enable(SHADE)
  scene.matrixWorldAutoUpdate=false
  return {
    /** `body` is hidden from every eye but this one, and undefined where nobody has a body. */
    draw(display:Display,body:T.Object3D|undefined,feet:Readonly<{x:number;y:number;z:number}>|undefined,eye:T.Camera){
      live.value=0
      if(!body||!feet)return
      eye.getWorldDirection(ahead).setY(0)
      if(ahead.lengthSq()<1e-4)return
      ahead.normalize()
      way.value.set(ahead.x,ahead.z)
      soles.value.copy(feet)
      // Its shadow is cast from nearer to the sun than it stands. Seen from in front of that, only the city shades it.
      const {position}=body,home=before.copy(position)
      position.multiplyScalar(1+.6/Math.max(.01,position.length()))
      body.updateMatrixWorld(true)
      aim.set(feet.x,feet.y+HIGH/2-BELOW,feet.z).add(position)
      camera.position.copy(aim).addScaledVector(ahead,AWAY)
      camera.lookAt(aim)
      camera.updateMatrixWorld()
      const parent=body.parent,alpha=display.getClearAlpha(),{autoClear}=display
      display.getClearColor(clear)
      // The same lights as in the street, and nothing else of it.
      scene.children=[...world.children.filter(o=>o instanceof T.Light),body]
      scene.environmentNode=world.environmentNode
      try{
        display.setClearColor(0,0)
        display.autoClear=true
        display.setRenderTarget(view)
        display.render(scene,camera)
        display.autoClear=false
        sheet.viewport.set(...CORNER,WIDE,TALL)
        keep.draw(display,sheet)
        live.value=1
      }finally{
        scene.children=[]
        body.parent=parent
        body.position.copy(home)
        body.updateMatrixWorld(true)
        display.autoClear=autoClear
        display.setClearColor(clear,alpha)
      }
    },
    release(){live.value=0;view.dispose()}
  }
}
