import {ConstantAlphaFactor,CustomBlending,DoubleSide,NormalBlending,OneFactor,ZeroFactor,type Texture} from 'three'
import {PhongLightingModel,type LightingModelDirectInput,type Node,type NodeBuilder} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraViewMatrix,clamp,dFdx,dFdy,diffuseColor,distance,dot,float,floor,fract,fwidth,instanceColor,inverseSqrt,length,log2,
  max,min,mix,mod,modelViewMatrix,normalView,normalViewGeometry,normalize,output,positionGeometry,property,positionViewDirection,referenceAttribute,saturate,screenCoordinate,
  select,sin,smoothstep,step,texture,uv,varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {LitMaterial,type Light} from '../../render/gpu/lit.js'
import {number,steady,triple} from '../../render/gpu/nodes.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** `eye` holds the eye in x and z, and in y how far the near crowns reach. */
export const floraUniforms=()=>({canopyLight:triple(1.34,1.36,1.38),eye:triple(),shrubRadius:number(),time:number(),wind:number(1),broadleaf:number(1),
  /** One where crowns are shaded inside, as on phones with sun shadows. */
  depth:number(),
  /** One on High, and on phones with sun shadows: single leaves and twigs, with the sun behind them. */
  fine:number()})
export type FloraUniforms=ReturnType<typeof floraUniforms>
/** Near crowns fade `out` where their proxies come `in`. Shrubs just end. */
export type Fade='out'|'in'|'shrub'

const grey=(c:V3)=>dot(c,vec3(.3,.59,.11))
const up=()=>cameraViewMatrix.mul(vec4(0,1,0,0)).xyz

/** How bright the leaves are painted here, before their tint. */
const spray=property('float','floraSpray')

/** Leaves let some of the sun through and take most of the sky from above. */
class LeafLight extends PhongLightingModel {
  private sun:V3|undefined
  constructor(private readonly u:FloraUniforms,private readonly cell:F,private readonly height:F,private readonly plain:boolean){super(false)}
  override direct({lightDirection,lightColor}:LightingModelDirectInput,builder:NodeBuilder){
    const toLight=lightDirection as unknown as V3,colour=lightColor as unknown as V3,{cell,u}=this
    this.sun??=toLight
    const facing=saturate(dot(normalView,toLight)).toVar()
    // A thin, backlit spray passes some of the shadow-filtered sunlight.
    // Exclude bark and bare deciduous sprays.
    const through=saturate(dot(toLight,positionViewDirection).negate()).toVar()
    // Cells 0..4 are birch, linden, pine, spruce and shrub.
    const needles=step(2,cell).mul(step(cell,3)),leaf=step(cell,4).mul(max(needles,u.broadleaf))
    const scatter=leaf.mul(through).mul(through),soft=facing.mul(.56).add(.19)
    let lit=vec3(facing).add(vec3(1,.79,.37).mul(scatter.mul(soft)))
    if(!this.plain){
      // On High a leaf with the sun behind it glows, and the thick middle of a spray stays dark.
      const thin=smoothstep(.1,.42,spray),glow=mix(soft,thin.mul(facing.mul(.5).add(.75)),u.fine)
      // Real leaves lose some of their green to yellow and white where the sun shines through.
      lit=vec3(facing).mul(mix(1,mix(.62,1.12,thin),u.fine.mul(leaf))).add(mix(vec3(1,.79,.37),vec3(1.04,.72,.62),u.fine).mul(scatter.mul(glow)))
    }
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
    if(!this.sun)return
    // Even in rain the brightest sky is toward the sun. Keep the
    // directional component broad and let skylight reach the underside.
    const open=saturate(dot(normalView,this.sun).mul(.56).add(.47).add(dot(normalView,up()).mul(.28))).toVar()
    const {indirectDiffuse:sky}=(builder.context as {reflectedLight:Light}).reflectedLight
    const grey=vec3(dot(sky,vec3(.24,.62,.14)))
    sky.assign(mix(sky,grey,float(.39).sub(open.mul(.21))).mul(mix(vec3(.66,.72,.95),this.u.canopyLight,open)))
    If(u.depth.greaterThan(0),()=>{
      // Light passes from leaf to leaf, so summer shade stays a deep green.
      // Needles are darkest and need the most.
      const needles=step(2,cell).mul(step(cell,3))
      const lift=mix(vec3(1.9,2.1,1.4),vec3(4.4,4.6,2.5),needles)
      sky.mulAssign(mix(vec3(1),lift,u.depth.mul(step(cell,4)).mul(max(open.oneMinus(),needles.mul(.2)))))
    })
    if(this.plain)return
    // On High the shade of a crown is green light from the leaves around it, most towards the sun.
    const towards=saturate(dot(this.sun,positionViewDirection).negate()),leafy=step(cell,1).mul(u.broadleaf).mul(u.fine)
    sky.mulAssign(mix(vec3(1),vec3(1.12,1.2,.84).add(vec3(1.05,.78,.6).mul(towards.mul(towards)).mul(smoothstep(.1,.42,spray))),leafy))
  }
}

