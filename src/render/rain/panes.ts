import {RepeatWrapping,type Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,float,length,max,min,sin,smoothstep,step,texture,vec2,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {number} from '../gpu/nodes.js'
import {passPicture,pictureNode} from '../gpu/passes.js'
import {STROKES,createRivers} from './rivers.js'
import {createTrails} from './trails.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Metres of a car's side that the map holds, after which it repeats, the height of one row, and metres above the floor at which that begins. */
const WIDE=4,HIGH=2,FOOT=.5
/** Texels along the map and up both its rows. Two millimetres each: a river is three of them wide. */
const SIZE=2048
/** Metres a second at which the threads of water shake with the air. */
const EVEN=13

/** Water on the windows of the own saloon. Every drop that grows too heavy runs down, takes others along, leaves a river behind it and turns into the
 * rivers of those before it. When the car stands they creep and stop. At speed the air drives them back along the glass, and they shake. */
export function createPanes(){
  const map=passPicture({wrapS:RepeatWrapping}),seen=pictureNode(map.texture),live=number(),shaking=number(),clock=number()
  // Red is the water that stays behind a runner, green the runner, and blue the way that it has swept free of drops.
  const trails=createTrails('Rivers',WIDE,2*HIGH,STROKES,(from,ink)=>{
    const inner=max(0,float(1).sub(from.mul(2.6))).toVar(),round=inner.mul(float(2).sub(inner)).sqrt()
    return vec4(round.mul(ink.x),max(0,float(1).sub(from.mul(1.9))).sqrt().mul(ink.y),smoothstep(.55,1,from).oneMinus().mul(ink.z),0)
  })
  const rivers=createRivers(WIDE,HIGH)
  let made=false,last=NaN,time=0
  return {
    live,
    /** Once a picture, before the glass is drawn. `rain` is 0 where nobody sits behind a window. */
    update(display:Display,now:number,rain:number,speed:number){
      const dt=now-last
      last=now
      if(rain<=.02){
        live.value=0
        if(made){made=false;map.dispose()}
        return
      }
      const fresh=!made
      if(fresh){
        made=true
        map.setSize(SIZE,SIZE)
        display.initRenderTarget(map)
        rivers.clear()
      }
      // Whoever sits down in the rain finds the rivers there already.
      const steps=fresh?64:dt>0&&dt<.5?Math.max(1,Math.ceil(dt/.04)):0,part=fresh?.11:dt/Math.max(1,steps)
      for(let i=0;i<steps;i++){
        time+=part
        rivers.step(part,rain,speed,trails.add)
        trails.draw(display,map,part,[.32,17,.5,0])
      }
      shaking.value=Math.min(1.5,(speed/EVEN)**2)
      clock.value=time%600
      live.value=1
    },
    /** The water at a place on the pane: how its surface leans, as inside a drop from -1 to 1, how much of the place it covers, and how far it has
     * swept the drops away. */
    at(grains:Texture){
      const noise=(p:V2)=>texture(grains,p.div(256)).level(float(0)) as unknown as Node<'vec4'>
      const height=(p:V2,row:F)=>{
        const y=p.y.sub(FOOT).clamp(.004,HIGH-.004).add(row.mul(HIGH)),s=seen.sample(vec2(p.x.div(WIDE),float(1).sub(y.div(2*HIGH)))).level(float(0)) as unknown as Node<'vec4'>
        // As a river runs dry it breaks up into a row of beads.
        const bead=noise(p.mul(vec2(37,71))).x.mul(.7).add(noise(p.mul(vec2(90,170))).y.mul(.3))
        return vec2(max(s.r.mul(smoothstep(bead.mul(.95).sub(.12),bead.mul(.95).add(.16),s.r.mul(1.5))),s.g),s.b)
      }
      return Fn(([p,side]:[V2,F])=>{
        const row=step(0,side),out=vec4(0).toVar()
        // The air makes every thread of water tremble.
        const shiver=sin(p.y.mul(47).add(clock.mul(37))).add(sin(p.y.mul(111).sub(clock.mul(61)))).mul(shaking).mul(.0011).toVar(),q=p.add(vec2(shiver,shiver.mul(.4))).toVar(),e=WIDE/SIZE*1.15
        const here=height(q,row).toVar()
        If(here.x.greaterThan(.01),()=>{
          const dx=height(q.add(vec2(e,0)),row).x.sub(height(q.sub(vec2(e,0)),row).x),dy=height(q.add(vec2(0,e)),row).x.sub(height(q.sub(vec2(0,e)),row).x),lean=vec2(dx,dy).negate().mul(1.35).toVar(),long=length(lean).toVar()
          lean.mulAssign(min(1,float(.96).div(max(long,.001))))
          out.xyz.assign(vec4(lean,smoothstep(.1,.34,here.x),0).xyz)
        })
        out.w.assign(here.y)
        return out
      })
    },
    dispose(){trails.dispose();map.dispose()}
  }
}
export type Panes=ReturnType<typeof createPanes>
