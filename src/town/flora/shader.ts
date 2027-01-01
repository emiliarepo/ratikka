import {standing} from '../../render/standing.js'
import {ConstantAlphaFactor,CustomBlending,DoubleSide,NormalBlending,OneFactor,ZeroFactor,type Texture} from 'three'
import {PhysicalLightingModel,type LightingModelDirectInput,type Node,type NodeBuilder,type TextureNode} from 'three/webgpu'
import {Fn,If,atan,attribute,cameraPosition,cameraViewMatrix,clamp,dFdx,dFdy,diffuseColor,distance,dot,float,floor,fract,fwidth,instanceColor,inverseSqrt,length,log2,
  max,min,mix,mod,modelViewMatrix,normalGeometry,normalView,normalize,output,positionGeometry,positionWorld,property,positionViewDirection,referenceAttribute,saturate,
  select,sign,sin,smoothstep,step,uv,varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {SkyUniforms} from '../../render/weather.js'
import {bareReach,grows,initialLevel} from '../../render/levels.js'
import {streetFill} from '../../render/street-sky.js'
import {raised} from '../../render/dress.js'
import {inWorld,type LampSum} from '../../render/gpu/lamp-sum.js'
import {SheenMaterial,type Light} from '../../render/gpu/lit.js'
import {rime} from '../../render/frost.js'
import {NEEDLES,frosts} from '../../render/rime.js'
import {blow,wind} from '../../render/wind.js'
import {number,steady,triple} from '../../render/gpu/nodes.js'
import {reaches} from './leaves.js'

type F=Node<'float'>
type V3=Node<'vec3'>
export {bareReach,grows}
/** High has fewer and wider twigs than Ultra, as if every tree stood so many times further away. */
export const sparing=()=>initialLevel.deep?1:1.5
/** Metres from the eye over which grown shrubs go down and their pictures come up. */
export const LOW_FADE=[32,43] as const
/** How much of a grown tree the flat picture has replaced, `away` metres from the eye. Its leaves go one by one over the last 16 metres of its reach,
 * and neighbours do not change at once. In a dense wood the reach is short and all of this shrinks along with it. Otherwise it would begin behind
 * the eye, and the picture would stand around a trunk that one can touch. */
export function bareTrade(u:Pick<FloraUniforms,'reach'>,phase:F,away:F){
  const tight=min(u.reach.div(52),1),end=u.reach.sub(fract(phase).mul(12).mul(tight))
  return smoothstep(end.sub(tight.mul(16)),end,away)
}
/** How far a tree is turned about its trunk. `makeTile` turns the whole trees by the same rule. */
export const turnOf=(phase:F)=>fract(phase.mul(1.37)).mul(Math.PI*2)
/** `eye` holds the eye in x and z, and in y how far the near crowns reach. */
export const floraUniforms=(sky?:SkyUniforms)=>({sky,canopyLight:triple(1.34,1.36,1.38),eye:triple(),shrubRadius:number(),time:number(),autumn:number(),broadleaf:number(1),
  /** The share of its leaves that a grown tree has, and how large they are. */
  leaves:number(1),leafSize:number(1),
  /** Where grown trees end. They have as few and as wide twigs as if they stood so many times further away. */
  reach:number(bareReach()),sparing:number(sparing()),
  /** 1 where the shrubs near the eye are grown leaf by leaf. */
  low:number(),
  /** 1 while a whole year goes by. The trees keep the green of summer in their own colour then. */
  passing:number(),
  /** Goes up with every other sheet of leaves. */
  sheet:number(),
  /** One where crowns are shaded inside, as on phones with sun shadows. */
  depth:number()})
export type FloraUniforms=ReturnType<typeof floraUniforms>
/** Near crowns fade `out` where their proxies come `in`. Shrubs just end. */
export type Fade='out'|'in'|'shrub'

const grey=(c:V3)=>dot(c,vec3(.3,.59,.11))
/** Whether a picture shows a shrub, which stands in the open light like a hedge. */
const shrub=(cell:F)=>step(3.5,cell).mul(step(cell,4.5))
const up=()=>cameraViewMatrix.mul(vec4(0,1,0,0)).xyz

/** How bright the leaves are painted here, before their tint. */
export const spray=property('float','floraSpray')
/** 1 on the trunk and boughs, and 0 on leaves. */
export const wood=property('float','floraWood')
/** How much of the sun gets down into the furrows of the bark. */
export const sunk=property('float','floraSunk')
/** How much of the light from a spray in winter comes from its needles, and not from the snow on them. */
export const needled=property('float','floraNeedled')

/** Snow has more blue than green, and painted needles two fifths less. Only winter has snow. */
export const needleShare=(rgb:V3,broadleaf:F)=>max(broadleaf,saturate(rgb.g.sub(rgb.b).div(max(rgb.g,.001)).mul(2.5)))
/** Light that has passed other needles is a warm green. Snow on them keeps the colour of the sky. */
export const needleShade=(share:F,open:F,depth:F)=>
  mix(vec3(1),vec3(4.4,4.6,2.5),depth.mul(max(open.oneMinus(),.2)).mul(share)).mul(mix(vec3(1),vec3(1.07,1.1,.84),share))

/** A leaf that is drawn as one. */
export interface Blade {
  /** 1 on a leaf, and 0 on wood and needles. */
  is:F
  /** Out of its glossy side, as the eye sees it, and 1 or -1 by whether that is the side one looks at. */
  upper:V3
  seen:F
  /** From 0 nearby to 1 where a leaf is too small to have a side. */
  far:F
  /** 1 on a vein, which lets hardly any light through. */
  vein:F
  /** On a hedge, a shrub or a weed. It stands in the open light, and has no crown around it whose shade would have to be made up for. */
  low?:boolean
  /** In a crown that knows its own shade: what `shadeIn` found at this place, as the eye sees it. `alone` is the share of the sun's shade that comes from
   * there and not from the shadow map, and `needles` is 1 on a conifer. */
  crown?:{from:V3;mean:F;alone:number;needles:F;/** How much light the leaves of the kind let through beside those of others (`sheerOf`). */sheer:F}
  /** What the wood around a tree far away leaves of the sun and of the sky at this place (`crowdOf`). Nearby the map of the sun and the traced light know it. */
  wood?:{sun:F;sky:F}
  /** On a weed, which stands down in the lawn and has no more of the sky than the grass around it. */
  weed?:boolean
  /** 1 on a petal, which has none of the green of a leaf in it: light that comes through keeps its colour. */
  bloom?:F
}
/** The same for a leaf of a tree: it glows against the sun, but no more than real ones do. */
const GLOW=vec3(1.2,1.12,.6)
/** In autumn a leaf has lost the green that keeps the red. */
const GOLDEN=vec3(1.62,1.24,.42)
/** What a leaf lets through, as shares of what it throws back. It keeps the blue and most of the red. */
const THROUGH=vec3(1.85,1.65,.75)
/** The square of the light of a lamp at which it still gets through half of the leaves on its way, some eight metres off. */
const CLOSE=12
/** What a leaf there gets from the lit leaves around it and through its own blade, whichever way it faces. The square of the way makes a loose birch
 * glow to its middle and a dense linden only at its edge. */
const LAMPLIT=vec3(4.6,4,1.8)

/** How many times as much of it that is as the light that comes through a golden leaf, which has nearly the same colour. */
const LAMPLIT_TO_GLOW=3.2
/** The share of the sky behind a thin edge of a crown that comes through its leaves in autumn, and how much more of it right around a low sun. */
const SKYLIT=.55,HALO=.9

/** Leaves let some of the sun through and take most of the sky from above. */
export class LeafLight extends PhysicalLightingModel {
  readonly seesThrough=true
  /** 1 on wood, whose shade is soft at its edge, and 0 on leaves. */
  readonly bark=wood
  private sun:V3|undefined
  constructor(private readonly u:FloraUniforms,private readonly cell:F,private readonly height:F,private readonly fine:boolean,private readonly projected:boolean,private readonly blade?:Blade){super()}
  override direct({lightDirection,lightColor}:LightingModelDirectInput,builder:NodeBuilder){
    const toLight=lightDirection as unknown as V3,colour=lightColor as unknown as V3,{cell,u}=this
    this.sun??=toLight
    const facing=saturate(dot(normalView,toLight)).toVar()
    // A thin, backlit spray passes some of the shadow-filtered sunlight.
    // Exclude bark and bare deciduous sprays.
    const through=saturate(dot(toLight,positionViewDirection).negate()).toVar()
    // Cells 0..4 are birch, linden, pine, spruce and shrub.
    const needles=step(2,cell).mul(step(cell,3)),leaf=step(cell,4).mul(max(needles,u.broadleaf)).mul(wood.oneMinus())
    // The thin edges of a spray pass light even when the sun is off to one side.
    // Much less passes through a needle cluster or the dense centre of a crown.
    const thin=smoothstep(.012,.15,spray).toVar()
    const low=smoothstep(.04,.57,dot(toLight,up())).oneMinus()
    const rim=low.mul(through).mul(thin).mul(2.8)
    const scatter=leaf.mul(mix(1,.38,needles)).mul(needled).mul(thin).mul(through.mul(through).mul(2.3).add(.32).add(rim))
    // The leaves of a real crown face every way. A picture has one side, which would catch all of the sun or none.
    const caught=this.projected&&!initialLevel.compact?mix(facing,initialLevel.deep?facing.mul(.6).add(.18):facing.mul(.36).add(.3),leaf):facing
    const lit=vec3(caught).mul(mix(1,mix(.78,1.09,thin),leaf)).add((this.blade?.bloom?mix(vec3(1,1.12,.44),vec3(1),this.blade.bloom):vec3(1,1.12,.44)).mul(scatter)).toVar()
    if(this.blade){
      // The side that the sun shines on is a dull green, and the other one glows. So bright and dark leaves lie side by side.
      const {is,upper,seen,far,vein}=this.blade,slant=dot(upper,toLight).toVar(),front=step(0,slant.mul(seen)).toVar()
      const {crown}=this.blade,glow=crown?mix(mix(GLOW,GOLDEN,u.autumn).mul(crown.sheer),vec3(.3,.34,.12),crown.needles):this.blade.bloom?mix(THROUGH,vec3(1.45),this.blade.bloom):THROUGH
      const single=mix(glow.mul(vein.mul(-.55).add(1)),vec3(1),front).mul(slant.abs())
      const crowd=vec3(crown?float(.5):(this.blade.weed?saturate(dot(up(),toLight)):facing).mul(.36).add(.3)).add(glow.mul(through.mul(through).mul(.42)))
      lit.assign(mix(lit,mix(single,crowd,far).mul(crown?mix(1,reaches(crown.from,crown.mean,toLight),this.sun===toLight?crown.alone:.6):1),is))
      // Snow on a spray hides the sun behind it.
      if(crown)lit.mulAssign(needled.oneMinus().mul(is).mul(through).mul(.7).oneMinus())
      if(initialLevel.deep&&this.sun===toLight)lit.mulAssign(sunk)
      // Only the upper side is glossy.
      const gleam=saturate(dot(upper,normalize(toLight.add(positionViewDirection)))).pow(26).mul(front).mul(step(0,seen)).mul(slant.abs())
      ;(builder.context as {reflectedLight:Light}).reflectedLight.directSpecular.addAssign(colour.mul(gleam.mul(.075).mul(far.oneMinus()).mul(is)))
    }
    if(this.blade?.wood&&this.sun===toLight)lit.mulAssign(this.blade.wood.sun)
    // Right by a street lamp the light goes on through the outer leaves of a crown in autumn.
    const glows=initialLevel.passes===3&&this.sun!==toLight&&!this.blade?.low?leaf.mul(shrub(cell).oneMinus()).mul(needles.oneMinus()).mul(u.autumn).toVar():undefined
    // That ends some ten metres from the lamp and on the way through the crown, whose far side stays dark. Each leaf keeps its own yellow.
    if(glows){
      const strong=dot(colour,vec3(.2126,.7152,.0722)).toVar(),close=strong.mul(strong).div(strong.mul(strong).add(CLOSE)).toVar()
      const crown=this.blade?.crown,way=crown?reaches(crown.from,crown.mean,toLight):facing.mul(.7).add(.3)
      lit.assign(mix(lit,lit.mul(close.mul(1.7).add(.55)).mul(way).add(LAMPLIT.mul(close).mul(way.mul(way))),glows))
    }
    if(this.projected){
      // A single sheet casts no shade on itself. At a low sun most of
      // the direct beam reaches only the outer leaves and the treetop.
      const core=smoothstep(.66,.97,this.height).oneMinus()
      const shelter=core.mul(facing.oneMinus().mul(.49).add(.51))
      lit.mulAssign(float(1).sub(shelter.mul(leaf).mul(low.mul(.41).add(.57))))
    }
    const {reflectedLight}=builder.context as {reflectedLight:Light}
    reflectedLight.directDiffuse.addAssign(colour.mul(lit).mul(diffuseColor.rgb).div(Math.PI))
  }
  /** What `direct` makes of a lamp, for a leaf or twig that is drawn as one. All that the lamps have in common stands before the first of them: a crown by night has
   * many layers of leaves, each with twenty lamps around it. */
  lamps():LampSum|undefined{
    const {blade,u,cell}=this
    if(!blade||this.projected)return
    const {crown,is,seen}=blade,v=inWorld(positionViewDirection).toVar(),upper=inWorld(blade.upper).toVar(),upright=dot(upper,v).toVar(),away=blade.far.toVar()
    const needles=crown?.needles??float(0),glow=crown?mix(mix(GLOW,GOLDEN,u.autumn).mul(crown.sheer),vec3(.3,.34,.12),needles):blade.bloom?mix(THROUGH,vec3(1.45),blade.bloom):THROUGH
    const from=crown&&inWorld(crown.from).toVar(),clear=blade.vein.mul(-.55).add(1).toVar(),held=crown?needled.oneMinus().mul(is).mul(.7).toVar():float(0),glossy=step(0,seen).mul(away.oneMinus()).mul(is).mul(.075).toVar()
    const glows=crown?step(cell,1.5).mul(u.broadleaf).mul(wood.oneMinus()).mul(u.autumn).toVar():undefined
    return {colour:diffuseColor.rgb.div(Math.PI),own:diffuseColor.rgb.mul(glow).div(Math.PI).toVar(),take(l,met,light){
      const facing=saturate(met).toVar(),along=dot(l,v).toVar(),through=saturate(along.negate()).toVar(),slant=dot(upper,l).toVar(),edge=slant.abs().toVar(),front=step(0,slant.mul(seen)).toVar()
      const open=crown?float(.5):(blade.weed?saturate(l.y):facing).mul(.36).add(.3)
      const body=mix(front.mul(edge),open,away).toVar(),own=mix(front.oneMinus().mul(edge).mul(clear),through.mul(through).mul(.42),away).toVar()
      if(crown&&from){
        const shade=mix(1,reaches(from,crown.mean,l),.6).mul(held.mul(through).oneMinus()).toVar()
        body.mulAssign(shade)
        own.mulAssign(shade)
        if(glows)If(glows.greaterThan(0),()=>{
          const strong=dot(light(),vec3(.2126,.7152,.0722)).toVar(),close=strong.mul(strong).div(strong.mul(strong).add(CLOSE)).toVar(),way=reaches(from,crown.mean,l).toVar()
          const more=mix(1,close.mul(1.7).add(.55).mul(way),glows).toVar()
          body.mulAssign(more)
          own.assign(own.mul(more).add(close.mul(way).mul(way).mul(glows).mul(LAMPLIT_TO_GLOW).div(crown.sheer.max(.1))))
        })
      }
      const shines=saturate(slant.add(upright).mul(inverseSqrt(max(along.add(1).mul(2),1e-6)))).pow(26).mul(front).mul(edge).mul(glossy)
      return {body:mix(facing,body,is),own:own.mul(is),gloss:vec3(shines)}
    }}
  }
  override start(builder:NodeBuilder){
    super.start(builder)
    const {reflectedLight:light}=builder.context as {reflectedLight:Light},{u,cell}=this,crown=this.blade?.crown,before=crown&&light.indirectDiffuse.toVar()
    If(u.depth.greaterThan(0),()=>{
      // Gaps between the sprays and the underside of the crown see little light.
      const open=mix(.8,1.12,smoothstep(.015,.11,spray)).mul(mix(.9,1.05,smoothstep(.12,.85,this.height)))
      const share=mix(1,open,u.depth).toVar()
      light.directDiffuse.mulAssign(share)
      light.indirectDiffuse.mulAssign(share)
    })
    if(u.sky){
      const fill=streetFill(u.sky,positionWorld).toVar()
      light.indirectDiffuse.mulAssign(fill)
      if(initialLevel.compact&&this.projected){
        const near=smoothstep(30,48,distance(positionWorld.xz,cameraPosition.xz)).oneMinus()
        const day=u.sky.sunBright.mul(near).mul(step(cell,1)).mul(u.broadleaf)
        light.indirectDiffuse.addAssign(diffuseColor.rgb.mul(vec3(.073,.092,.064)).mul(day))
      }
      // Each leaf hides most of the sky from the next, so a crown has little of its cold shine.
      light.indirectSpecular.mulAssign(this.blade?mix(.6,this.blade.far.mul(-.3).add(.75),this.blade.is):mix(initialLevel.compact?.35:.6,.24,step(cell,4)))
      // Bark under a crown sees the lit ground well before it sees the sky.
      light.indirectDiffuse.addAssign(vec3(.03,.024,.018).mul(wood).mul(u.sky.sunBright).mul(fill))
    }
    if(!this.sun)return
    // Even in rain the brightest sky is toward the sun. Keep the
    // directional component broad and let skylight reach the underside.
    const open=saturate(dot(normalView,this.sun).mul(.56).add(.47).add(dot(normalView,up()).mul(.28))).toVar()
    const {indirectDiffuse:sky}=(builder.context as {reflectedLight:Light}).reflectedLight
    const grey=vec3(dot(sky,vec3(.24,.62,.14)))
    sky.assign(mix(sky,grey,float(.39).sub(open.mul(.21))).mul(this.blade?.weed?vec3(1):mix(vec3(.80,.84,.86),this.u.canopyLight,open)))
    If(u.depth.greaterThan(0),()=>{
      // Light passes from leaf to leaf, so summer shade stays a deep green.
      const needles=step(2,cell).mul(step(cell,3)),bright=smoothstep(.3,.6,spray)
      sky.mulAssign(mix(vec3(1),vec3(1.9,2.1,1.4),u.depth.mul(bright.oneMinus()).mul(step(cell,4)).mul(needles.oneMinus()).mul(open.oneMinus())))
    })
    // The picture gives a leaf the light that comes from one side. A weed is thin and stands between the blades, which are green and shade the other side.
    // Its flowers stand above them. A white one that lost its red to the grass was turquoise in the shade.
    const bloom=this.blade?.bloom??float(0)
    if(this.blade?.weed&&u.sky)sky.mulAssign(mix(vec3(1),mix(vec3(.62,.78,.85),vec3(.75),bloom),u.sky.traced))
    // Light bounced from the surrounding autumn leaves reaches the shaded
    // side of the crown as well. Keep the sky on bark and evergreen needles.
    const deciduous=step(cell,1).mul(u.autumn).mul(wood.oneMinus())
    sky.mulAssign(mix(vec3(1),vec3(2.15,1.31,.61),deciduous.mul(open.oneMinus())))
    // Where the crown itself is traced, a leaf shows what falls on its back too. It lets through about as much as it throws back, and greener.
    if(u.sky&&initialLevel.passes===3&&!this.blade?.low)sky.mulAssign(mix(vec3(1),vec3(1.7,2.1,1.1),u.sky.traced.mul(shrub(cell).oneMinus()).mul(wood.oneMinus()).mul(max(step(2,cell).mul(step(cell,3)),u.broadleaf)).mul(step(2,cell).mul(step(cell,3)).mul(-.6).add(1))))
    if(this.projected&&u.sky&&!initialLevel.compact){
      // Distant stands lose contrast behind the first wooded headland.
      // The denser air at the foot of the trees leaves the crown in sun.
      const d=distance(positionWorld,cameraPosition)
      const day=smoothstep(.06,.31,u.sky.sunDir.y).mul(u.sky.mist.oneMinus())
      const high=smoothstep(.33,.91,this.height)
      const land=smoothstep(230,470,d).mul(day)
      const veil=smoothstep(525,1220,d).mul(land).mul(mix(.36,.14,high))
      sky.addAssign(u.sky.hazeTint.mul(vec3(.56,.79,.96)).mul(veil))
      light.directDiffuse.mulAssign(mix(1,mix(.51,1.56,high),land))
    }
    // The shade of a crown is light that has passed other leaves. It is green, and not the blue of the sky.
    const evergreen=step(2,cell).mul(step(cell,3)),leafy=step(cell,4).mul(u.broadleaf).mul(evergreen.oneMinus()).mul(wood.oneMinus())
    // Under a closed sky the light comes from everywhere, and there is no bright side whose light a leaf could pass on.
    const lid=u.sky&&initialLevel.passes===3?u.sky.lid:float(0)
    // Leaves of a bush pass on what they do not take, back and through, from one to the next. Photographs of hedges in shade are three times as bright as
    // one that only reflects the sky.
    const through=(this.blade?.low?this.blade.weed?vec3(1.1,1.26,.88):mix(vec3(1.5,1.66,.88),vec3(1.02,1.06,.66),lid).mul(mix(mix(1.75,1.2,lid),1,smoothstep(0,.6,open))):vec3(1.2,1.26,.84)).toVar()
    if(this.fine)through.addAssign(vec3(1.4,1.2,.5).mul(saturate(dot(this.sun,positionViewDirection).negate()).pow2()).mul(smoothstep(.04,.2,spray)))
    if(this.blade?.bloom)through.assign(mix(through,vec3(1.15),bloom))
    sky.mulAssign(mix(vec3(1),through,leafy).mul(mix(vec3(1),needleShade(needled,open,u.depth),evergreen)))
    // A flat picture has no leaves behind that catch the sun, so its shaded side needs their light.
    if(this.projected&&!initialLevel.compact)
      sky.mulAssign(mix(vec3(1),mix(vec3(1.5,1.55,1.6),vec3(2.8,2.6,2.8),evergreen),open.oneMinus().mul(max(evergreen.mul(u.broadleaf),leafy.mul(u.autumn.oneMinus())))))
    if(crown&&before&&this.blade){
      // High knows neither the traced light nor the closed sky below, so it needs more here for the same crown.
      // Only the top of each mass sees the sky. Below it is the light that a few leaves have let through. It gets less further in, but a crown in a photograph is a dull green there and not black.
      const seen=saturate(crown.mean.add(dot(crown.from,up()).mul(.6))).toVar(),ultra=initialLevel.passes===3,inside=(ultra?mix(vec3(.75,.65,.54),vec3(.74,.62,.66),seen):mix(vec3(1.35,1.4,.85),vec3(1.25,1.2,1.05),seen)).toVar()
      // Whoever stands below sees the sky and the lit leaves above through each blade.
      const below=smoothstep(-.1,.7,dot(this.blade.upper,up())).mul(step(this.blade.seen,0)).mul(crown.needles.oneMinus()).toVar()
      inside.addAssign((ultra?vec3(.3,.38,.06):vec3(.75,1,.16)).mul(below).mul(seen.add(.42)))
      // A closed sky shines from all sides into the gaps between the masses, and through each leaf from behind, more yellow than it came.
      if(ultra&&u.sky)inside.assign(mix(inside,mix(vec3(.88,.88,.5),vec3(1.5,1.4,1.1),seen),u.sky.lid.mul(u.sky.night.oneMinus()).mul(crown.needles.mul(-.6).add(1))))
      // Between leaves that are drawn one by one the light pass finds hollows. A flat picture has none for it, so it brings their shade along.
      if(this.blade.wood)inside.mulAssign(mix(.5,.85,seen))
      const autumn=mix(vec3(1),mix(vec3(1.2,1.15,.7),vec3(.88,1.06,1),seen),u.autumn.mul(crown.needles.oneMinus())),fill=u.sky?streetFill(u.sky,positionWorld):float(1)
      sky.assign(mix(sky.mul(mix(.22,1,seen)),before.mul(fill).mul(inside).mul(autumn).mul(mix(1,1.25,u.sky?u.sky.traced:float(0))),this.blade.is))
    }
    if(this.blade?.wood)sky.mulAssign(this.blade.wood.sky)
    // An autumn crown before a bright sky is lit from behind. Light that has gone through a leaf has its colour twice. It gets through where the crown is thin,
    // most of it on the way to the sun. With the sun behind the eye nothing is added, and under a closed sky only a little.
    if(initialLevel.passes===3&&u.sky&&!this.blade?.low){
      const away=positionViewDirection.negate(),behind=saturate(dot(this.sun,away)).toVar(),own=diffuseColor.rgb
      const thin=crown?reaches(crown.from,crown.mean,away):smoothstep(.02,.17,spray)
      const sky=mix(behind.mul(behind).mul(SKYLIT),float(.18),u.sky.lid).add(behind.pow(10).mul(HALO).mul(u.sky.lid.oneMinus()))
      const low=smoothstep(.12,.5,u.sky.sunDir.y).oneMinus().max(u.sky.lid),is=leafy.mul(shrub(cell).oneMinus()).mul(u.autumn)
      light.indirectDiffuse.addAssign(own.mul(own).div(max(dot(own,vec3(.2126,.7152,.0722)),.02)).mul(u.sky.hazeTint).mul(thin.mul(thin)).mul(sky).mul(low).mul(is).mul(u.sky.night.mul(1.5).min(1).oneMinus()))
    }
  }
}

/** The alpha that crowns leave in the picture. */
export const MARK=.01

export class FloraMaterial extends SheenMaterial {
  /** While years go by, it grows and is never cut. See render/standing.ts. */
  readonly grows=true
  readonly dry=true
  readonly translucent=float(1) as Node<'float'>
  private _fine=false
  constructor(public atlas:Texture,private readonly _u:FloraUniforms,private readonly _cell:F,private readonly _height:F,private readonly _paint:(fine:boolean)=>Node<'vec4'>,private readonly _covered:F,private readonly _projected:boolean){
    super()
    this.roughnessNode=mix(.92,.57,step(_cell,4).mul(_u.broadleaf).mul(smoothstep(.04,.44,spray)))
    this.detail(false)
    this.wear(atlas)
  }
  /** The leaves come from this sheet now. */
  wear(atlas:Texture){
    this.atlas=atlas
    steady(this,atlas,this._u.sheet)
  }
  override setupLightingModel(){return new LeafLight(this._u,this._cell,this._height,this._fine,this._projected)}
  /** High and Ultra show single leaves and twigs. The rest get a shader without any of it. Phones share the soft edges.
   * A leaf that covers part of a pixel fills as many of its samples, so that thin twigs do not come and go.
   * Alpha then says how many, and the blending puts the mark of foliage in its place. */
  detail(on:boolean){
    this._fine=on
    this.colorNode=this._paint(on)
    // Soft edges reach further out.
    const soft=on||initialLevel.compact
    this.alphaTestNode=soft?float(.04):null
    // Low alpha marks foliage for the lamp pass. Nothing blends with it. At zero
    // Three paints it black where it draws straight to the screen.
    this.outputNode=vec4(output.rgb,soft?this._covered:MARK)
    this.alphaToCoverage=soft
    this.blending=soft?CustomBlending:NormalBlending
    this.blendSrc=OneFactor
    this.blendDst=this.blendDstAlpha=ZeroFactor
    this.blendSrcAlpha=ConstantAlphaFactor
    this.blendAlpha=MARK
    this.needsUpdate=true
  }
}

// Stagger the cut by the light and shade painted into each spray, so a
// solid clump never switches on all at once. Both ends retain full opacity.
export function crownCoverage(alpha:F,light:F,share:F){
  const start=saturate(light.mul(1.7)).mul(.21)
  return alpha.mul(smoothstep(start,start.add(.42),share))
}

/** The dark centre of a bare tree would reach full coverage in both
 * meshes. Switch once, in the outer third of the usual overlap. */
export function treeTransition(travel:F,blue:F){
  return select(blue.lessThan(0),step(.72,travel),travel)
}

/** Let the brightest green tips transmit less blue. The atlas carries the
 * leaf colour past every edge, so nothing here corrects for coverage. */
export function leafColour(rgb:V3,green:F){
  return rgb.mul(mix(vec3(1),vec3(.92,.95,.80),smoothstep(.14,.46,rgb.g).mul(green)))
}

/** How hard it blows on a tree, and how far its trunk gives way: slowly, and no two neighbours in step. */
export function gale(u:FloraUniforms,origin:V3,phase:F,tall:F,height:F){
  const blows=blow(origin.xz).toVar()
  const sway=wind.way.mul(tall.mul(height.mul(height)).mul(blows.mul(.012).add(sin(phase.mul(3.7).add(u.time.mul(1.25))).mul(blows.mul(.0058))))).toVar()
  return {blows,sway}
}

/** Crowns of one level of detail. The shadow pass takes its bend, cutout and fade from the same nodes. */
export function floraMaterial(atlas:TextureNode,level:0|2,u:FloraUniforms,fade?:Fade){
  const at=varyingProperty('vec2','floraUv'),shown=varyingProperty('float','floraFade')
  const close=varyingProperty('vec3','crownDetail'),beside=varyingProperty('vec3','floraBeside')
  const facing=varyingProperty('vec3','floraNormal'),tint=varyingProperty('vec3','floraTint')
  const cut=level?.2:.38,covered=property('float','floraCovered')
  const street=initialLevel.compact&&level===2&&!fade
  const place=Fn(()=>{
    const matrix=standing
    const position=positionGeometry,p=position.toVar(),origin=matrix.mul(vec4(0,0,0,1)).xyz.toVar()
    const phase=dot(origin.xz,vec2(.43,.29)).toVar()
    const tall=length(matrix.mul(vec4(0,1,0,0)).xyz).toVar(),{blows,sway}=gale(u,origin,phase,tall,position.y)
    at.assign(uv())
    const packed=referenceAttribute('instanceColor','vec3') as unknown as V3
    const pair=!initialLevel.compact&&(fade==='in'||fade==='out')
    const own=pair||street||fade==='shrub'?packed.abs():packed
    // The tint is not for all of a tree, so Three gets none to multiply with.
    instanceColor.assign(vec3(1))
    const project=()=>{
      // Red carries the atlas index in addition to the instance tint.
      const projection=floor(own.x.mul(.5)).toVar(),cell=mod(projection,8).toVar(),pruned=step(8,projection)
      const compact=initialLevel.compact
      const broad=cell.lessThan(2).or(cell.equal(7))
      const winter=broad.and(u.broadleaf.lessThan(.5))
      const eye=cameraPosition.xz.sub(origin.xz).toVar(),toEye=eye.mul(inverseSqrt(max(.0001,dot(eye,eye)))).toVar()
      const flip=fract(phase).lessThan(.5)
      const inCell=uv().sub(vec2(.5,0)).toVar(),mirrored=float(select(compact?flip.and(winter.not()):flip,-1,1)).toVar()
      if(!compact){
        // Every kind has pictures from two or four sides, and their mirror images show it from behind. Take
        // the side that faces the eye, so that a crown keeps its shape where the whole tree takes over.
        const square=select(cell.lessThan(4),vec2(cell,1),select(cell.equal(4),vec2(0),select(cell.equal(7),vec2(2,0),vec2(1,0)))).toVar()
        const sides=select(broad,2,4),herb=cell.equal(5).or(cell.equal(6)),apart=float(Math.PI).div(sides)
        const turn=fract(atan(toEye.x,toEye.y).sub(turnOf(phase)).div(Math.PI*2)).mul(Math.PI*2).div(apart).toVar()
        const first=floor(turn.add(.5)).toVar(),off=turn.sub(first).toVar()
        const look=(side:F)=>{
          const own=mod(side,sides.mul(2)).toVar(),behind=step(sides,own),row=own.sub(behind.mul(sides)).toVar()
          const slot=select(herb,vec2(cell.sub(5),floor(fract(phase.mul(1.37)).mul(2))),select(broad,vec2(pruned,row),vec2(mod(row,2),floor(row.mul(.5)))))
          const across=select(herb,inCell.x,select(behind.greaterThan(.5),float(.5).sub(inCell.x),inCell.x))
          return square.add(vec2(slot.x,float(1).sub(slot.y)).mul(.5)).add(vec2(across,inCell.y)).mul(.25)
        }
        at.assign(look(first))
        // Two pictures trade places while the eye goes round.
        beside.assign(vec3(look(first.add(sign(off))),select(herb,0,smoothstep(.36,.64,off.abs()))))
        mirrored.assign(select(herb,mirrored,1))
      }else{
        // The maple occupies the empty rear quadrant of grass.
        const view=floor(fract(phase.mul(1.37)).mul(select(broad,2,4))).add(pruned.mul(2))
        const corner=vec2(mod(view,2),float(1).sub(floor(view.mul(.5))))
        const cornerOrigin=select(cell.equal(7),vec2(1.5,.5),vec2(mod(cell,4).add(.5),1))
        at.assign(uv().add(vec2(mod(cell,4),float(1).sub(floor(cell.mul(.25))))).mul(.25))
        at.assign(select(broad,cornerOrigin.add(inCell.mul(.5)).add(corner.mul(.25)).mul(.25),at))
        // A regular avenue can repeat the position phase. In winter,
        // choose a drawing by the independent seed in the tree tint.
        const maple=select(winter.and(cell.greaterThan(0)),fract(own.z.mul(13)).lessThan(.5),cell.equal(7))
        const quadrant=select(maple,vec2(0),vec2(step(1,cell),1))
        const detail=vec2(pruned.mul(2),1).add(quadrant.mul(.5)).add(inCell).mul(.25)
        const strength=smoothstep(30,48,distance(origin.xz,cameraPosition.xz)).oneMinus()
        // In winter each pair of depth slices holds two separate bare crowns.
        at.assign(select(winter,detail.add(vec2(floor(fract(own.y.mul(17)).mul(2)).mul(.25),0)),at))
        close.assign(vec3(detail,select(winter,-1,select(broad,strength,0))))
      }
      tint.assign(vec3(own.x.sub(projection.mul(2)),own.yz))
      if(!compact){
        // Stands of trees share the colour of the soil and exposure.
        // Keep the variation rooted at the trunk as each card turns.
        const patch=sin(dot(origin.xz,vec2(.044,.075))).add(sin(dot(origin.xz,vec2(.13,-.04))))
        const group=mix(vec3(.72,.80,.76),vec3(1.16,1.07,.84),smoothstep(-1.3,1.3,patch))
        tint.mulAssign(mix(vec3(1),group,smoothstep(165,360,distance(origin.xz,cameraPosition.xz))))
        // While a year goes by each of them turns yellow in its own week. The bare picture has no leaves to colour.
        const week=fract(phase.mul(.73)).mul(.6)
        tint.mulAssign(mix(vec3(1),vec3(3.2,1.45,.5),smoothstep(week,week.add(.4),u.autumn).mul(select(broad,1,0)).mul(step(.35,u.leaves)).mul(u.passing)))
      }
      // A tree's bearing depends on eye position only. Panning inside
      // the tram must not spin the crown or move its foot.
      const flat=vec2(toEye.y,toEye.x.negate()).mul(position.x.mul(mirrored)).add(toEye.mul(p.z))
      p.assign(vec3(flat.x,p.y,flat.y))
      // Project all slices onto one rounded envelope.
      const offset=modelViewMatrix.mul(vec4(matrix.mul(vec4(p,0)).xyz,0)).xyz
      facing.assign(vec3(offset.xy.div(length(matrix.mul(vec4(0,1,0,0)).xyz)).sub(up().xy.mul(.44)),.32))
      if(street){
        // The portrait bakes in the shade between sprays. Restore its
        // diffuse albedo and turn the crown towards the same open sky.
        const summer=select(broad,u.broadleaf.mul(u.autumn.oneMinus()),0)
        // A flat crown sees too little of the high sun and too much
        // low light through the whole sheet in the evening.
        const high=u.sky?smoothstep(.22,.68,u.sky.sunDir.y).mul(u.sky.sunBright):float(0)
        const skylight=u.sky?mix(.82,1,u.sky.sunBright):float(1)
        const exposure=mix(vec3(1).mul(skylight),vec3(1.1,1.2,1.25),high)
        tint.mulAssign(mix(vec3(1),exposure,summer))
        facing.addAssign(up().mul(summer.mul(.09)))
      }
      if(fade==='shrub'){
        // Grass receives light from above, even at the foot of the tuft.
        // A crown's outward normals turn that part away from the sky.
        const grass=cell.equal(5).or(cell.equal(6))
        facing.assign(select(grass,up().add(facing.mul(.23)),facing))
        // What brings the painted blades to the colour of the lawn that they stand in. With less red and more blue a tuft was a
        // blue-green patch on it. The curve of a phone was matched on its own.
        const meadow=initialLevel.compact?vec3(.5,.71,.85):mix(vec3(.725,.63,.5),vec3(.33,.43,.3),u.autumn)
        tint.mulAssign(select(grass,meadow.mul(mix(1.82,.81,position.y)),vec3(1)))
      }
    }
    if(street){
      const mesh=packed.y.lessThan(0)
      const range=distance(origin.xz,u.eye.xz).toVar()
      const travel=smoothstep(8,15,range).toVar()
      shown.assign(select(mesh,travel.oneMinus(),select(packed.z.lessThan(0),travel,1)))
      If(mesh,()=>{
        // The extra twigs and sprays fade first. Both ends of every
        // small triangle use the same sign so they collapse together.
        at.assign(uv().abs())
        shown.mulAssign(select(uv().y.lessThan(0),smoothstep(5,9,range).oneMinus(),1))
        const bark=at.x.greaterThan(.75)
        const leaves=at.y.greaterThan(.75).and(at.x.lessThan(.5))
        // Each spray enters as a unit at a slightly different distance.
        const order=attribute<'vec3'>('color','vec3').g
        shown.assign(select(leaves,smoothstep(order.mul(.56),order.mul(.56).add(.44),shown),shown))
        // The same exposed side collects blown snow on every trunk,
        // independent of tree rotation and of the direction of view.
        const outward=normalize(matrix.mul(vec4(normalGeometry,0)).xyz)
        const drift=smoothstep(.78,.99,dot(outward,vec3(-.84,.22,.49)))
        close.assign(vec3(select(bark,drift.mul(u.broadleaf.oneMinus()),0),select(leaves,1,0),-2))
        const green=vec3(.94,1,1.01)
        const foliage=mix(own,own.mul(green),u.broadleaf.mul(u.autumn.oneMinus()))
        tint.assign(select(bark,vec3(.91),foliage))
        facing.assign(modelViewMatrix.mul(matrix.mul(vec4(normalGeometry,0))).xyz)
      }).Else(project)
    }else if(level)project()
    else{
      // Pull the smaller sprays inward about their own branch tips. The same
      // corner stays on the twig at every distance, in wind and in shadow.
      const sprig=attribute<'vec4'>('sprig','vec4')
      const sparse=sin(phase.add(sprig.w.mul(4.3))).mul(.5).add(.5)
      // Each folded spray hinges about the end of its branch. The
      // sprig offset is three times the vector from the corner to that
      // hinge. Keep wood fixed and let the angle relax beyond the pavement.
      const close=smoothstep(3,10,distance(origin.xz,cameraPosition.xz)).oneMinus()
      const leaf=step(.5,uv().y).mul(step(uv().x,.5)).mul(u.broadleaf)
      const reach=close.mul(leaf).toVar()
      const yaw=sin(phase.add(sprig.w.mul(11))).mul(reach).mul(.19)
      p.addAssign(vec3(sprig.z,0,sprig.x.negate()).mul(yaw))
      p.addAssign(sprig.xyz.mul(sparse.mul(sparse).mul(.18).add(reach.mul(.082))))
      // Boughs give way before the trunk does, most on the side that the wind meets, and the last twigs first of all.
      const windward=dot(normalize(matrix.mul(vec4(position.x,.02,position.z,0)).xz),wind.way).mul(-.4).add(.6).toVar()
      const branch=sin(u.time.mul(2.3).add(phase).add(dot(position,vec3(9,5,7)))).mul(blows)
      p.y.addAssign(length(position.xz).mul(branch).mul(windward).mul(.03))
      const flutter=sin(u.time.mul(6.1).add(phase.mul(5)).add(sprig.w.mul(23)).add(uv().x.mul(40))).mul(blows.mul(.6).add(.25)).mul(blows).mul(windward).mul(.055)
      p.addAssign(vec3(sprig.z.negate(),sprig.x.add(sprig.z).mul(.6),sprig.x).mul(flutter))
      // Cells 7 and 15 are bark. A crown's autumn or snow colour must not stain it.
      const bark=uv().x.greaterThan(.75).and(mod(floor(float(1).sub(uv().y).mul(4)),2).greaterThan(.5))
      // Birches have white bark in the upper row. Any other is dark, and darker still at the foot.
      tint.assign(select(bark,vec3(grey(own)).mul(mix(.5,1,step(.5,uv().y))),own))
    }
    const placed=matrix.mul(vec4(p,1)).xyz.toVar()
    placed.xz.addAssign(sway)
    // Bury the cut end of the winter portrait without lowering its crown.
    if(level===2&&fade!=='shrub')placed.y.subAssign(u.broadleaf.oneMinus().mul(position.y.oneMinus()).mul(street?step(0,packed.y).mul(.085):.085))
    if(fade==='shrub'){
      // Leave the crown upright. Bury the uphill corner and extend only
      // the downhill foot to the ground as the card turns about the root.
      const rise=matrix.mul(vec4(p.x,0,p.z,0)).y
      placed.y.subAssign(max(rise,rise.mul(position.y)))
      // Those on a bed, marked in the sign of blue, stay down where the bed has grown shrubs.
      if(grows())placed.assign(mix(placed,origin,step(packed.z,0).mul(u.low).mul(smoothstep(...LOW_FADE,distance(origin.xz,u.eye.xz)).oneMinus())))
    }
    if(u.sky&&(initialLevel.detail===2||level===2)){
      // A folded spray faces many directions. Measure how far it lies
      // towards the sunlit edge of the whole crown, not its card normal.
      const height=max(.1,matrix.mul(vec4(0,1,0,0)).y)
      const reach=placed.sub(origin).div(height).sub(vec3(0,.68,0))
      const face=dot(reach,u.sky.sunDir)
      const sun=smoothstep(-.13,.25,face)
      const growth=fract(phase.mul(.37))
      const summer=u.broadleaf.mul(u.autumn.oneMinus())
      const row=level?float(1):step(.75,uv().y),wide=level?step(floor(own.x.mul(.5)).mod(8),1):step(uv().x,.5)
      const leaf=mix(vec3(.60,.66,.58),vec3(1.08,1.08,.92),sun),hue=initialLevel.compact?mix(vec3(.76,.87,.84),vec3(1.12,1.04,.84),growth):mix(vec3(.88,.94,.90),vec3(1.07,1.03,.90),growth)
      tint.mulAssign(mix(vec3(1),leaf.mul(hue),mix(1,summer,wide).mul(row).mul(u.sky.sunBright)))
    }
    if(level===2&&initialLevel.compact&&u.sky){
      const sun=dot(normalize(facing),cameraViewMatrix.mul(vec4(u.sky.sunDir,0)).xyz)
      const warm=mix(vec3(.95,.98,1),vec3(1.25,1.18,1.03),smoothstep(-.4,.74,sun))
      tint.mulAssign(mix(vec3(1),warm,max(0,close.z).mul(u.sky.sunBright)))
    }
    if(street)return select(shown.lessThanEqual(0),origin,placed)
    if(!fade)return placed
    const end=fade==='shrub'?u.shrubRadius:u.eye.y
    // Stagger neighbours without moving the outer edge beyond the resident tile.
    const span=fade==='shrub'?float(20):clamp(end.mul(initialLevel.compact?.45:.5),16,initialLevel.deep?125:64)
    const last=fade==='shrub'?end:end.sub(fract(phase).mul(span).mul(.18))
    const travel=smoothstep(max(0,last.sub(span)),last,distance(origin.xz,u.eye.xz)).toVar()
    shown.assign(!pair?travel:grows()?select(packed.z.lessThan(0),bareTrade(u,phase,distance(origin.xz,u.eye.xz)),travel):treeTransition(travel,packed.z))
    // Fold fully covered instances into a point before rasterisation.
    return select(fade==='in'?shown.lessThanEqual(0):shown.greaterThanEqual(1),origin,placed)
  })()
  const paint=(fine:boolean)=>Fn(()=>{
    // Limit mip bleed from neighbouring cells on grazing cards in both passes.
    const least=(d:Node<'vec2'>)=>clamp(d,vec2(-.025),vec2(.025))
    // A half mip sharper preserves openings between the near shoots.
    const dx=least(dFdx(at)),dy=least(dFdy(at))
    const texel=(fine&&!level
      ? atlas.sample(at).grad(dx.mul(Math.SQRT1_2),dy.mul(Math.SQRT1_2))
      : atlas.sample(at).grad(dx,dy)).toVar()
    if(level===2&&!initialLevel.compact)If(beside.z.greaterThan(0),()=>{
      texel.assign(mix(texel,atlas.sample(beside.xy).grad(dx,dy),beside.z))
    })
    if(level===2&&initialLevel.deep){
      // The picture of a crown is too small for single leaves. As far as an eye still tells them apart, the first spray lends its own.
      const near=smoothstep(95,190,distance(positionWorld,cameraPosition)).oneMinus().mul(step(cell,1).add(step(6.5,cell))).mul(u.broadleaf).toVar()
      If(near.greaterThan(0),()=>{
        const fold=fract(at.mul(64)).mul(2).sub(1).abs(),patch=atlas.sample(fold.mul(.101).add(vec2(.3245,.8245))).grad(dx.mul(12.93),dy.mul(12.93))
        const leaf=smoothstep(.008,.045,texel.g.sub(texel.b)),light=clamp(mix(patch.g,patch.r,u.autumn).sub(mix(.095,.3,u.autumn)).mul(mix(6.6,4,u.autumn)),-.54,.72)
        texel.rgb.mulAssign(float(1).add(light.mul(leaf).mul(near).mul(.8)))
        texel.a.addAssign(light.mul(near).mul(texel.a.mul(texel.a.oneMinus())).mul(2.7))
      })
    }
    if(level===2&&initialLevel.compact){
      If(close.z.greaterThan(0),()=>{
        const detail=atlas.sample(close.xy).grad(dx.mul(2),dy.mul(2)).toVar()
        // The leading sprays move across the deeper boughs as the eye
        // rounds the trunk. Keep the offset inside the atlas gutter.
        const bearing=normalize(cameraPosition.xz.sub(positionWorld.xz))
        const shift=dot(bearing,vec2(.8,.6)).mul(.0032)
        const front=atlas.sample(close.xy.add(vec2(shift.add(.25),0))).grad(dx.mul(1.45),dy.mul(1.45))
        detail.rgb.assign(mix(detail.rgb,front.rgb,front.a))
        detail.a.assign(max(front.a,detail.a))
        // Resolve leaf-sized changes in light from the original spray.
        // Mirrored coordinates keep neighbouring repeats continuous.
        const near=smoothstep(8,19,distance(positionWorld,cameraPosition)).oneMinus()
        If(near.greaterThan(0),()=>{
          const fold=fract(close.xy.mul(32)).mul(2).sub(1).abs()
          const patch=atlas.sample(fold.mul(.101).add(vec2(.3245,.8245))).grad(dx.mul(12.93),dy.mul(12.93))
          const leaf=smoothstep(.008,.045,detail.g.sub(detail.b))
          const light=clamp(mix(patch.g,patch.r,u.autumn).sub(mix(.095,.3,u.autumn)).mul(mix(6.6,4,u.autumn)),-.54,.72)
          detail.rgb.mulAssign(float(1).add(light.mul(leaf).mul(near)))
          // The same leaves break up the outline, which the small picture rounds off.
          detail.a.addAssign(light.mul(near).mul(detail.a.mul(detail.a.oneMinus())).mul(2.7))
        })
        // Preserve the brown bark but keep the red channel of isolated
        // summer edge samples within the range of the surrounding foliage.
        const red=mix(min(detail.r,detail.g.mul(1.38)),detail.r,u.autumn)
        texel.assign(mix(texel,vec4(red,detail.gb,detail.a),close.z))
      })
    }
    if(!level&&!initialLevel.compact){
      // A spray seen on edge would be a hard streak. Let it go before it gets that thin.
      const area=dx.x.mul(dy.y).sub(dx.y.mul(dy.x)).abs(),span=max(dot(dx,dx),dot(dy,dy))
      const bark=step(.75,at.x).mul(step(.5,mod(floor(float(1).sub(at.y).mul(4)),2)))
      texel.a.mulAssign(max(bark,smoothstep(.15,.46,area.div(max(span,1e-10)))))
    }
    if(street)If(close.z.lessThan(-1.5),()=>{
      // Compare the area of a pixel in the spray with its longest
      // dimension squared. A grazing leaf fades before it becomes a line.
      const area=dx.x.mul(dy.y).sub(dx.y.mul(dy.x)).abs()
      const span=max(dot(dx,dx),dot(dy,dy))
      const face=smoothstep(.12,.42,area.div(max(span,1e-10)))
      texel.a.mulAssign(mix(1,face,close.y))
      const dust=close.x.mul(smoothstep(.035,.22,texel.g)).mul(.32)
      texel.rgb.assign(mix(texel.rgb,vec3(.84,.89,.95),dust))
    })
    const summer=level?step(cell,1).mul(u.broadleaf).mul(u.autumn.oneMinus()):float(0)
    const green=summer.mul(smoothstep(.002,.022,texel.g.sub(texel.b))).toVar()
    const bare=(level?leafColour(texel.rgb,green):texel.rgb).toVar()
    needled.assign(needleShare(bare,u.broadleaf))
    if(level===2&&initialLevel.compact){
      // The colour curve of a phone turns the shade between leaves lime.
      const leafy=step(cell,1).add(step(6.5,cell)).mul(u.broadleaf).mul(u.autumn.oneMinus()).mul(smoothstep(.2,.45,bare.g.sub(bare.b).div(max(bare.g,.01))))
      bare.assign(mix(bare,vec3(grey(bare)),leafy.mul(.3)))
    }
    const colour=attribute<'vec3'>('color','vec3').mul(tint).toVar()
    if(street)colour.g.assign(select(close.z.lessThan(-1.5).and(close.y.greaterThan(.5)),attribute<'vec3'>('color','vec3').r.mul(tint.g),colour.g))
    spray.assign(grey(bare))
    if(level){
      // Light filters through the thinner sprays at the edge of a crown.
      const rim=float(1).sub(smoothstep(.18,.88,texel.a))
      const leaf=step(at.y,.5).mul(step(.25,at.y)).mul(max(u.broadleaf,step(.5,at.x)))
      // Each distant card already integrates many leaves in its
      // albedo. Only the outermost sprays transmit a bright rim.
      colour.mulAssign(vec3(.28,.39,.09).mul(rim.mul(leaf).mul(needled).mul(summer.oneMinus())).add(1))
      if(level===2&&!initialLevel.compact){
        // Seen across a bay, single trees merge into a canopy. Lower
        // branches see the neighbouring crowns instead of the full sky.
        const top=smoothstep(.18,.93,uv().y.mul(2))
        // Close to the overlap these cards represent sunlit individual
        // trees. Reserve the darker stand colour for the distant forest.
        const crown=mix(vec3(.64,.68,.60),vec3(1,1,.9),top)
        const canopy=mix(vec3(.46,.52,.47),vec3(.82,.86,.76),top)
        const grove=smoothstep(190,470,distance(positionWorld,cameraPosition))
        const shade=mix(vec3(.74,.78,.77),vec3(.52,.60,.58),smoothstep(.03,.15,spray))
        colour.mulAssign(mix(vec3(1),mix(crown,canopy.mul(shade),grove).mul(mix(vec3(1),vec3(1.1,1.05,2.1),summer)),leaf))
      }
      // Far trees are one picture. Wood is the part with hardly any green in it,
      // and neither the sun through the leaves nor their season may colour it.
      wood.assign(smoothstep(.25,.5,bare.g.sub(bare.b).div(max(bare.g,.01))).oneMinus().mul(max(step(cell,1),step(6.5,cell))))
      colour.assign(mix(colour,vec3(mix(.6,.85,u.broadleaf)),wood))
    }else wood.assign(step(6.5,mod(cell,8)))
    if(frosts())If(rime.mul(u.broadleaf.oneMinus()).greaterThan(0),()=>{
      // Hoarfrost whitens bare crowns from the twigs inwards, and the tips of needles and grass. The painted light between them stays.
      const kind=mod(cell,8),needles=step(2,kind).mul(step(kind,3)),high=level?smoothstep(.08,.4,uv().y.mul(2)):float(1)
      const tips=mix(1,smoothstep(.02,.34,spray).mul(.72).add(.12),needles),white=rime.mul(tips).mul(high).mul(level?1:wood.oneMinus()).mul(.92).toVar()
      bare.assign(mix(bare,NEEDLES.mul(smoothstep(0,.42,spray).mul(.72).add(.38)),white))
      colour.assign(mix(colour,vec3(1),white))
    })
    // Erode filtered leaf edges in texture space. The opaque cores overlap
    // while the branches trade places, with no stipple pinned to the screen.
    const share=fade==='in'?shown:shown.oneMinus()
    const density=(street?crownCoverage(texel.a,spray,shown):fade?crownCoverage(texel.a,spray,share):texel.a).toVar()
    if(!fine){
      if(!initialLevel.compact)return vec4(bare.mul(colour),density)
      // An edge one pixel wide, however large the picture is drawn.
      covered.assign(saturate(density.sub(cut).div(max(fwidth(density),.02)).add(.5)))
      return vec4(bare.mul(colour),covered)
    }
    // Fine twigs and leaves thin out in the smaller copies of the picture. Give them back their share.
    const wide=at.mul(2048),across=max(dot(dFdx(wide),dFdx(wide)),dot(dFdy(wide),dFdy(wide)))
    const lost=clamp(log2(max(across,1)).mul(.5),0,4)
    const alpha=density.mul(lost.mul(.076).add(1)).toVar()
    // Sharp nearby. Smaller twigs and leaves are more of a haze.
    const soft=max(fwidth(alpha).mul(.6),min(lost.mul(.16),.3)).add(.001)
    const firm=smoothstep(max(.03,float(cut).sub(soft)),float(cut).add(soft),alpha)
    // The haze of twigs in a bare crown covers as much of the sky as it does in the picture.
    covered.assign(level?mix(alpha,firm,max(u.broadleaf,step(2,cell))):firm)
    return vec4(bare.mul(colour),alpha)
  })()
  // Cells count from the top left, and the proxies fill the lower half.
  const tile=floor(at.x.mul(4)).add(floor(float(1).sub(at.y).mul(4)).mul(4)).sub(level?8:0)
  // Winter street crowns share the conifer columns but transmit no leaf light.
  const broad=initialLevel.compact?tile.equal(5).and(at.y.greaterThan(.125)):tile.equal(6)
  const projected=level===2?select(initialLevel.compact?broad.or(close.z.lessThan(0)):broad,1,tile):tile
  const cell=street?select(close.z.lessThan(-1.5),tile.add(8),projected):projected
  const m=new FloraMaterial(atlas.value,u,cell,level?uv().y.mul(2):float(.7),paint,covered,level===2)
  m.side=DoubleSide
  m.alphaTest=cut
  m.positionNode=place
  // Both faces of a leaf take the same light.
  m.normalNode=level?normalize(facing):raised(spray.mul(mix(.005,.028,step(6.5,mod(cell,8)))))
  return m
}
