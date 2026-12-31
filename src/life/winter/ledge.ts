import {Discard,Fn,If,attribute,dFdx,dFdy,cameraPosition,cameraViewMatrix,cos,cross,dot,float,floor,fwidth,length,max,min,mix,normalLocal,normalWorldGeometry,normalize,positionGeometry,property,select,sign,sin,smoothstep,sqrt,step,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {addLamplight} from '../../render/lamplight.js'
import {SNOW} from '../../render/materials.js'
import {streetFill} from '../../render/street-sky.js'
import {block,crushed} from '../../render/cleared-snow.js'
import {snowFill} from '../../render/street-snow.js'
import {fresh,laden} from '../../render/winter-day.js'
import type {Winter} from './crust.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Where the kerb lies below the ledge, in parts of its width. */
export const KERB=-.58
/** Metres from the road up to the pavement. */
const STEP=.13
/** How far the snow has risen over one side of the ledge, from its foot at `a` to its crown at `b`: a quarter of a round loaf. */
const round=(a:number,b:number,x:number)=>{const t=1-Math.min(1,Math.max(0,(x-a)/(b-a)));return 1-t*t}
// The blade cuts a steep face to the road. Towards the houses it is trodden down and runs out.
const CUT=[-1.02,-.46] as const,TAIL=[1.95,.15] as const
/** Corners across the ledge and how much of its height it has there. The outer ones carry only lumps that rolled clear of it. */
export const ledge:readonly (readonly [number,number])[]=[-1.8,-1.66,-1.54,-1.42,-1.31,-1.2,-1.09,-.98,-.89,-.8,-.71,-.62,-.52,-.4,-.26,-.12,.02,.16,.3,.45,.6,.75,.9,1.06,1.22,1.4,1.6,1.82,2.05,2.3]
  .map(z=>[z,round(...CUT,z)*round(...TAIL,z)])
/** The same with fewer corners, for the middle distance. */
export const simpler=ledge.filter((_,i)=>i%2===0||i===ledge.length-1)

/** Parts of its width over which the blade's face climbs from the road, and over which the back runs out towards the houses. */
const FACE=[-1.16,-.42] as const,BACK=[-.35,1.7] as const
const ease=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
/** The height of a crest that a shovel cut off at its end. */
export const CUT_OFF=-.001
/** Parts of the way to the next heap within which such an end stands at its full height again. */
const SHEER=.5
/** How high the crest stands at `t` between two heaps. */
export const crestAt=(from:number,to:number,t:number)=>from<0||to<0?Math.max(0,from,to)*Math.sqrt(Math.min(1,(from<0?t:1-t)/SHEER)):from+(to-from)*t
/** A bank that has lain for days has sunk to this part of its height. */
const SETTLED=.76
/** Metres from the pavement up to the snow of a ledge that is `high` metres high, `z` parts of its width from its middle. */
export const upon=(high:number,z:number)=>high*(SETTLED+(1-SETTLED)*laden.value)*.95*ease(...FACE,z)*(1-ease(...BACK,z))-STEP*(1-ease(...FACE,z))*Math.min(1,high*8)

/** The ledge of snow that ploughs leave along a kerb, on Ultra: one low, long bank that lies over the kerb, white on its back and brown at its
 * foot. Its mounds, shoe prints and the lumps that rolled off it come from the place alone. Between the distances of `reach` it settles into
 * the roof that is left of any bank. */
export function ledgeMaterial(u:Winter,reach:V2,[[left],[top,peak],[right]]:readonly (readonly [number,number])[]){
  const one=float(1),grains=texture(u.grains.value)
  const at=varyingProperty('vec3','ledgeAt'),lie=varyingProperty('vec4','ledgeLie'),outward=varyingProperty('vec2','ledgeOutward'),facing=property('vec3','ledgeFacing'),shade=property('float','ledgeShade'),clean=property('float','ledgeClean'),ice=property('float','ledgeIce')
  const read=(uv:V2)=>grains.sample(uv) as unknown as Node<'vec4'>,still=(uv:V2)=>grains.sample(uv).level(float(0)) as unknown as Node<'vec4'>
  const rise=([a,b]:readonly [number,number],z:F)=>{const t=one.sub(z.sub(a).div(b-a).clamp(0,1));return one.sub(t.mul(t))}
  /** Shoe prints, one or none to a square, each its own way round: 1 at the bottom. */
  const prints=(p:V2)=>{
    const q=p.div(.61).toVar(),cell=floor(q).toVar(),own=still(cell.add(.5).div(256)).toVar(),turn=own.z.mul(6.28)
    const off=q.sub(cell).sub(.5).sub(own.xy.sub(.5).mul(.4)).mul(.61).toVar(),c=cos(turn),s=sin(turn)
    return one.sub(smoothstep(.55,1.3,length(vec2(off.x.mul(c).add(off.y.mul(s)).div(.15),off.y.mul(c).sub(off.x.mul(s)).div(.06))))).mul(step(.55,own.w))
  }
  /** Round lumps, one or none to a square: XY is how they slope, and Z how high they stand in metres. */
  const rolled=(p:V2)=>{
    const q=p.div(.53).toVar(),cell=floor(q).toVar(),own=still(cell.add(.5).mul(vec2(1,-1)).div(256)).toVar(),wide=own.z.mul(own.z).mul(.09).add(.11).toVar()
    const off=q.sub(cell).sub(.5).sub(own.xy.sub(.5).mul(.45)).mul(.53).div(wide).toVar(),inside=max(0,one.sub(dot(off,off))).toVar(),there=step(.62,own.w)
    return vec3(off.mul(inside).mul(-1.8),inside.mul(inside).mul(wide).mul(.45)).mul(there)
  }
  const positionNode=Fn(()=>{
    const from=attribute<'vec4'>('ridgeFrom','vec4'),to=attribute<'vec4'>('ridgeTo','vec4'),form=attribute<'vec4'>('ridgeForm','vec4')
    const along=positionGeometry.x,across=positionGeometry.z
    const away=smoothstep(reach.x,reach.y,length(mix(from,to,along).xz.sub(cameraPosition.xz))).toVar()
    // XYZ is the place and W how high the snow lies there over the ground.
    const spot=(t:F,z:F)=>{
      const side=mix(vec2(sin(form.x),cos(form.x)),vec2(sin(form.y),cos(form.y)),t).toVar(),crest=mix(from,to,t).toVar(),wide=mix(form.z,form.w,t)
      const sheer=max(from.w,to.w).max(0).mul(sqrt(min(1,select(from.w.lessThan(0),t,one.sub(t)).max(0).div(SHEER))))
      const high=select(min(from.w,to.w).lessThan(0),sheer,crest.w.max(0)).mul(laden.mul(1-SETTLED).add(SETTLED)).toVar()
      const place=crest.xz.add(side.mul(z).mul(wide)).toVar(),wander=still(place.div(256*2.7)).toVar(),broad=still(place.div(256*.74)).toVar()
      const bulk=min(1,high.mul(3.2)).toVar(),live=min(1,high.mul(8)).toVar(),drop=one.sub(smoothstep(KERB-.06,KERB+.03,z)).mul(STEP).toVar()
      // Every load stands a little farther out or in, and behind it feet decide how far the snow reaches.
      const set=z.add(wander.y.sub(.5).mul(.5).mul(bulk)).add(wander.x.sub(.5).mul(1.7).mul(z.clamp(0,1))).toVar()
      const face=smoothstep(FACE[0],FACE[1],set).toVar(),load=high.mul(wander.z.mul(.95).add(broad.x.mul(.45)).add(.25)).toVar()
      const body=face.mul(smoothstep(BACK[0],BACK[1],set).oneMinus()).mul(load).toVar()
      const roof=min(z.sub(left).div(top-left),float(right).sub(z).div(right-top)).max(0).mul(peak).mul(high)
      // Blocks of all sizes stick in the face. Measured across the ground they would hang down it like cloth, so the way up counts too.
      const up=place.add(side.mul(face.mul(load))).toVar(),large=block(up,11.5,.6,.8,1.5),small=block(up,4.6,-.8,.6,3)
      const blocks=large.sub(.34).max(0).mul(.42).add(small.sub(.33).mul(.15)).mul(smoothstep(-.2,1.2,z).mul(-.7).add(1)).mul(bulk).mul(min(1,body.mul(9)))
      // It hides the kerb, so its face runs on down to the road.
      const lies=body.add(blocks).add(drop.sub(one.sub(face).mul(STEP)).mul(live).mul(min(1,face.mul(3)))).add(fresh.mul(.03).mul(live))
      return vec4(place.x,crest.y.sub(drop).add(mix(lies.sub(.02),roof.sub(.05),away)),place.y,mix(lies.sub(.02),roof.sub(.05),away))
    }
    const here=spot(along,across).toVar(),up=normalize(cross(spot(along,across.add(.1)).sub(here).xyz,spot(along.add(.045),across).sub(here).xyz)).toVar()
    normalLocal.assign(mix(up.mul(sign(up.y)),vec3(0,1,0),.12))
    // Clods that broke off the face lie along its foot, large ones and twice as many small ones.
    const foot=smoothstep(-1,-1.15,across).toVar(),fallen=rolled(here.xz.mul(1.9).add(7)).z.mul(foot).mul(.62)
    const lump=rolled(here.xz).z.mul(foot.mul(.35).add(1)).add(fallen).mul(smoothstep(-1.75,-1.4,across)).mul(smoothstep(1.9,2.25,across).oneMinus()).mul(min(1,mix(from.w,to.w,along).mul(8))).mul(mix(smoothstep(.01,.07,here.w),smoothstep(-.05,-.03,here.w),foot)).mul(away.oneMinus()).toVar()
    outward.assign(mix(vec2(sin(form.x),cos(form.x)),vec2(sin(form.y),cos(form.y)),along))
    at.assign(here.xyz.add(vec3(0,lump,0)))
    lie.assign(vec4(here.w.add(lump),across,away,here.w.add(lump).add(smoothstep(KERB-.06,KERB+.03,across).mul(STEP))))
    return at
  })()
  const colorNode=Fn(()=>{
    // Seen from above a steep face has no room for lumps, and they would hang down it like cloth. So the way down counts as well.
    const p=at.xz.add(outward.mul(lie.w)).toVar(),pixel=length(fwidth(p)).toVar(),smooth=normalize(normalWorldGeometry).toVar(),close=one.sub(lie.z).toVar()
    const coarse=read(p.mul(9/256)).toVar(),fine=read(p.mul(61/256)).toVar(),old=read(p.mul(1.7/256)).toVar()
    // A plough leaves broken lumps, most of them towards the road. Where people step over it they are trodden down.
    const broken=crushed(p,dFdx(p),dFdy(p),pixel),rough=smoothstep(-.1,1.1,lie.y).mul(-.62).add(1).mul(fresh.mul(-.7).add(1)).mul(close).toVar(),open=broken.open.mul(rough).toVar()
    const high=lie.x.add(broken.high.mul(rough).mul(smoothstep(.07,.01,lie.x).mul(2).add(1))).add(coarse.x.sub(.5).mul(.022).add(fine.y.sub(.5).mul(.008)).mul(close)).toVar()
    // Its rim follows the lumps. Were it to end where it meets the ground, its corners would show.
    Discard(high.lessThan(mix(.016,0,lie.z)).and(lie.z.lessThan(.6)))
    const slope=coarse.zw.sub(.5).mul(.2).add(fine.xz.sub(.5).mul(.12)).add(broken.lean.mul(rough).mul(1.7)).toVar(),print=float(0).toVar()
    If(pixel.lessThan(.05),()=>{
      const near=smoothstep(.02,.05,pixel).oneMinus(),back=smoothstep(-.75,-.35,lie.y)
      print.assign(prints(p).mul(back))
      slope.addAssign(vec2(prints(p.add(vec2(.025,0))),prints(p.add(vec2(0,.025)))).mul(back).sub(print).mul(.7).mul(near).add(rolled(p).xy.negate().mul(near).mul(.7)))
    })
    const steep=one.sub(smooth.y).clamp(0,1),down=dot(slope,outward).mul(steep).toVar(),level=slope.sub(outward.mul(down))
    facing.assign(normalize(smooth.add(vec3(level.x,down,level.y))))
    // A closed sky has no sun to shape it, only a brighter side.
    shade.assign(facing.y.mul(.42).add(.62).mul(dot(facing.xz,u.sunDir.xz).mul(u.night.oneMinus()).mul(.3).add(1)).mul(print.mul(.14).oneMinus()).mul(open.mul(.85).add(1).clamp(.38,1.22)))
    // Wheels throw brown water at its foot, less of it the higher up. Feet carry grit over the rest, and where it is thin the stone shows.
    const front=smoothstep(-.45,.35,lie.y.add(old.x.sub(.5).mul(.7))).oneMinus(),low=smoothstep(.1,.36,lie.w.add(old.y.sub(.5).mul(.1)).add(coarse.y.sub(.5).mul(.07))).oneMinus()
    const thin=smoothstep(.004,.05,high).oneMinus(),grit=smoothstep(.86,.95,read(p.mul(150/256)).x.add(old.z.sub(.5).mul(.12)).add(front.mul(low).mul(.16))).mul(smoothstep(.002,.008,pixel).oneMinus())
    // What each plough brought lies in streaks along the road, and the dirt sinks between the lumps.
    const streak=smoothstep(.45,.62,read(vec2(lie.y.mul(4.3).add(old.x.mul(3)),old.w.mul(9)).div(256)).x.mul(.55).add(old.z.mul(.45))).mul(smoothstep(-.1,1.2,lie.y).oneMinus().mul(.8).add(.2))
    // Every snowfall and every load of sand left a layer, and the blade cut through them.
    const face=smoothstep(-.6,-.34,lie.y.add(old.y.sub(.5).mul(.16))).oneMinus().mul(smoothstep(.72,.92,smooth.y).oneMinus()).mul(close).toVar()
    // Lumps break them up, and only here and there one shows.
    const layer=smoothstep(.4,.72,read(vec2(p.x.add(p.y).mul(1.7),lie.w.mul(19).add(old.z.mul(4)).add(broken.high.mul(34))).div(256)).x).mul(smoothstep(.42,.62,old.w.mul(.6).add(coarse.w.mul(.4)))).mul(face).toVar()
    shade.mulAssign(layer.mul(-.12).add(1))
    const dirt=max(max(front.mul(low.mul(.92).add(.08)),thin.mul(.55)),max(smoothstep(.4,.75,old.w).mul(.2).add(print.mul(.18)),grit.mul(.6))).add(streak.mul(.22)).add(layer.mul(.34)).sub(open.mul(.3)).clamp(0,1).mul(fresh.mul(.85).oneMinus()).toVar()
    // Days of thaw and frost turn it to ice from the bottom.
    ice.assign(smoothstep(.05,.24,lie.w.add(old.x.sub(.5).mul(.16)).add(broken.high.mul(1.5))).oneMinus().mul(smoothstep(-.2,.4,lie.y).mul(-.75).add(1)).mul(fresh.oneMinus()).mul(close))
    clean.assign(one.sub(dirt.mul(.8)))
    const lit=u.night.mul(dirt).mul(-.34).add(1)
    return mix(mix(vec3(...SNOW),vec3(.43,.47,.5),ice.mul(.6)).mul(coarse.x.mul(.12).add(fine.x.mul(.1)).add(.88)),mix(vec3(.36,.32,.275),vec3(.13,.106,.084),front.mul(low)).mul(coarse.x.mul(.4).add(.8)),dirt).mul(lit)
  })()
  const material=new SheenMaterial(light=>{
    light.indirectDiffuse.mulAssign(streetFill(u,at))
    snowFill(light,clean,u)
    addLamplight(light,at,vec3(0,1,0))
    light.indirectDiffuse.mulAssign(shade)
    light.directDiffuse.mulAssign(shade)
  })
  return steady(Object.assign(material,{loose:true,roughness:.93,roughnessNode:mix(.93,.38,ice.mul(clean)),metalness:0,positionNode,colorNode,normalNode:normalize(cameraViewMatrix.mul(vec4(facing,0)).xyz)}))
}
