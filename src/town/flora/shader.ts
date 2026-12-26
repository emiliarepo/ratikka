import {ConstantAlphaFactor,CustomBlending,DoubleSide,NormalBlending,OneFactor,ZeroFactor,type Texture} from 'three'
import {PhysicalLightingModel,type LightingModelDirectInput,type Node,type NodeBuilder} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraViewMatrix,clamp,dFdx,dFdy,diffuseColor,distance,dot,float,floor,fract,fwidth,instanceColor,inverseSqrt,length,log2,
  max,min,mix,mod,modelViewMatrix,normalView,normalize,output,positionGeometry,positionWorld,property,positionViewDirection,referenceAttribute,saturate,screenCoordinate,
  select,sin,smoothstep,step,texture,uv,varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {SkyUniforms} from '../../render/weather.js'
import {streetFill} from '../../render/street-sky.js'
import {raised} from '../../render/dress.js'
import {SheenMaterial,type Light} from '../../render/gpu/lit.js'
import {number,steady,triple} from '../../render/gpu/nodes.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** `eye` holds the eye in x and z, and in y how far the near crowns reach. */
export const floraUniforms=(sky?:SkyUniforms)=>({sky,canopyLight:triple(1.34,1.36,1.38),eye:triple(),shrubRadius:number(),time:number(),wind:number(1),autumn:number(),broadleaf:number(1),
  /** One where crowns are shaded inside, as on phones with sun shadows. */
  depth:number()})
export type FloraUniforms=ReturnType<typeof floraUniforms>
/** Near crowns fade `out` where their proxies come `in`. Shrubs just end. */
export type Fade='out'|'in'|'shrub'

const grey=(c:V3)=>dot(c,vec3(.3,.59,.11))
const up=()=>cameraViewMatrix.mul(vec4(0,1,0,0)).xyz

/** How bright the leaves are painted here, before their tint. */
const spray=property('float','floraSpray')

/** Leaves let some of the sun through and take most of the sky from above. */
class LeafLight extends PhysicalLightingModel {
  private sun:V3|undefined
  constructor(private readonly u:FloraUniforms,private readonly cell:F,private readonly height:F,private readonly fine:boolean){super()}
  override direct({lightDirection,lightColor}:LightingModelDirectInput,builder:NodeBuilder){
    const toLight=lightDirection as unknown as V3,colour=lightColor as unknown as V3,{cell,u}=this
    this.sun??=toLight
    const facing=saturate(dot(normalView,toLight)).toVar()
    // A thin, backlit spray passes some of the shadow-filtered sunlight.
    // Exclude bark and bare deciduous sprays.
    const through=saturate(dot(toLight,positionViewDirection).negate()).toVar()
    // Cells 0..4 are birch, linden, pine, spruce and shrub.
    const needles=step(2,cell).mul(step(cell,3)),leaf=step(cell,4).mul(max(needles,u.broadleaf))
    // The thin edges of a spray pass light even when the sun is off to one side.
    // Much less passes through a needle cluster or the dense centre of a crown.
    const thin=smoothstep(.026,.275,spray).toVar()
    const low=smoothstep(.04,.57,dot(toLight,up())).oneMinus()
    const rim=low.mul(through).mul(thin).mul(2.8)
    const scatter=leaf.mul(mix(1,.38,needles)).mul(thin).mul(through.mul(through).mul(2.3).add(.32).add(rim))
    const lit=vec3(facing).mul(mix(1,mix(.78,1.09,thin),leaf)).add(vec3(1.15,1.12,.52).mul(scatter))
    const {reflectedLight}=builder.context as {reflectedLight:Light}
    reflectedLight.directDiffuse.addAssign(colour.mul(lit).mul(diffuseColor.rgb).div(Math.PI))
  }
  override start(builder:NodeBuilder){
    super.start(builder)
    const {reflectedLight:light}=builder.context as {reflectedLight:Light},{u,cell}=this
    If(u.depth.greaterThan(0),()=>{
      // Gaps between the sprays and the underside of the crown see little light.
      const open=mix(.8,1.12,smoothstep(.03,.2,spray)).mul(mix(.9,1.05,smoothstep(.12,.85,this.height)))
      const share=mix(1,open,u.depth).toVar()
      light.directDiffuse.mulAssign(share)
      light.indirectDiffuse.mulAssign(share)
    })
    if(u.sky){
      const fill=streetFill(u.sky,positionWorld).toVar()
      light.indirectDiffuse.mulAssign(fill)
      // Bark under a crown sees the lit ground well before it sees the sky.
      const bark=step(6.5,mod(cell,8))
      light.indirectDiffuse.addAssign(vec3(.056,.041,.028).mul(bark).mul(u.sky.sunBright).mul(fill))
    }
    if(!this.sun)return
    // Even in rain the brightest sky is toward the sun. Keep the
    // directional component broad and let skylight reach the underside.
    const open=saturate(dot(normalView,this.sun).mul(.56).add(.47).add(dot(normalView,up()).mul(.28))).toVar()
    const {indirectDiffuse:sky}=(builder.context as {reflectedLight:Light}).reflectedLight
    const grey=vec3(dot(sky,vec3(.24,.62,.14)))
    sky.assign(mix(sky,grey,float(.39).sub(open.mul(.21))).mul(mix(vec3(.66,.72,.95),this.u.canopyLight,open)))
    If(u.depth.greaterThan(0),()=>{
      // Light passes from leaf to leaf, so summer shade stays a deep green.
      // Needles are darkest and need the most. The snow on them is bright enough.
      const needles=step(2,cell).mul(step(cell,3)),snow=smoothstep(.3,.6,spray)
      const lift=mix(vec3(1.9,2.1,1.4),vec3(4.4,4.6,2.5),needles)
      sky.mulAssign(mix(vec3(1),lift,u.depth.mul(snow.oneMinus()).mul(step(cell,4)).mul(max(open.oneMinus(),needles.mul(.2)))))
    })
    // Light bounced from the surrounding autumn leaves reaches the shaded
    // side of the crown as well. Keep the sky on bark and evergreen needles.
    const deciduous=step(cell,1).mul(u.autumn)
    sky.mulAssign(mix(vec3(1),vec3(2.15,1.31,.61),deciduous.mul(open.oneMinus())))
    if(!this.fine)return
    // On Ultra the shade of a crown is green light from the leaves around it, most towards the sun.
    const towards=saturate(dot(this.sun,positionViewDirection).negate()),leafy=step(cell,1).mul(u.broadleaf)
    sky.mulAssign(mix(vec3(1),vec3(1.12,1.2,.84).add(vec3(1.05,.78,.6).mul(towards.mul(towards)).mul(smoothstep(.1,.42,spray))),leafy))
  }
}

