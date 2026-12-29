import type {Texture} from 'three'
import {Fn,If,abs,clamp,max,min,mix,select,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {number} from '../gpu/nodes.js'
import {look,Pass,passPicture,pick,pictureNode,place} from '../gpu/passes.js'
import type {CinemaUniforms} from './cinema.js'
import type {Space} from './space.js'

/** One raw HDR frame, before bloom, rain on glass and the film curve. Its fourth
 * channel holds signed eye-space z, reserving positive values for printed signs.
 * A newly revealed wall rejects a passing tram. */
export function createHistory(raw:Texture,space:Space,cinema:CinemaUniforms){
  const frames=[passPicture(),passPicture()],source=pictureNode(raw),past=pictureNode(frames[0].texture)
  const {image,pixel,eyeAt}=space,keep=number()
  source.mergeable=past.mergeable=image.mergeable=false
  const settle=new Pass('Temporal edges',Fn(()=>{
    const p=eyeAt(place).toVar(),z=p.z.negate(),sample=look(source,place).toVar()
    const print=sample.a.greaterThan(1.05),now=sample.rgb.toVar()
    const old=cinema.lastClip.mul(vec4(cinema.motion.before(p),1)).toVar()
    const at=old.xy.div(max(old.w,.001)).mul(.5).add(.5).toVar()
    const edge=min(at,at.oneMinus())
    If(keep.greaterThan(0).and(print.not()).and(z.greaterThan(1.2)).and(old.w.greaterThan(0)).and(min(edge.x,edge.y).greaterThan(0)),()=>{
      const seen=look(past,at).toVar()
      // Across a fine silhouette the filtered depth lies in empty air.
      // Keep the closest texel only when it belongs to the same surface.
      const tolerance=old.w.mul(.025).add(.06).toVar()
      const split=abs(seen.a.add(old.w)).greaterThanEqual(tolerance).toVar()
      If(split,()=>{seen.assign(pick(past,at,space.size))})
      If(abs(seen.a.add(old.w)).lessThan(tolerance),()=>{
        // Keep only colours still present within one pixel of this edge.
        const lo=vec3(0).toVar(),hi=vec3(0).toVar(),sum=vec3(0).toVar()
        lo.assign(now)
        hi.assign(now)
        for(const [x,y] of [[-1,0],[1,0],[0,-1],[0,1]]){
          const c=look(source,place.add(pixel.mul(vec2(x,y)))).rgb.toVar()
          sum.addAssign(c)
          lo.assign(min(lo,c))
          hi.assign(max(hi,c))
        }
        // Preserve the history of high-contrast lines for longer than
        // smooth surfaces. Reprojection has already passed the depth test.
        const contrast=hi.g.sub(lo.g).div(hi.g.add(.05))
        const weight=keep.add(smoothstep(.22,.84,contrast).mul(.30))
        // Restore local contrast lost in the bilinear history lookup using
        // the same four samples. The current footprint bounds both terms.
        now.assign(clamp(now.mul(1.43).sub(sum.mul(.1075)),lo,hi))
        now.assign(mix(now,clamp(seen.rgb,lo,hi),select(split,weight.mul(.85),weight)))
      })
    })
    return vec4(now,select(print,2,p.z))
  })())
  let index=0,ready=false
  function reset(){
    ready=false
    index=0
    image.value=raw
  }
  /** `from` is the picture to settle, if it is not the raw one. */
  function draw(display:Display,continuous:boolean,from=raw){
    const target=frames[index]
    source.value=from
    keep.value=ready&&continuous ? .23 : 0
    past.value=frames[1-index].texture
    settle.draw(display,target)
    image.value=target.texture
    index=1-index
    ready=true
  }
  return {draw,reset,
    /** The settled picture of this frame. */
    get picture(){return image.value},
    resize(w:number,h:number){reset();for(const f of frames)f.setSize(w,h)},
    release(){reset();for(const f of frames)f.dispose()},dispose(){settle.dispose();for(const f of frames)f.dispose()}}
}
