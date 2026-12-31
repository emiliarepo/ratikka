import {LinearFilter,LinearMipmapLinearFilter,RedFormat,RepeatWrapping,UnsignedByteType} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,Loop,cos,float,floor,fract,hash,log2,max,mix,sin,smoothstep,texture,uint,vec2,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {number} from './gpu/nodes.js'
import {Pass,passPicture,place} from './gpu/passes.js'

type F=Node<'float'>
type V2=Node<'vec2'>

/** Metres from the ground to the ice clouds, and the metres after which their picture repeats. */
export const ICE=8600
const TILE=36000
const TAPS=40

/** Even grain that repeats after `n` cells. */
const grain=(p:V2,n:number,seed:number)=>{
  const q=p.mul(n).toVar(),cell=floor(q).toVar(),f=fract(q).toVar(),s=f.mul(f).mul(vec2(3).sub(f.mul(2))).toVar()
  const at=(x:number,y:number)=>{const c=fract(cell.add(vec2(x,y)).div(n)).mul(n).add(.5).floor();return hash(uint(c.x.add(c.y.mul(n))).add(uint(seed)))}
  return mix(mix(at(0,0),at(1,0),s.x),mix(at(0,1),at(1,1),s.x),s.y)
}

/** Cirrus, painted once as it grows: ice falls out of small heads and the wind draws it into long bent threads, which thin
 * out behind. `veil` gives how much of the sky behind it hides in a place, for metres to a pixel. */
export function createCirrus(display:Display,size:number){
  const map=passPicture({type:UnsignedByteType,format:RedFormat,generateMipmaps:true,minFilter:LinearMipmapLinearFilter,magFilter:LinearFilter,wrapS:RepeatWrapping,wrapT:RepeatWrapping})
  map.setSize(size,size)
  /** How far the wind draws the threads: short tufts at 0, and hooks with long tails at 1. */
  const hooks=number(.4)
  const paint=new Pass('Cirrus',Fn(()=>{
    const curl=(n:number,by:number)=>vec2(grain(place,n,n*31),grain(place,n,n*57)).sub(.5).mul(by)
    const field=(p:V2,parts:readonly (readonly [cells:number,seed:number,share:number])[])=>{
      let sum:F=float(0)
      for(const [n,seed,share] of parts)sum=sum.add(grain(p,n,seed).mul(share))
      return sum
    }
    // Eddies bend the threads and each has a length of its own. Straight, equal ones look combed.
    const p=place.add(curl(9,.068)).add(curl(23,.022)).add(curl(71,.0047)).toVar()
    const turn=grain(p,3,77).sub(.5).mul(1.7).add(.35).toVar(),way=vec2(cos(turn),sin(turn)).toVar(),side=vec2(way.y.negate(),way.x)
    const bend=grain(p,5,901).sub(.5).mul(14).toVar(),long=grain(p,26,611).pow2().mul(hooks.mul(.17).add(.068)).add(hooks.mul(.02).add(.004)).toVar(),sum=float(0).toVar(),all=float(0).toVar()
    Loop(TAPS,({i}:{i:Node<'int'>})=>{
      const back=float(i).add(.5).div(TAPS).toVar(),s=back.mul(long).toVar(),q=p.sub(way.mul(s)).sub(side.mul(s.mul(s).mul(bend))).toVar()
      // Heads grow only inside a flock, but the threads that fall from them leave it. Cut off at its edge they stood as cotton.
      const head=smoothstep(.48,.72,field(q,[[5,41,.56],[12,43,.31],[31,47,.13]]))
      sum.addAssign(smoothstep(.48,.86,field(q,[[22,3001,.4],[58,3011,.28],[150,5003,.2],[330,5113,.12]])).mul(head).mul(back.oneMinus()))
      all.addAssign(back.oneMinus())
    })
    const body=field(p,[[5,41,.5],[12,43,.28],[31,47,.14],[90,49,.08]]).toVar()
    const share=sum.div(all).mul(1.15).add(smoothstep(.51,.86,body).mul(hooks.mul(-.4).add(.444)).mul(smoothstep(.48,.74,body)))
    return vec4(share.clamp(0,1),0,0,1)
  })())
  const seen=texture(map.texture)
  let painted=false
  return {
    /** Once for each day. */
    paint(drawn=.4){
      if(painted&&drawn===hooks.value)return
      painted=true
      hooks.value=drawn
      const target=display.getRenderTarget()
      try{paint.draw(display,map)}
      finally{display.setRenderTarget(target)}
    },
    veil(p:V2,metres:F){
      const at=p.div(TILE),level=max(0,log2(metres.mul(size/TILE)))
      const wide=seen.sample(at).level(level).r.toVar()
      // The same threads again, much finer, along the first ones.
      const close=seen.sample(vec2(at.x.mul(.94).add(at.y.mul(.34)),at.y.mul(.94).sub(at.x.mul(.34))).mul(5)).level(level.add(2.3)).r
      return wide.mul(close.mul(1.6).add(.6)).min(1) as unknown as F
    },
    dispose(){map.dispose();paint.dispose()}
  }
}
