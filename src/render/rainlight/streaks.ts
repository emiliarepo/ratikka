import {LinearMipmapLinearFilter,RepeatWrapping} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,Loop,atan,clamp,cos,exp2,float,floor,fract,length,log2,max,min,mix,sin,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {Pass,passPicture,pictureNode,place} from '../gpu/passes.js'
import {HIGH,ROWS,WIDE,around,aroundEye,sheet,smooth,viewOf} from './around.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Radians from the lowest to the highest row, and where the lowest lies. Below the feet of the houses there is only street. */
const HEIGHT=Math.PI/2,LOW=-.12
const TAPS=16,LEVELS=7
/** How wide a streak is beside its height. */
const SIDE=.35

/** The street around the eye unrolled into one long picture, and seven copies of it below each other, each smeared up and down over twice
 * as many rows as the one before, and a little aside. In rough wet stone a lamp is a long soft line.
 * `horizon` is the light of the sky low over the roofs. */
export function createStreaks(horizon:V3){
  const flat=passPicture({generateMipmaps:true,minFilter:LinearMipmapLinearFilter,wrapS:RepeatWrapping})
  // Half as many points each way, as stone smears them anyway. They read the first smaller copy of the views, or lamps would flicker.
  flat.setSize(WIDE/2,ROWS/2)
  const turn=place.x.mul(2).sub(1).mul(Math.PI),tilt=place.y.mul(HEIGHT).add(LOW)
  const unroll=new Pass('Street unrolled',Fn(()=>{
    const light=smooth(around,viewOf(aroundEye.add(vec3(cos(turn).mul(cos(tilt)),sin(tilt),sin(turn).mul(cos(tilt))).mul(20)),1).xy,1).rgb.toVar()
    // A picture holds a lamp a few times as bright as the wall beside it. In the street it is hundreds of times as bright, and
    // only so much light still shows when a stone spreads it over its own height many times. By day nothing outshines the sky.
    const strong=max(light.r,max(light.g,light.b)).toVar(),over=strong.sub(max(horizon.r,max(horizon.g,horizon.b)).mul(1.6)).sub(.35).max(0)
    return vec4(light.mul(min(over.mul(4).add(1),float(60).div(strong.max(.001)))),1)
  })())
  const map=pictureNode(flat.texture),smear=new Pass('Streaks',Fn(()=>{
    const y=float(1).sub(place.y).mul(ROWS).toVar(),level=floor(log2(float(ROWS).div(float(ROWS).sub(y)))).add(1).toVar()
    const rows=exp2(level).toVar(),top=floor(y.sub(ROWS).add(float(2*ROWS).div(rows))).mul(rows).toVar(),sum=vec3(0).toVar()
    // Seen along the ground a stone that leans aside moves the picture far less than one that leans towards the eye.
    const aside=rows.mul(SIDE*WIDE*HEIGHT/(2*Math.PI*ROWS)).toVar(),soft=max(0,log2(rows.div(2*TAPS)))
    Loop(TAPS,({i}:{i:Node<'int'>})=>{
      const off=fract(float(i).mul(.618).add(.31)).sub(.5).toVar()
      sum.addAssign(map.sample(vec2(place.x.add(off.mul(aside).div(WIDE)),top.add(rows.mul(float(i).add(.5).div(TAPS))).div(ROWS))).level(soft).rgb)
    })
    return vec4(sum.div(TAPS),1)
  })())
  return {
    draw(display:Display){
      unroll.draw(display,flat)
      sheet.viewport.set(0,2*HIGH,WIDE,ROWS)
      smear.draw(display,sheet)
    },
    release(){flat.dispose()}
  }
}
/** The light that stone at `p` gathers from above and below the place `q` that it mirrors, over about `tall` radians. */
export function streakAt(map:TextureNode,q:V3,p:V3,tall:F){
  const d=q.sub(aroundEye).toVar(),flat=length(d.xz),x=atan(d.z,d.x).div(2*Math.PI).add(.5).mul(WIDE).toVar()
  const down=float(1).sub(atan(d.y,flat).sub(LOW).div(HEIGHT)).toVar()
  // Near its foot a lamp post is mirrored sharply, as the smear grows with the way from the stone.
  const wide=log2(tall.mul(length(q.sub(p))).div(length(d).max(.3)).div(HEIGHT/ROWS)).clamp(1,LEVELS-1).toVar()
  const at=(level:F)=>{
    const rows=exp2(level.negate()).mul(ROWS).toVar()
    return smooth(map,vec2(x,float(2*HIGH+ROWS).sub(rows.mul(2)).add(clamp(down.mul(rows),.5,rows.sub(.5))))).rgb
  }
  const level=floor(wide).toVar(),even=mix(at(level),at(level.add(1)),fract(wide))
  // Few stones lean far. Those carry the ends of the line.
  return mix(even,at(level.add(2).min(LEVELS)),.35)
}
