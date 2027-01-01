import type {Node} from 'three/webgpu'
import {abs,cos,cross,dFdx,dFdy,dot,exp,float,floor,fract,fwidth,hash,length,max,mix,mx_noise_float,normalViewGeometry,normalize,positionView,positionViewDirection,select,sign,sin,smoothstep,step,varyingProperty,vec2,vec3} from 'three/tsl'
import {ink} from '../../render/dress.js'
import {initialLevel} from '../../render/levels.js'
import {smallCrowd} from './budget.js'
import {clothRoll,darkHair,legCloth,eyeRoll,hairRoll,skinTint,strands,type Flesh} from './flesh.js'
import {stuffs,type Stuff} from './body/clay.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Phones and the lower steps keep one plain surface for all of a person. Ask when the material is made. */
export const fine=()=>!initialLevel.compact

/** Where a point is on the body at rest, and how sharply it is bent there, or minus the base red on close skin. Folds keep their place as the body moves. */
export const rest=varyingProperty('vec4','personRest')
/** The material and a seed for fabric folds. Skin ranges from −¼ under facial hair to +¼ on the most translucent skin. */
export const kind=varyingProperty('vec2','personKind')

/** Tilt the surface by how a height in metres changes along the body at rest and across the strands of hair.
 * These slopes are exact. That of `bumps` is the same in each four pixels, so it is only for what is wide or faint. */
function sloped(at:V3,along:V3,combed:F,bumps:F){
  const n=normalViewGeometry,x=dFdx(positionView),y=dFdy(positionView),a=cross(y,n).toVar(),b=cross(n,x),area=dot(x,a).toVar()
  const over=(d:typeof dFdx)=>dot(along,d(at)).add(d(strands.x).mul(combed)).add(d(bumps))
  const slope=a.mul(over(dFdx)).add(b.mul(over(dFdy))).mul(sign(area)).div(max(abs(area),1e-8))
  return normalize(n.sub(slope)) as V3
}

/** Cloth buckles across a limb where it bends and hangs in pleats where it is free, hair is cut into strands,
 * and skin, denim, wool and nylon each shine in their own way. */
