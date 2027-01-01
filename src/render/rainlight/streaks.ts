import {LinearMipmapLinearFilter,RepeatWrapping} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,Loop,atan,clamp,cos,dot,exp2,float,floor,fract,length,log2,luminance,max,min,mix,sin,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {Pass,passPicture,pictureNode,place} from '../gpu/passes.js'
import {number,triple} from '../gpu/nodes.js'
import {underLamps} from '../gpu/lamplight.js'
import {FAR,HIGH,LONG,PAST,ROWS,around,aroundEye,sheet,smooth,viewOf} from './around.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Radians from the lowest to the highest row, and where the lowest lies. An eye 4 m up looks down on headlights and shop windows, and on a wet night the
 * street lost them with less room below the horizon. */
const HEIGHT=mix(Math.PI/2,1.87,underLamps.wet),LOW=mix(-.12,-.6,underLamps.wet)
const TAPS=16,LEVELS=7
/** How wide a streak is beside its height. */
const SIDE=.35

/** How far a light outshines a sky as bright as `sky`. By day a lit shop hardly does, and only a lamp counts. Otherwise the shop lies on wet
 * slabs like a fire. A low sun shines on white walls while the sky is dim already, and a dry road mirrored a church as if it were a lamp: 25 m of setts lay there
 * in deep orange. So no wall counts while the `sun` shines. */
export const outshines=(light:F,sky:F,sun:F=float(0))=>light.sub(sky.mul(.9)).sub(.2).sub(max(smoothstep(.42,.7,sky),smoothstep(0,.25,sun))).max(0)

/** What a wet night leaves of the light of a plain wall in the road, and how many times more a white light counts there. */
const WALL=.12,LAMP=24
/** Metres from a lit shop up to the wall over it, how many times brighter than that it has to be, and what the road then keeps of it. */
const FRONT=[3.2,4.6],STANDS_OUT=[1.6,3.2] as const,SHOP=.8
/** Texels from the middle of a lamp, each way, that still lie inside it. */
const CORE=1.6
/** Somebody this many metres from the eye, or nearer, hides a wide piece of the street. */
const BESIDE=[3,5] as const
/** Seconds in which most of a new view has come in. */
const COMES=.1
/** The street around the eye unrolled into one long picture, and seven copies of it below each other, each smeared up and down over twice
 * as many rows as the one before, and a little aside. In rough wet stone a lamp is a long soft line.
 * A view is several pictures old before its next turn, and the lamps of a tram would jump along the street. So the old view fades into the
 * new one. The last picture of the eye would be newer, but it holds these very streaks, and the street would light itself until it burns.
 * `sky` is the light of the sky over the roofs, and `sun` how much of the sun there is. */
