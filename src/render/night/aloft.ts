import {OrthographicCamera,Color,LinearMipmapLinearFilter,type Vector3} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,dot,max,mix,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import {silverShown,type Aloft} from '../../core/nights.js'
import type {Display} from '../gpu/display.js'
import {number,triple} from '../gpu/nodes.js'
import {Pass,passPicture,pictureNode,place} from '../gpu/passes.js'
import {initialLevel} from '../levels.js'
import {EDGE,createCurtains} from './curtains.js'
import {silverClouds} from './noctilucent.js'

/** Pixels across, sheets of each curtain, and pictures of the street between two drawings, on Ultra and on High. */
const FULL={size:2048,leaves:4,every:2},LIGHT={size:1536,leaves:2,every:4}
/** Silver clouds move so slowly that one drawing lasts this many pictures. */
const STILL=40
type F=Node<'float'>
/** The light of the brightest curtain, and of silver clouds, beside the sky behind them. */
const BRIGHT=.7,SILVER=.68

/** Everything that shines above the clouds, drawn into one round picture of the sky with the zenith in the middle. The dome, the sea and the picture
 * that windows, snow and wet ground mirror all read it. It is empty and takes no memory until the first night that has any. */
export function createAloft(display:Display){
  const {size,leaves,every}=initialLevel.deep?FULL:LIGHT
  const map=passPicture({generateMipmaps:true,minFilter:LinearMipmapLinearFilter}),on=number(),share=number(),deep=number(),node=pictureNode(map.texture),glow=new Color()
  const sun=triple(),age=number(),seed=number(),eye=new OrthographicCamera()
  let curtains:ReturnType<typeof createCurtains>|undefined,silver:Pass|undefined,wait=0,beat=0,shown=''
  /** The light from the direction `d`. */
  const at=(d:Node<'vec3'>)=>{
    const flat=vec2(d.x,d.z.negate()).div(max(.12,d.y.add(1))).div(EDGE).mul(.5).add(.5).toVar(),read=(level:number)=>(node.sample(flat) as TextureNode).level(level as unknown as F).rgb
    // The air between spreads a little of it.
    return read(0).add(read(size/512+1.5).mul(.36)).add(read(size/512+3.6).mul(.27)).mul(share).mul(smoothstep(-.03,.01,d.y))
  }
  /** On a night with silver clouds the sky behind them is darker and a deeper blue, as an eye sees it that looks at them. It is so in the north
   * and below the zenith only, and the glow at the horizon keeps its light. */
  const behind=(d:Node<'vec3'>)=>mix(vec3(1),vec3(.4,.52,.72),smoothstep(-.1,.55,d.z.negate()).mul(smoothstep(.02,.3,d.y)).mul(deep))
  return {
    on,at,behind,
    /** What it adds to the light on the street, and how far to the north that leans. */
    glow,
    /** `dark` is how far the night has come, and `open` how much of the sky no cloud hides. True when windows and wet ground need a new picture of the sky. */
    update(now:Aloft|undefined,sunDir:Vector3,dark:number,open:number):boolean{
      const lights=(now?.lights??0)*dark,shines=(now?.silver??0)*silverShown(sunDir.y)
      // Under the crown the whole street turns green, with the purple of its hem in it.
      const {near=0,rays=0,crown=0}=now??{}
      glow.setRGB(.34+.3*crown,1,.1+.34*crown).multiplyScalar(open*lights*(.05+.2*near+.07*rays+.17*crown))
      if(!now||lights<=.002&&!shines){
        const was=on.value>0
        on.value=deep.value=0
        shown=''
        return was
      }
      const fresh=!on.value
      on.value=1
      share.value=lights>.002?BRIGHT*dark:SILVER*shines
      deep.value=shines
      if(map.width!==size)map.setSize(size,size)
      const kind=lights>.002?'lights':'silver'
      if(!fresh&&shown===kind&&++wait<(kind==='lights'?every:STILL))return false
      wait=0
      shown=kind
      const target=display.getRenderTarget()
      try{
        if(kind==='lights'){
          curtains??=createCurtains(leaves,initialLevel.deep)
          curtains.show(now)
          display.setRenderTarget(map)
          display.render(curtains.scene,eye)
        }else{
          sun.value.copy(sunDir)
          age.value=now.age
          seed.value=now.seed%17
          silver??=new Pass('Silver clouds',Fn(()=>{
            const flat=place.mul(2).sub(1).mul(EDGE).toVar(),r=dot(flat,flat).toVar()
            return vec4(silverClouds(vec3(flat.x.mul(2),r.oneMinus(),flat.y.mul(2)).div(r.add(1)),sun,age,seed),1)
          })())
          silver.draw(display,map)
        }
      }finally{display.setRenderTarget(target)}
      // Glass and wet ground follow it twice a second while it moves fast.
      return fresh||kind==='lights'&&now.rays>.05&&++beat%(30/every)===0
    },
    dispose(){map.dispose();curtains?.dispose();silver?.dispose()}
  }
}