/** The alpha that crowns leave in the picture. */
const MARK=.01

export class FloraMaterial extends SheenMaterial {
  private _fine=false
  constructor(readonly atlas:Texture,private readonly _u:FloraUniforms,private readonly _cell:F,private readonly _height:F,private readonly _paint:(fine:boolean)=>Node<'vec4'>,private readonly _covered:F){
    super()
    this.roughnessNode=mix(.92,.57,step(_cell,4).mul(_u.broadleaf).mul(smoothstep(.04,.44,spray)))
    this.detail(false)
  }
  override setupLightingModel(){return new LeafLight(this._u,this._cell,this._height,this._fine)}
  /** Ultra shows single leaves and twigs. The rest get a shader without any of it, and pay nothing.
   * A leaf that covers part of a pixel fills as many of its samples, so that thin twigs do not come and go.
   * Alpha then says how many, and the blending puts the mark of foliage in its place. */
  detail(on:boolean){
    this._fine=on
    this.colorNode=this._paint(on)
    // Soft edges reach further out.
    this.alphaTestNode=on?float(.04):null
    // Low alpha marks foliage for the lamp pass. Nothing blends with it. At zero
    // Three paints it black where it draws straight to the screen.
    this.outputNode=vec4(output.rgb,on?this._covered:MARK)
    this.alphaToCoverage=on
    this.blending=on?CustomBlending:NormalBlending
    this.blendSrc=OneFactor
    this.blendDst=this.blendDstAlpha=ZeroFactor
    this.blendSrcAlpha=ConstantAlphaFactor
    this.blendAlpha=MARK
    this.needsUpdate=true
  }
}