export function createStreaks(sky:V3,sun:F){
  // Half as many points each way, as stone smears them anyway. They read a smaller copy of the views, or lamps would flicker.
  const across=LONG/2,make=()=>{
    const flat=passPicture({generateMipmaps:true,minFilter:LinearMipmapLinearFilter,wrapS:RepeatWrapping})
    flat.setSize(across,ROWS/2)
    return flat
  }
  let flat=make(),old=make()
  const before=pictureNode(old.texture),beforeEye=triple(),comes=number(1)
  const turn=place.x.mul(2).sub(1).mul(Math.PI),tilt=place.y.mul(HEIGHT).add(LOW),out=20
  const unroll=new Pass('Street unrolled',Fn(()=>{
    const way=vec3(cos(turn).mul(cos(tilt)),sin(tilt),sin(turn).mul(cos(tilt))).toVar()
    const at=viewOf(aroundEye.add(way.mul(out)),1),seen=smooth(around,at.xy,1).toVar()
    // Alpha is one over the metres along the ground.
    const near=seen.a.mul(at.z).div(cos(tilt).mul(out)).toVar()
    // A lamp this close covers many points of a view: the headlight of a tram 16 m off is seven wide. One that shines alone is a glint on something
    // in a shop window, and would lie on the setts as a signal. The darkest of four points close around it is without it, but still inside a lamp.
    const beside=(x:number,y:number)=>smooth(around,at.xy.add(vec2(x,y)),1).rgb,about=min(min(beside(-CORE,-CORE),beside(CORE,-CORE)),min(beside(-CORE,CORE),beside(CORE,CORE)))
    const light=mix(seen.rgb,min(seen.rgb,about.mul(3).add(.05)),smoothstep(1/24,1/16,near)).toVar()
    // The stones behind somebody who stands beside the eye see the street that this person hides, and not the person. A yellow jacket coloured
    // the pavement as far as the next house. A street goes on to either side much as it is, so take what stands left and right as high.
    const hides=smoothstep(1/BESIDE[1],1/BESIDE[0],near).toVar()
    If(hides.greaterThan(0),()=>{
      const sides=PAST.slice(1).map(([c,s,count])=>{
        const v=viewOf(aroundEye.add(vec3(way.x.mul(c).sub(way.z.mul(s)),way.y,way.x.mul(s).add(way.z.mul(c))).mul(out)),1),{rgb,a}=smooth(around,v.xy,1).toVar()
        return {rgb,near:a.mul(v.z).div(cos(tilt).mul(out)).max(1/FAR).toVar(),count}
      })
      const least=sides.map(side=>side.near as F).reduce((a,b)=>min(a,b)).toVar(),sum=vec4(0).toVar(),total=float(0).toVar()
      for(const side of sides){
        const w=float(side.count).div(side.near.div(least).pow(6).add(1)).toVar()
        sum.addAssign(vec4(side.rgb,side.near).mul(w))
        total.addAssign(w)
      }
      sum.divAssign(total)
      hides.mulAssign(smoothstep(1.3,2,near.div(least)))
      light.assign(mix(light,sum.rgb,hides))
      near.assign(mix(near,sum.a,hides))
    })
    const q=aroundEye.add(way.div(near.mul(cos(tilt)).max(1/FAR))).toVar()
    // A picture holds a lamp a few times as bright as the wall beside it. In the street it is hundreds of times as bright, and
    // only so much light still shows when a stone spreads it over its own height many times.
    const strong=max(light.r,max(light.g,light.b)).toVar(),over=outshines(strong,max(sky.r,max(sky.g,sky.b)),sun)
    // Tail lamps and signals are small, and nothing else in the street has their colour. A window is far less pure.
    const pure=float(1).sub(min(light.r,min(light.g,light.b)).div(strong.max(.001))),green=smoothstep(1.5,2.2,light.g.div(max(light.r,.01))).mul(smoothstep(.35,.6,light.g)).mul(underLamps.wet)
    // The lens of a green signal is paler than a red one. By night nothing else is that green and that bright.
    const signal=max(smoothstep(.75,.92,pure),green).toVar(),gain=pure.mul(pure).mul(8).add(signal.mul(24)).add(8)
    // A plain wall is hundreds of times darker than a lamp, but the picture holds both at nearly the same value. On a wet night that covered the whole road
    // in the brown of the fronts. So what is below white goes down hard there, and what is white counts many times.
    // A shop across a wide street is no brighter in the picture than a front under a lamp, and is told from it by how much darker its own wall is.
    const higher=(metres:number)=>{
      const up=tilt.add(near.mul(metres)).min(1.4).toVar(),v=viewOf(aroundEye.add(vec3(cos(turn).mul(cos(up)),sin(up),sin(turn).mul(cos(up))).mul(out)),1)
      return luminance(smooth(around,v.xy,1).rgb)
    }
    const seenAs=luminance(light).toVar(),walls=FRONT.map(higher).reduce<F>((a,b)=>min(a,b),float(1)).toVar()
    const shop=smoothstep(...STANDS_OUT,seenAs.div(walls.add(.02))).mul(smoothstep(.1,.25,seenAs)).mul(SHOP)
    const wall=mix(1,max(max(smoothstep(.3,.8,seenAs).pow2().mul(1-WALL).add(WALL),shop),signal),underLamps.wet)
    const lamp=smoothstep(.7,1.1,seenAs).mul(underLamps.wet).mul(LAMP)
    const now=vec4(light.mul(min(over.mul(gain.add(lamp)).add(1),signal.mul(150).add(30).div(strong.max(.001)))).mul(wall),near).toVar()
    const back=q.sub(beforeEye).toVar(),turned=vec2(atan(back.z,back.x).div(2*Math.PI).add(.5),atan(back.y,length(back.xz)).sub(LOW).div(HEIGHT).oneMinus().clamp(1/ROWS,1-1/ROWS))
    return mix(before.sample(turned).level(float(0)) as unknown as Node<'vec4'>,now,comes)
  })())
  const map=pictureNode(flat.texture),smear=new Pass('Streaks',Fn(()=>{
    const y=float(1).sub(place.y).mul(ROWS).toVar(),level=floor(log2(float(ROWS).div(float(ROWS).sub(y)))).add(1).toVar()
    const rows=exp2(level).toVar(),top=floor(y.sub(ROWS).add(float(2*ROWS).div(rows))).mul(rows).toVar(),sum=vec4(0).toVar()
    // Seen along the ground a stone that leans aside moves the picture far less than one that leans towards the eye.
    const aside=rows.mul(HEIGHT).mul(SIDE*LONG/(2*Math.PI*ROWS)).toVar(),soft=max(0,log2(rows.div(2*TAPS)))
    Loop(TAPS,({i}:{i:Node<'int'>})=>{
      const off=fract(float(i).mul(.618).add(.31)).sub(.5).toVar()
      sum.addAssign(map.sample(vec2(place.x.add(off.mul(aside).div(LONG)),top.add(rows.mul(float(i).add(.5).div(TAPS))).div(ROWS))).level(soft) as unknown as Node<'vec4'>)
    })
    return sum.div(TAPS)
  })())
  return {
    /** After a jump nothing old is worth keeping. */
    draw(display:Display,seconds:number,jumped:boolean){
      comes.value=jumped?1:1-Math.exp(-seconds/COMES)
      ;[flat,old]=[old,flat]
      before.value=old.texture
      map.value=flat.texture
      unroll.draw(display,flat)
      beforeEye.value.copy(aroundEye.value)
      sheet.viewport.set(0,2*HIGH,LONG,ROWS)
      smear.draw(display,sheet)
    },
    release(){
      flat.dispose()
      old.dispose()
    }
  }
}
/** The copy that tells how far off the street is. */
const AWAY=5
/** The light that wet stone at `p` gathers from above and below the direction `way`, over about `tall` radians. How far off that is comes from
 * a smeared copy too. A search along the ray would jump at every outline of the street, and cut the line there. `above` is the lowest angle at
 * which it asks that. From far along a road the ray starts so flat that it found the road itself, and the road mirrored its own grey. */