export function surface(){
  const {xyz:at,w:bend}=rest,stuff=kind.x.toVar()
  const share=(...names:Stuff[])=>names.map(name=>select(abs(stuff.sub(stuffs[name])).lessThan(.5),float(1),float(0)) as F).reduce((a,b)=>a.add(b))
  const [cloth,shell,denim,knit,wool,curls,skin]=(['cloth','shell','denim','knit','wool','curls','skin'] as const).map(name=>share(name).toVar())
  // How much of this is an animal, and how long its coat is.
  const fur=step(stuffs.fur-.5,stuff).toVar(),shaggy=fur.mul(stuff.sub(stuffs.pelt).negate().clamp(0,1)).toVar()
  const soft=cloth.add(denim).add(knit).add(wool).toVar(),worn=soft.add(shell).toVar(),hair=share('hair').add(curls).add(fur).toVar(),haired=hair.greaterThan(.5)
  // Metres in one pixel, and across the strands on hair. Every pattern goes before it is too fine to draw.
  const grain=select(haired,fwidth(strands.x),length(fwidth(at))).toVar(),seen=(size:number)=>smoothstep(size*.22,size*.55,grain).oneMinus()
  const p=at.add(vec3(kind.y.mul(3.7),0,kind.y.mul(1.9))).toVar()
  // Strands keep their number all the way down. Curls swing from side to side.
  const swing=sin(at.y.mul(420).add(strands.x.mul(160)).add(sin(at.y.mul(73)).mul(2))).mul(curls).mul(.003)
  const number=strands.x.add(swing).toVar()
  const down=mix(at.y,strands.y.mul(3),fur).toVar()
  const lock=(size:number,steps:number)=>vec3(number.div(size).add(sin(down.mul(23)).mul(.4)),down.mul(steps),kind.y)
  const broad=mx_noise_float(select(haired,lock(.0075,9),p.mul(mix(vec3(45),vec3(6.5,5,6.5),worn)))).toVar()
  // The three existing noise fields also carry face detail on Ultra.
  // Stretch the fine grain down the lip and beard, leaving the cheeks round.
  const close=initialLevel.deep&&!smallCrowd()
  const jaw=close?skin.mul(smoothstep(1.544,1.56,at.y).oneMinus()).toVar():float(0)
  const detail=close?vec3(690,620,620):vec3(820)
  const small=mx_noise_float(select(haired,lock(.0019,14),p.mul(mix(detail,vec3(17,12,17),worn)))).toVar()
  // Keep the coordinates continuous at the change of scale. A rising
  // frequency multiplied by an absolute coordinate aliases at the border.
  const speck=p.mul(mix(close?vec3(360):vec3(640),vec3(150,95,150),worn))
  const pigment=close?speck.sub(vec3(0,at.y.sub(1.558).min(0).mul(249).mul(skin),0)):speck
  const fleck=mx_noise_float(select(haired,lock(.0007,20),pigment)).toVar()

  // Two families of folds cross a limb aslant, and one gives way to the other. Thick cloth folds wide, and nylon narrow.
  const width=float(close?74:118).mul(cloth).add(denim.mul(close?74:104)).add(knit.mul(84)).add(wool.mul(68)).add(shell.mul(132)).toVar()
  const legs=close?legCloth(cloth.add(denim).add(wool),at.y).toVar():undefined
  const depth=cloth.mul(close?.56:1).add(denim.mul(close?.59:.95)).add(knit.mul(.72)).add(wool.mul(.8)).add(shell.mul(.9))
  const deep=legs?depth.mul(legs.mul(-.28).add(1)).toVar():depth
  // Inside a bent elbow, knee or hip cloth bunches up, and on the other side it is pulled flat. Legs bend back, all else forward.
  const inside=smoothstep(-.04,.04,at.z.mul(select(at.y.lessThan(.8),float(1),float(-1))))
  const crumpled=strands.x.mul(10).mul(worn).mul(smoothstep(.003,.05,bend).mul(mix(-.72,1.1,inside)).add(1)).mul(small.mul(2.1).add(.8).clamp(0,1.7)).toVar(),hung=strands.y.mul(worn).toVar()
  const share1=smoothstep(-.12,.2,small).toVar(),pleats=smoothstep(-.3,.3,small)
  const crease=(way:V3,warp:F,size:F)=>{
    const phase=dot(p,way).mul(width).add(warp).toVar(),crest=exp(cos(phase).sub(1).mul(1.9)).toVar()
    return {crest,along:way.mul(crest.mul(sin(phase)).mul(-1.9).mul(width).mul(size)) as V3}
  }
  const one=crease(vec3(.62,1,.5),broad.mul(8),share1),two=crease(vec3(-.95,.86,-.6),broad.mul(-5).add(small.mul(3.4)),share1.oneMinus())
  const pleat=crease(vec3(.78,.05,.72),broad.mul(3.6),pleats)
  const near=seen(.055).mul(.0052).mul(deep).toVar()
  const folds=one.along.add(two.along).mul(crumpled).add(pleat.along.mul(hung).mul(1.3)).mul(near)
  const lit=mix(two.crest,one.crest,share1).sub(.42).mul(crumpled).add(pleat.crest.sub(.42).mul(hung)).mul(deep).mul(seen(.055)).toVar()

  // Threads: a plain weave, the slanted ribs of denim, the columns of a knit and the crinkle of nylon.
  const stitch=vec2(at.x.add(at.z.mul(.7)),at.y.sub(at.z.mul(.7))).toVar()
  const [warp,weft]=[stitch.x.mul(850).toVar(),stitch.y.mul(850).toVar()],woven=cloth.mul(seen(.0036)).toVar()
  const weave=sin(warp).mul(sin(weft)).mul(woven).toVar()
  const ribs=stitch.x.add(stitch.y).mul(2100).toVar(),ribbed=denim.mul(seen(.0021)).toVar(),twill=sin(ribs).mul(ribbed)
  const column=stitch.x.mul(1250).toVar(),loops=sin(column).toVar(),row=at.y.mul(1900).add(abs(loops).mul(2.2)).toVar(),looped=knit.mul(seen(.0032)).toVar()
  const knitted=abs(loops).mul(sin(row).mul(.35).add(.65)).sub(.4).mul(looped)
  const threads=vec3(1,0,.7).mul(cos(warp).mul(sin(weft)).mul(woven).mul(.1).add(sign(loops).mul(cos(column)).mul(looped).mul(.42)))
    .add(vec3(0,1,-.7).mul(sin(warp).mul(cos(weft)).mul(woven).mul(.1))).add(vec3(1,1,0).mul(cos(ribs).mul(ribbed).mul(.19))).add(vec3(0,1,0).mul(abs(loops).mul(cos(row)).mul(looped).mul(.3)))
  // The side seam of trousers, shirts and coats.
  const seam=smoothstep(.0011,.0032,abs(at.z.add(.004))).oneMinus().mul(worn.sub(knit)).mul(seen(.007)).mul(smoothstep(.1,.13,abs(at.x)))
  const edge=dot(normalViewGeometry,positionViewDirection).clamp(0,1).oneMinus().toVar()

  // Locks, strands and single hairs. Where some are missing, the finest show first.
  const far=broad.mul(seen(.02)).toVar(),mid=small.mul(seen(.0055)).toVar(),thin=fleck.mul(seen(.0022)).toVar()
  // At arm’s length, let the fine strands carry more of the colour.
  // Keep the broad pattern for fur and leave the coverage unchanged.
  const bundle=far.mul(.5).add(mid.mul(.33)).add(thin.mul(.17))
  const strand=(close?mix(far.mul(.13).add(mid.mul(.4)).add(thin.mul(.28)),bundle,fur):bundle).mul(1.1).mul(hair).toVar()
  const cover=far.mul(.22).add(mid.mul(.45)).add(thin.mul(.33)).add(.53).sub(strands.y).mul(6).clamp(0,1)
  // A long coat is locks that lie over each other like tiles, each dark at the root. Single hairs fray their tips,
  // because clean ones look like scales. Those that a pixel can still hold have to do it.
  const wavy=strands.x.add(broad.mul(.005)).toVar(),fray=mid.mul(.7).add(thin.mul(.4)).toVar()
  const tiles=(wide:number,long:number,seed:number)=>{
    const across=wavy.div(wide).add(seed),column=floor(across).toVar(),c=fract(across).sub(.5),c2=c.mul(c).toVar()
    const along=strands.y.div(long).add(hash(column.add(seed*99))).add(c2.mul(3.4)).add(fray).toVar(),t=fract(along).toVar()
    return t.sub(.5).mul(.5).sub(t.oneMinus().pow(4).mul(.3)).add(hash(column.mul(57).add(floor(along)).add(seed*99)).sub(.5).mul(.34)).sub(c2.mul(c2).mul(3)).mul(seen(wide))
  }
  const long=tiles(.0125,.075,1).mul(.26).add(tiles(.0068,.05,5).mul(.2)).add(mid.mul(.24)).add(thin.mul(.2)).add(far.mul(.1))
  const coat=mix(mid.mul(.14).add(thin.mul(.14)).add(far.mul(.05)),long,shaggy).mul(fur).toVar()
  // Skin stores the amount of pigment in the same channel as stubble.
  // Above the lip it breaks into sparse freckles across the nose and cheeks.
  const grainOfSkin=close?mix(small,fleck,jaw.mul(strands.y.mul(3.2).clamp(0,1))):small
  const pores=grainOfSkin.mul(skin).mul(seen(close?.0035:.0028)).toVar()
  const shave=fleck.mul(seen(.0035)).mul(.9).add(.45).clamp(0,1)
  const mark=close?mix(smoothstep(.39,.61,fleck).mul(seen(.006)).mul(.56),
    shave.mul(.94).sub(pores.mul(.22)).clamp(0,.95),jaw):shave
  const shaved=mark.mul(strands.x).mul(skin)
  // Denim is pale where it rubs, and wool and jersey are never one colour.
  const fold=lit.clamp(-.5,.7)
  const rubbed=denim.mul(fold.mul(.17).add(broad.mul(.16)).add(fleck.mul(.11).mul(seen(.011))))
  // In direct sunlight the skylight fills most of the shadow in a fold.
  // Keep the contrast in the cloth where it actually bunches up.
  const tone=(close?fold.mul(.93):lit.mul(.42)).add(rubbed).add(fleck.mul(seen(.011)).mul(cloth.mul(.09).add(knit.mul(.12)).add(wool.mul(.24)))).add(weave.mul(.07)).add(twill.mul(.13)).add(knitted.mul(.3)).sub(seam.mul(.34))
    .add(strand.mul(1.25).mul(fur.oneMinus())).add(coat).add(pores.mul(close?.23:.05)).sub(shaved.mul(4)).add(edge.pow(3).mul(soft).mul(wool.add(knit).mul(.3).add(.22))).add(1)
  // Leave room for sunlight on the lightest skin. The same pigment
  // goes on exposed arms and hands as under the cap.
  const portrait=initialLevel.crowd===2&&!smallCrowd()
  const blush=(close?vec3(.044,-.021,-.016):vec3(.05,-.045,-.05)).mul(broad).mul(skin).mul(seen(.06))
  const tint=portrait?blush.add(tone.mul(skinTint(skin))):blush.add(tone)
  const combed=cos(strands.x.mul(close?1460:840).add(broad.mul(9))).mul(close?.22:.4).mul(seen(close?.0043:.0075)).add(cos(strands.x.mul(2300).add(small.mul(7))).mul(.2).mul(seen(.0026))).mul(hair.sub(fur)).add(mid.add(thin).mul(.45).mul(fur))
  const bumps=pores.mul(close?.000135:.00006).sub(seam.mul(.0005)).add(small.mul(shell).mul(.0012))
  // Under the nose and around the lips, light comes through the soft
  // tissue from either side. Use the rest pose so it follows the smile.
  const mouth=close?smoothstep(1.51,1.53,at.y).mul(smoothstep(1.555,1.58,at.y).oneMinus())
    .mul(smoothstep(.021,.046,abs(at.x)).oneMinus()).mul(smoothstep(.073,.104,at.z.negate())):undefined
  const locks=hair.sub(fur)
  const wet=share('wet').toVar()
  const extraRoll=close?hairRoll(ink.g,locks).add(eyeRoll(wet,at.y)).add(clothRoll(ink.g,worn)):undefined
  const warmth=close?stuff.mul(4).clamp(0,1).mul(skin).toVar():undefined
  return {
    tint,worn:close?worn:undefined,
    normalNode:sloped(at,folds.add(threads),combed,bumps),
    roughnessNode:soft.mul(close?.98:.92).add(shell.mul(.52)).add(hair).add(skin.mul(close?.62:portrait?.43:.52).add(pores.mul(.12))).add(share('hard').mul(.42)).add(wet.mul(.1)).add(weave.mul(.06)),
    /** The share of a pixel that hair fills. Everything else is whole. */
    cover:select(haired.and(fur.lessThan(.5)),cover,float(1)),
    flesh:{skin,hair,warmth,mouth,extraRoll,legCloth:legs,darkHair:close?darkHair(ink.g,locks).toVar():undefined,complexion:close?bend.negate():undefined,bare:close?smoothstep(-.25,0,stuff):undefined,strand:mix(strand,coat.mul(1.6),fur).add(.5).clamp(0,1).toVar()} satisfies Flesh,
  }
}