export class FloraMaterial extends LitMaterial {
  constructor(readonly atlas:Texture,private readonly _u:FloraUniforms,private readonly _cell:F,private readonly _height:F,private readonly _plain:boolean){super()}
  override setupLightingModel(){return new LeafLight(this._u,this._cell,this._height,this._plain)}
}

/** How many times wider than a pixel a phone looks at the picture of a tree nearby and far away. */
const NEAR=2.2,FAR=1.2
/** The alpha that crowns leave in the picture. */
const MARK=.01
/** On High a leaf that covers part of a pixel fills as many of its samples, so that thin twigs do not come and go.
 * Alpha then says how many, and the blending puts the mark of foliage in its place. */
export function softenEdges(m:FloraMaterial,on:boolean){
  m.alphaToCoverage=on
  m.blending=on?CustomBlending:NormalBlending
  m.blendSrc=OneFactor
  m.blendDst=m.blendDstAlpha=ZeroFactor
  m.blendSrcAlpha=ConstantAlphaFactor
  m.blendAlpha=MARK
  m.needsUpdate=true
}

/** Crowns of one level of detail. The shadow pass takes its bend, cutout and fade from the same nodes.
 * A `plain` one never gets the leaves of High, and a phone pays nothing for them. */
export function floraMaterial(atlas:Texture,level:0|1|2,u:FloraUniforms,fade?:Fade,plain=false){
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
      tint.assign(vec3(own.x.sub(cell.mul(2)),own.yz))
      // Mirror the same atlas projection at both distances.
      const x=position.x.mul(select(fract(phase).lessThan(.5),-1,1)).add(sway).toVar()
      // A tree's bearing depends on eye position only. Panning inside
      // the tram must not spin the crown or move its foot.
      const eye=cameraPosition.xz.sub(origin.xz).toVar(),front=eye.mul(inverseSqrt(max(.0001,dot(eye,eye)))).toVar()
      const flat=vec2(front.y,front.x.negate()).mul(x).add(front.mul(p.z))
      p.assign(vec3(flat.x,p.y,flat.y))
      // Project all slices onto one rounded envelope.
      const offset=modelViewMatrix.mul(vec4(matrix.mul(vec4(p,0)).xyz,0)).xyz
      facing.assign(vec3(offset.xy.div(length(matrix.mul(vec4(0,1,0,0)).xyz)).sub(up().xy.mul(.44)),.32))
    }else{
      p.x.addAssign(sway)
      // Cells 7 and 15 are bark. A crown's autumn or snow colour must not stain it.
      const bark=uv().x.greaterThan(.75).and(mod(floor(float(1).sub(uv().y).mul(4)),2).greaterThan(.5))
      tint.assign(select(bark,vec3(grey(own)),own))
    }
    const placed=matrix.mul(vec4(p,1)).xyz
    if(!fade)return placed
    const end=fade==='shrub'?u.shrubRadius:u.eye.y
    shown.assign(smoothstep(max(0,end.sub(20)),end,distance(origin.xz,u.eye.xz)))
    // Fold fully covered instances into a point before rasterisation.
    return select(fade==='in'?shown.lessThanEqual(0):shown.greaterThanEqual(1),origin,placed)
  })()
  // Cells count from the top left, and the proxies fill the lower half.
  const cell=floor(at.x.mul(4)).add(floor(float(1).sub(at.y).mul(4)).mul(4)).sub(level?8:0)
  const paint=Fn(()=>{
    // Limit mip bleed from neighbouring cells on grazing cards in both passes.
    // A phone draws fewer pixels, and the small bright leaves of a tree nearby would sparkle. It takes a softer copy of the picture there.
    // Far away the leaves are finer than a pixel anyway, and a softer copy would only blur the crown. Needles are painted as before.
    const wide=at.mul(2048),apart=max(dot(dFdx(wide),dFdx(wide)),dot(dFdy(wide),dFdy(wide))).toVar()
    const softer=mix(1,mix(NEAR,FAR,smoothstep(1,2.5,log2(max(apart,1)).mul(.5))),u.depth.mul(u.fine).mul(step(2,cell).mul(step(cell,3)).oneMinus())).toVar()
    const least=(d:Node<'vec2'>)=>clamp(d.mul(softer),vec2(-.025),vec2(.025))
    const texel=texture(atlas,at).grad(least(dFdx(at)),least(dFdy(at))).toVar()
    // Mip filtering mixes the cutout with transparent black.
    const bare=texel.rgb.div(max(.35,texel.a)).toVar(),colour=attribute<'vec3'>('color','vec3').mul(tint).toVar()
    spray.assign(grey(bare))
    if(level){
      // Far trees are one picture. Only the birch has a trunk pale enough to take a tint.
      const birch=step(at.x,.25).mul(step(.25,at.y)).mul(step(at.y,.5))
      colour.assign(mix(colour,vec3(grey(colour)),birch.mul(smoothstep(.55,.75,min(bare.g,bare.b)))))
    }
    if(plain)return vec4(bare.mul(colour),texel.a)
    // Fine twigs and leaves thin out in the smaller copies of the picture. Give them back their share.
    const lost=clamp(log2(max(apart.mul(softer).mul(softer),1)).mul(.5),0,4).mul(u.fine)
    const alpha=texel.a.mul(lost.mul(.14).add(1)).toVar()
    // Sharp nearby. Smaller twigs and leaves are more of a haze.
    const soft=max(fwidth(alpha).mul(.6),min(lost.mul(.16),.3)).add(.001)
    covered.assign(smoothstep(max(.03,float(cut).sub(soft)),float(cut).add(soft),alpha))
    return vec4(bare.mul(colour),alpha)
  })()
  const m=new FloraMaterial(atlas,u,cell,level?fract(at.y.mul(4)):float(.7),plain)
  m.side=DoubleSide
  m.alphaTest=cut
  // Soft edges reach further out.
  if(!plain)m.alphaTestNode=mix(cut,.04,u.fine)
  m.positionNode=place
  m.colorNode=paint
  // Both faces of a leaf take the same light.
  m.normalNode=level?normalize(facing):normalViewGeometry
  // Low alpha marks foliage for the lamp pass. Nothing blends with it. At zero
  // Three paints it black where it draws straight to the screen.
  m.outputNode=vec4(output.rgb,plain?MARK:mix(MARK,covered,u.fine))
  if(fade){
    // Static screen-door coverage keeps the cutouts opaque/depth-tested
    // and gives the near crown and its proxy complementary coverage.
    const threshold=fract(fract(dot(floor(screenCoordinate.xy),vec2(.06711056,.00583715))).mul(52.9829189))
    m.maskNode=fade==='in'?threshold.lessThan(shown):threshold.greaterThanEqual(shown)
  }
  return steady(m,atlas)
}
