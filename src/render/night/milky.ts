import type {Node} from 'three/webgpu'
import {Fn,abs,atan,dot,exp,float,floor,fract,max,min,mix,normalize,select,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import type {Texture} from 'three'

type V3=Node<'vec3'>;type V2=Node<'vec2'>;type F=Node<'float'>
/** The north pole of our galaxy among the stars, the way to Cygnus along it, and the way out of it between Auriga and Gemini. The seam of the angle
 * lies in Vela, which never rises over Helsinki. */
const POLE=[-.8677,-.1981,.456] as const,CYGNUS=[.4941,-.4449,.7469] as const,OUT=[.0549,.8734,.4838] as const
/** Cells of the unfolded sky, each with room for one faint star. */
const CELLS=640

/** What only a dark city shows between the stars of the list: the band of the Milky Way, with its clouds and rifts, and the faint stars that crowd in it. */
export function createMilky(grains:Texture){
  const noise=(p:V2):F=>texture(grains,p.div(256)).level(0 as unknown as F).x
  return Fn(([q]:[V3])=>{
    const high=dot(q,vec3(...POLE)).toVar(),along=atan(dot(q,vec3(...OUT)),dot(q,vec3(...CYGNUS))).toVar()
    const at=vec2(along.mul(9),high.mul(9)).toVar()
    const broad=noise(at.mul(.55).add(31)).toVar(),folds=noise(at.mul(1.7).add(vec2(7,91))).toVar(),fine=noise(at.mul(5.1).add(vec2(53,17))).toVar(),dust=noise(at.mul(14).add(3)).toVar()
    const cloud=broad.mul(.5).add(folds.mul(.28)).add(fine.mul(.15)).add(dust.mul(.07)).toVar()
    // It meanders a little, and is wide and bright towards Cygnus, thin on the way out.
    const bend=high.add(broad.sub(.5).mul(.09)).toVar(),near=smoothstep(2.2,.1,along).toVar(),wide=mix(.115,.17,near)
    const band=exp(bend.div(wide).pow2().negate()).toVar()
    // Dust in the middle of the disc hides what lies behind it. It splits the bright half in two.
    const rift=exp(high.add(folds.sub(.5).mul(.12)).div(.036).pow2().negate()).mul(smoothstep(.36,.68,fine.mul(.4).add(broad.mul(.6)))).mul(mix(.45,.95,near))
    const veil=band.mul(smoothstep(.2,.86,cloud).mul(1.25).add(.12)).mul(rift.oneMinus()).mul(mix(.62,1,near)).toVar()
    const tint=mix(vec3(.66,.8,1.12),vec3(1.05,.96,.86),smoothstep(.35,.95,veil))
    // Faint stars, one to a cell at the most, and many more within the band.
    const sum=abs(q.x).add(abs(q.y)).add(abs(q.z)),p=q.div(sum).toVar(),sideOf=(v:V2)=>vec2(select(v.x.lessThan(0),-1,1),select(v.y.lessThan(0),-1,1))
    const unfolded=select(p.z.greaterThanEqual(0),p.xy,abs(p.yx).oneMinus().mul(sideOf(p.xy))),cell=floor(unfolded.mul(.5).add(.5).mul(CELLS)).toVar()
    const dice=fract(vec3(dot(cell,vec2(.1271,.3117)),dot(cell,vec2(.2695,.1833)),dot(cell,vec2(.4193,.0719))).add(.5).mul(vec3(43.7585,22.578,31.913))).toVar()
    dice.assign(fract(dice.add(dot(dice,dice.yzx.add(33.33))).mul(vec3(17.13,29.71,11.47))))
    const place=cell.add(dice.xy.mul(.5).add(.25)).div(CELLS).mul(2).sub(1).toVar(),up=abs(place.x).add(abs(place.y)).oneMinus()
    const way=normalize(vec3(select(up.lessThan(0),abs(place.yx).oneMinus().mul(sideOf(place)),place),up)).toVar()
    const off=q.sub(way).toVar(),crowd=veil.mul(.075).add(.017),luck=dice.z.div(crowd).toVar()
    const star=step(luck,1).mul(mix(.2,.035,min(luck.mul(1.25),1).sqrt())).mul(exp(dot(off,off).div(9e-7).negate()))
    return tint.mul(veil).mul(.024).add(mix(vec3(.72,.84,1.1),vec3(1.1,.93,.78),dice.x).mul(max(star,0)))
  }) as unknown as (q:V3)=>V3
}