export function streakAt(map:TextureNode,p:V3,way:V3,tall:F,above?:F){
  // `ahead` leads one metre along the ground.
  const from=p.sub(aroundEye).toVar(),ahead=way.div(max(length(way.xz),.05)).toVar(),along=dot(from.xz,ahead.xz).toVar(),aside=dot(from.xz,from.xz).sub(along.mul(along)).toVar()
  const t=float(14).toVar(),d=from.add(ahead.mul(t)).toVar()
  const at=(level:F,least?:F)=>{
    const high=atan(d.y,length(d.xz)),rows=exp2(level.negate()).mul(ROWS).toVar(),down=float(1).sub((least?max(high,least):high).sub(LOW).div(HEIGHT))
    return smooth(map,vec2(atan(d.z,d.x).div(2*Math.PI).add(.5).mul(LONG),float(2*HIGH+ROWS).sub(rows.mul(2)).add(clamp(down.mul(rows),.5,rows.sub(.5)))))
  }
  for(let i=0;i<2;i++){
    const gap=at(float(AWAY),above).a.max(1/FAR).reciprocal().toVar()
    t.assign(gap.mul(gap).sub(aside).max(0).sqrt().sub(along).max(.3))
    d.assign(from.add(ahead.mul(t)))
  }
  // Near its foot a lamp post is mirrored sharply, as the smear grows with the way from the stone.
  const wide=log2(tall.mul(t).mul(length(ahead)).div(length(d).max(.3)).div(HEIGHT).mul(ROWS)).clamp(1,LEVELS-1).toVar()
  const level=floor(wide).toVar(),part=fract(wide).toVar(),last=part.mul(part).mul(.5).toVar()
  // Few stones lean far. Those carry the ends of the line. A lamp is so much brighter than the street that a copy may only come or go at
  // no weight at all, or the line ends in a straight cut.
  return at(level).rgb.mul(last.sub(part).add(.5)).add(at(level.add(1)).rgb.mul(part.sub(last.mul(2)).add(.5))).add(at(level.add(2).min(LEVELS)).rgb.mul(last))
}