/** Crowns of one level of detail. The shadow pass takes its bend, cutout and fade from the same nodes. */
export function floraMaterial(atlas:Texture,level:0|1|2,u:FloraUniforms,fade?:Fade){
  const at=varyingProperty('vec2','floraUv'),shown=varyingProperty('float','floraFade')
  const facing=varyingProperty('vec3','floraNormal'),tint=varyingProperty('vec3','floraTint')
  const cut=[.38,.29,.2][level],covered=property('float','floraCovered')
  const place=Fn(()=>{
    const matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
    const position=positionGeometry,p=position.toVar(),origin=matrix.mul(vec4(0,0,0,1)).xyz.toVar()
    const phase=dot(origin.xz,vec2(.43,.29)).toVar(),y2=position.y.mul(position.y).toVar()
    // Seeded rotation and a small lean vary the silhouette while keeping the foot fixed.
    p.z.addAssign(sin(phase).mul(.035).mul(y2))
    const bend=sin(phase.add(u.time.mul(1.35))).add(sin(phase.mul(2.7).add(u.time.mul(3.1)).add(position.y.mul(6))).mul(.36))
    const sway=u.wind.mul(.009).mul(bend).mul(y2)
    at.assign(uv())
    const own=referenceAttribute('instanceColor','vec3') as unknown as V3
    // The tint is not for all of a tree, so Three gets none to multiply with.
    instanceColor.assign(vec3(1))
    if(level){
      // Red carries the atlas index in addition to the instance tint.
      const cell=floor(own.x.mul(.5)).toVar()
      at.assign(uv().add(vec2(mod(cell,4),float(1).sub(floor(cell.mul(.25))))).mul(.25))
      // The maple occupies the empty rear quadrant of grass. Its three-layer
      // stand-in still samples the other empty grass slice for that quadrant.
      if(level===2){
        const view=floor(fract(phase.mul(1.37)).mul(4))
        const corner=vec2(mod(view,2),float(1).sub(floor(view.mul(.5))))
        const local=uv().sub(vec2(.5,0)).mul(.5).add(corner.mul(.25))
        const origin=select(cell.equal(7),vec2(1.5,.5),vec2(mod(cell,4).add(.5),1))
        at.assign(select(cell.lessThan(4).or(cell.equal(7)),origin.add(local).mul(.25),at))
      }
      if(level===1)at.assign(select(cell.equal(5).and(position.z.lessThan(0)),at.add(vec2(-.125,-.125)),at))
      tint.assign(vec3(own.x.sub(cell.mul(2)),own.yz))
      // Mirror the same atlas projection at both distances.
      const x=position.x.mul(select(fract(phase).lessThan(.5),-1,1)).add(sway).toVar()
      // A tree's bearing depends on eye position only. Panning inside
      // the tram must not spin the crown or move its foot.
      const eye=cameraPosition.xz.sub(origin.xz).toVar(),front=eye.mul(inverseSqrt(max(.0001,dot(eye,eye)))).toVar()
      // A slant and uneven shoulders vary the outline of each distant
      // crown. Leave the stem, low plants and grass anchored.
      const woody=step(cell,3).add(step(7,cell))
      const shoulder=smoothstep(.22,.85,position.y).mul(woody)
      // Compensate for the atlas gutter and the small upright view of
      // a tall tree when its folded branches become a single projection.
      p.y.addAssign(shoulder.mul(.038))
      x.addAssign(sin(phase.mul(3.1)).mul(.066).mul(shoulder))
      x.mulAssign(float(1).sub(shoulder.mul(.18).mul(fract(phase.mul(1.71)))))
      const flat=vec2(front.y,front.x.negate()).mul(x).add(front.mul(p.z))
      p.assign(vec3(flat.x,p.y,flat.y))
      // Project all slices onto one rounded envelope.
      const offset=modelViewMatrix.mul(vec4(matrix.mul(vec4(p,0)).xyz,0)).xyz
      facing.assign(vec3(offset.xy.div(length(matrix.mul(vec4(0,1,0,0)).xyz)).sub(up().xy.mul(.44)),.32))
    }else{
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
      p.x.addAssign(sway)
      // Cells 7 and 15 are bark. A crown's autumn or snow colour must not stain it.
      const bark=uv().x.greaterThan(.75).and(mod(floor(float(1).sub(uv().y).mul(4)),2).greaterThan(.5))
      tint.assign(select(bark,vec3(grey(own)),own))
    }
    const placed=matrix.mul(vec4(p,1)).xyz.toVar()
    if(!fade)return placed
    const end=fade==='shrub'?u.shrubRadius:u.eye.y
    // Stagger neighbours without moving the outer edge beyond the resident tile.
    const span=fade==='shrub'?float(20):clamp(end.mul(.45),16,64)
    const last=fade==='shrub'?end:end.sub(fract(phase).mul(span).mul(.18))
    const travel=smoothstep(max(0,last.sub(span)),last,distance(origin.xz,u.eye.xz)).toVar()
    shown.assign(fade==='shrub'?travel:smoothstep(.18,.84,travel))
    if(fade==='out'){
      // Fold the tallest tufts into the rounder outline of the atlas
      // before the screen-door transition exposes any sky behind them.
      const bend=smoothstep(.53,1,position.y).mul(.052).mul(smoothstep(0,.72,travel))
      placed.y.subAssign(bend.mul(length(matrix.mul(vec4(0,1,0,0)).xyz)))
    }
    // Fold fully covered instances into a point before rasterisation.
    return select(fade==='in'?shown.lessThanEqual(0):shown.greaterThanEqual(1),origin,placed)
  })()
  const paint=(fine:boolean)=>Fn(()=>{
    // Limit mip bleed from neighbouring cells on grazing cards in both passes.
    const least=(d:Node<'vec2'>)=>clamp(d,vec2(-.025),vec2(.025))
    const texel=texture(atlas,at).grad(least(dFdx(at)),least(dFdy(at))).toVar()
    // Mip filtering mixes the cutout with transparent black.
    const bare=texel.rgb.div(max(.35,texel.a)).toVar(),colour=attribute<'vec3'>('color','vec3').mul(tint).toVar()
    spray.assign(grey(bare))
    if(level){
      // Light filters through the thinner sprays at the edge of a crown.
      const rim=float(1).sub(smoothstep(.18,.88,texel.a))
      const leaf=step(at.y,.5).mul(step(.25,at.y)).mul(max(u.broadleaf,step(.5,at.x)))
      colour.mulAssign(vec3(.48,.72,.21).mul(rim.mul(leaf)).add(1))
      // Far trees are one picture. Only the birch has a trunk pale enough to take a tint.
      const birch=step(at.x,.25).mul(step(.25,at.y)).mul(step(at.y,.5))
      colour.assign(mix(colour,vec3(grey(colour)),birch.mul(smoothstep(.55,.75,min(bare.g,bare.b)))))
    }
    // When only a handful of samples remain, distant tips that project
    // above the other crown break into detached pixels against the sky.
    // Thin their filtered coverage before it reaches that last sample.
    const share=fade==='out'?shown.oneMinus():shown
    const density=fade&&fade!=='shrub'?texel.a.mul(smoothstep(.035,.31,share)):texel.a
    if(!fine)return vec4(bare.mul(colour),density)
    // Fine twigs and leaves thin out in the smaller copies of the picture. Give them back their share.
    const wide=at.mul(2048),across=max(dot(dFdx(wide),dFdx(wide)),dot(dFdy(wide),dFdy(wide)))
    const lost=clamp(log2(max(across,1)).mul(.5),0,4)
    const alpha=density.mul(lost.mul(.14).add(1)).toVar()
    // Sharp nearby. Smaller twigs and leaves are more of a haze.
    const soft=max(fwidth(alpha).mul(.6),min(lost.mul(.16),.3)).add(.001)
    covered.assign(smoothstep(max(.03,float(cut).sub(soft)),float(cut).add(soft),alpha))
    return vec4(bare.mul(colour),alpha)
  })()
  // Cells count from the top left, and the proxies fill the lower half.
  const tile=floor(at.x.mul(4)).add(floor(float(1).sub(at.y).mul(4)).mul(4)).sub(level?8:0)
  const cell=level===2?select(tile.equal(5).and(at.y.greaterThan(.125)),1,tile):tile
  const m=new FloraMaterial(atlas,u,cell,level===2?uv().y.mul(2):level?fract(at.y.mul(4)):float(.7),paint,covered)
  m.side=DoubleSide
  m.alphaTest=cut
  m.positionNode=place
  // Both faces of a leaf take the same light.
  m.normalNode=level?normalize(facing):raised(spray.mul(mix(.005,.028,step(6.5,mod(cell,8)))))
  if(fade){
    // Static screen-door coverage keeps the cutouts opaque/depth-tested
    // and gives the near crown and its proxy complementary coverage.
    const threshold=fract(fract(dot(floor(screenCoordinate.xy),vec2(.06711056,.00583715))).mul(52.9829189))
    m.maskNode=fade==='in'?threshold.lessThan(shown):threshold.greaterThanEqual(shown)
  }
  return steady(m,atlas)
}
