import {standing} from '../../render/standing.js'
import {ConstantAlphaFactor,CustomBlending,DataArrayTexture,DoubleSide,LinearFilter,LinearMipmapLinearFilter,OneFactor,PlaneGeometry,RGBAFormat,ZeroFactor} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,atan,cameraPosition,cameraViewMatrix,clamp,cos,dFdx,dFdy,distance,dot,exp,float,floor,fract,fwidth,instanceColor,inverseSqrt,length,max,mix,mod,normalize,output,positionGeometry,property,referenceAttribute,saturate,select,sign,sin,smoothstep,step,texture,uv,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {rime} from '../../render/frost.js'
import {grit} from '../../render/grit.js'
import {SUNKEN,cleared,laden,laidBy} from '../../render/winter-day.js'
import {NEEDLES,frosts} from '../../render/rime.js'
import {byKind} from './bark.js'
import {BARK,NEEDLE,TWIG,WHITE_FROM,WHITE_TO} from './habits.js'
import {ACROSS,FRAME,HIGH,SIDES,THICK,type Portrait} from './portrait.js'
import {LeafLight,MARK,bareTrade,gale,needled,spray,sunk,turnOf,wood,type FloraUniforms} from './shader.js'
import {CROWD_STEPS} from './crowd.js'
import {boughOf,freshOf,keptOf,leafTone,seasonOf,sheerOf} from './leaves.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Fine twigs that fan out from the top of the trunk: the share of a point that they cover. `x` and `y` are shares of the height of the tree. Too far away to
 * be told apart they are an even veil. `open` is how much light the place gets: inside a crown they are dense, and at its edge there are few. */
function twigs(x:F,y:F,phase:F,open:F){
  const up=y.sub(.12).toVar(),turn=atan(x,up.max(.02)).toVar(),far=length(vec2(x,up)).toVar(),cut=mix(.88,.98,open).toVar()
  const gaps=[turn.mul(74).add(sin(far.mul(31).add(turn.mul(9)).add(phase)).mul(2.2)),turn.mul(-47).add(far.mul(41)).add(sin(turn.mul(23).add(phase.mul(3))).mul(1.8))].map(at=>{
    const wide=fwidth(at).toVar(),line=smoothstep(cut.sub(wide.mul(.3)),cut.add(wide.mul(.3)),sin(at).abs())
    return mix(line,mix(.31,.13,open),smoothstep(1,2.2,wide)).oneMinus()
  })
  return gaps[0].mul(gaps[1]).oneMinus()
}

/** The pictures of all grown trees, eight for each. Which numbers they hold is in `portrait.ts`. */
/** With `wide` each sheet has room for a second picture of the same tree on its right half. A graphics card allows no more than 256 sheets. */
export function createAlbum(places:number,wide=false){
  const across=ACROSS*(wide?2:1)
  const sheet=()=>{
    const map=new DataArrayTexture(new Uint8Array(across*HIGH*4*SIDES*places),across,HIGH,SIDES*places)
    map.format=RGBAFormat
    map.magFilter=LinearFilter
    map.minFilter=LinearMipmapLinearFilter
    map.generateMipmaps=true
    map.anisotropy=4
    return map
  }
  const light=sheet(),body=sheet()
  return {light,body,
    put(place:number,picture:Portrait,right=false){
      const row=ACROSS*4,first=place*SIDES*HIGH
      for(const [to,from] of [[light,picture.light],[body,picture.body]] as const){
        const data=to.image.data as Uint8Array
        if(!wide)data.set(from,first*row)
        else for(let y=0;y<SIDES*HIGH;y++)data.set(from.subarray(y*row,(y+1)*row),(first+y)*row*2+(right?row:0))
      }
    },
    /** The pictures of an album with one on each sheet, all on the left. */
    take(other:{light:DataArrayTexture;body:DataArrayTexture}){
      for(let place=0;place<places;place++){
        const part=(map:DataArrayTexture)=>(map.image.data as Uint8Array<ArrayBuffer>).subarray(place*SIDES*ACROSS*HIGH*4,(place+1)*SIDES*ACROSS*HIGH*4)
        this.put(place,{light:part(other.light),body:part(other.body)})
      }
    },
    /** Send what has come to the graphics card. */
    show(){light.needsUpdate=body.needsUpdate=true},
    dispose(){light.dispose();body.dispose()}}
}
export type Album=ReturnType<typeof createAlbum>

/** What the pictures hang on. */
export function easel(){
  const g=new PlaneGeometry(2*FRAME.side,FRAME.top-FRAME.foot)
  return g.translate(0,(FRAME.top+FRAME.foot)/2,0)
}

/** How fast the sun and the sky fade on the way down into a closed wood. A picture has the mean of many leaves, and the ones in front are the sunlit ones. */
const DEEP={sun:1,sky:1.3}

/** A tree far away. It takes the light as its leaves nearby do. With `trades` it comes in where the grown tree goes. While a year goes by the bare tree is
 * beside the one with leaves (`bared`), and each changes over on a day of its own. */
export class PortraitMaterial extends SheenMaterial {
  /** While years go by, it grows and is never cut. See render/standing.ts. */
  readonly grows=true
  readonly dry=true
  readonly translucent=float(1) as Node<'float'>
  constructor(private readonly _u:FloraUniforms,album:Album,trades:boolean,bared=false){
    super()
    const u=_u,tint=varyingProperty('vec3','farTint'),kind=varyingProperty('vec3','farKind'),way=varyingProperty('vec4','farWay'),shown=varyingProperty('float','farShown'),stand=varyingProperty('vec2','farStand'),tree=varyingProperty('vec4','farTree')
    const from=property('vec3','farFrom'),naked=varyingProperty('float','farNaked'),covered=property('float','farCovered'),mean=property('float','farMean'),green=property('float','farGreen')
    this._from=from;this._mean=mean;this._green=green
    this.positionNode=Fn(()=>{
      const matrix=standing,own=referenceAttribute('instanceColor','vec3') as unknown as V3
      const origin=matrix.mul(vec4(0,0,0,1)).xyz.toVar(),phase=dot(origin.xz,vec2(.43,.29)).toVar(),tall=length(matrix.mul(vec4(0,1,0,0)).xyz).toVar(),p=positionGeometry
      instanceColor.assign(vec3(1))
      const {sway}=gale(u,origin,phase,tall,p.y),eye=cameraPosition.xz.sub(origin.xz).toVar(),to=eye.mul(inverseSqrt(max(.0001,dot(eye,eye)))).toVar()
      // The picture from the nearest side, and the next one, which comes in while the eye goes round.
      const turn=fract(atan(to.x,to.y).sub(turnOf(phase)).sub(matrix.mul(vec4(1,0,0,0)).w).div(Math.PI*2)).mul(SIDES).toVar(),first=floor(turn.add(.5)).toVar(),off=turn.sub(first).toVar(),place=floor(own.x.div(8)).toVar()
      if(bared)naked.assign(step(u.leaves,fract(phase.mul(3.7)).mul(.5).add(.02)))
      way.assign(vec4(place.mul(SIDES).add(mod(first,SIDES)),place.mul(SIDES).add(mod(first.add(sign(off)).add(SIDES),SIDES)),off,smoothstep(.3,.7,off.abs())))
      kind.assign(vec3(floor(own.x).sub(place.mul(8)),fract(own.x).mul(2),tall))
      tint.assign(vec3(floor(own.y).div(255),own.z,fract(own.y)))
      tree.assign(vec4(to.x,to.y,phase,p.y))
      const crowd=matrix.mul(vec4(0,0,1,0)).w.toVar()
      stand.assign(vec2(floor(crowd).div(CROWD_STEPS),fract(crowd)))
      const placed=matrix.mul(vec4(to.y.mul(p.x),p.y,to.x.mul(p.x).negate(),1)).xyz.toVar()
      placed.xz.addAssign(sway)
      shown.assign(trades?bareTrade(u,phase,distance(origin.xz,u.eye.xz)):1)
      return trades?select(shown.lessThanEqual(0),origin,placed):placed
    })()
    this.colorNode=Fn(()=>{
      const step8=Math.PI*2/SIDES,at=uv(),dx=dFdx(at),dy=dFdy(at),wide=2*FRAME.side
      const pictures=(map:DataArrayTexture,place:Node<'vec2'>,layer:F)=>texture(map,bared?vec2(place.x.clamp(.004,.996).add(step(.5,naked)).mul(.5),place.y):place).depth(floor(layer.add(.5)) as unknown as Node<'int'>).grad(...(bared?[dx.mul(vec2(.5,1)),dy.mul(vec2(.5,1))] as const:[dx,dy] as const)) as unknown as V4
      /** One side, with each point moved to where it stands for an eye `turned` a little further round. */
      const look=(layer:F,turned:F)=>{
        const s=sin(turned).toVar(),c=cos(turned).toVar(),x=at.x.sub(.5).mul(wide),place=vec2(at).toVar()
        for(let i=0;i<2;i++){
          const stands=pictures(album.light,place,layer).w.sub(.5).div(.8)
          place.x.assign(x.add(stands.mul(s)).div(c).div(wide).add(.5))
        }
        const light=pictures(album.light,place,layer).toVar(),b=light.xyz.sub(.5).mul(4)
        return {light:vec3(b.x.mul(c).sub(b.z.mul(s)),b.y,b.x.mul(s).add(b.z.mul(c))),body:pictures(album.body,place,layer)}
      }
      const one=look(way.x,way.z.mul(step8)),light=vec3(one.light).toVar(),body=vec4(one.body).toVar()
      const two=look(way.y,way.z.sub(sign(way.z)).mul(step8))
      // Tufts go over from one side to the other one by one, as a mean of both would be glass where only one has leaves. Tufts smaller than a point do mix.
      const tuft=floor(at.mul(vec2(ACROSS/2,HIGH/2))),order=fract(sin(dot(tuft,vec2(12.9898,78.233))).mul(43758.5453)),soft=clamp(max(dx.length(),dy.length()).mul(HIGH/2),.08,1).toVar()
      const share=smoothstep(order.sub(soft),order.add(soft),way.w.mul(soft.mul(2).add(1)).sub(soft)).toVar()
      light.assign(mix(light,two.light,share));body.assign(mix(body,two.body,share))
      const right=vec3(tree.y,0,tree.x.negate()),out=vec3(tree.x,0,tree.y)
      from.assign(cameraViewMatrix.mul(vec4(right.mul(light.x).add(vec3(0,light.y,0)).add(out.mul(light.z)),0)).xyz)
      mean.assign(body.x)
      const needles=step(5.5,kind.x),bare=u.broadleaf.oneMinus(),bald=bare.mul(needles.oneMinus()).toVar()
      const sky=saturate(body.x.add(light.y.mul(.6))).toVar(),lot=fract(body.y.mul(7.31).add(sky.mul(3.7))).toVar(),across=at.x.sub(.5).mul(wide).toVar(),bough=boughOf(right.mul(across).add(vec3(0,tree.w,0)),tree.z).toVar()
      // Some trees are half bare, bough by bough, as they are nearby. The picture holds the leaves of a mean one.
      const fallen=bared?float(0):smoothstep(lot.mul(.8).add(.08),lot.mul(.8).add(.17),keptOf(kind.x,tree.z,bough)).oneMinus().mul(smoothstep(.4,.55,body.z)).mul(needles.oneMinus()).mul(u.autumn).toVar()
      // Snow on a bare twig is no leaf, and no sun shines through it.
      green.assign(smoothstep(.25,.7,body.z).mul(bald.oneMinus()).mul(fallen.oneMinus()))
      wood.assign(green.oneMinus())
      sunk.assign(1)
      spray.assign(.1)
      const snow=mix(bare.mul(body.y).mul(green),body.z,bald).toVar()
      needled.assign(snow.oneMinus())
      // Leaves in the colours of those nearby, with the same change from the outside of a crown to its inside in autumn.
      const leaves=leafTone(seasonOf(u,tint,kind.x,tree.z,sky,tree.w,lot,bough),body.y,sky)
      const needle=mix(vec3(...NEEDLE[2]),vec3(...NEEDLE[3]),step(6.5,kind.x))
      const radius=body.y.mul(THICK),bark=byKind(BARK.map(([r,g,b],i)=>[r*(i?.105:.5),g*(i?.105:.5),b*(i?.105:.5)] as const),kind.x)
      // The upper half of a pine is orange, and the foot of a birch is black.
      const skin=mix(bark.mul(mix(mix(.09,1,smoothstep(1,4.5,tree.w.mul(kind.z))),1,step(.5,kind.x))),vec3(.34,.155,.066),step(5.5,kind.x).mul(step(kind.x,6.5)).mul(smoothstep(.3,.5,tree.w)))
      const barked=mix(smoothstep(WHITE_FROM,WHITE_TO,radius),smoothstep(.012,.04,radius),step(.5,kind.x)).mul(fallen.oneMinus())
      // A bare twig is round, so what is seen of it looks at the eye, wherever its light comes from.
      const twig=max(bald,fallen).mul(barked.oneMinus())
      from.assign(mix(from,cameraViewMatrix.mul(vec4(out.add(vec3(0,.15,0)),0)).xyz,twig))
      // The crown shades its trunk.
      const colour=mix(mix(byKind(TWIG,kind.x),skin,barked).mul(mix(smoothstep(.1,.95,body.x).mul(.7).add(.3),1,bald)),mix(bared?mix(freshOf(u,leaves),byKind(TWIG,kind.x),naked.greaterThan(.5).select(1,0)):freshOf(u,leaves),needle,needles),green).mul(kind.y).toVar()
      colour.assign(mix(colour,vec3(.72,.77,.84),snow))
      if(cleared){
        // The clumps on the trunks nearby, seen as a mean over the width of a trunk (`stuck` in `wood.ts`).
        const height=tree.w.mul(kind.z).toVar(),clump=(texture(grit,vec2(tree.z.mul(19),height.mul(3.1)).div(256)) as unknown as V4).x
        const meets=dot(vec2(tree.x,tree.y),laidBy).negate(),piled=laden.sub(SUNKEN).div(1-SUNKEN).max(0)
        const stuck=smoothstep(-.1,.5,meets.mul(.75).add(clump.mul(1.8)).add(height.mul(-.35).exp().mul(.35)).add(piled.mul(.55)).sub(2.2)).mul(barked).mul(bare).mul(green.oneMinus())
        colour.assign(mix(colour,vec3(.72,.77,.84),stuck.mul(.9)))
      }
      if(frosts())colour.assign(mix(colour,NEEDLES,rime.mul(bare).mul(.85)))
      // Seen through a long lens the picture is larger than its points. Their soft edges were a wide rim of glass then, as blue as the sky behind it.
      // The leaves of the grown tree go one by one, and those of the picture come from its middle outwards.
      const own=trades?smoothstep(0,.7,shown):float(1),crisp=body.w.sub(.42).div(fwidth(body.w).max(.05)).add(.5),alpha=saturate(mix(crisp,body.w.mul(1.12),smoothstep(.4,.7,soft))).mul(own).toVar()
      // Its leaves go one after the other too, those at the end of the twigs first.
      if(bared)alpha.mulAssign(mix(1,smoothstep(lot.mul(.7),lot.mul(.7).add(.3),u.leaves),green.mul(needles.oneMinus()).mul(step(naked,.5))))
      // The picture has one layer. Behind a leaf that has fallen are twigs, and without them the sky shone through in the shape of a leaf and looked like a blue one.
      if(!bared)alpha.mulAssign(mix(1,twigs(across,tree.w,tree.z,sky),fallen))
      covered.assign(alpha)
      return vec4(colour,alpha)
    })()
    // A leaf far away has no side. The light of its place says where it looks.
    this.normalNode=normalize(from.add(cameraViewMatrix.mul(vec4(tree.x.mul(.25),.12,tree.y.mul(.25),0)).xyz))
    this.roughnessNode=float(.92)
    this.alphaTestNode=float(.04)
    this.alphaTest=.3
    this.outputNode=vec4(output.rgb,covered)
    this.alphaToCoverage=true
    this.blending=CustomBlending
    this.blendSrc=OneFactor
    this.blendDst=this.blendDstAlpha=ZeroFactor
    this.blendSrcAlpha=ConstantAlphaFactor
    this.blendAlpha=MARK
    this.side=DoubleSide
    steady(this,album.light,album.body)
  }
  private readonly _from:V3
  private readonly _mean:F
  private readonly _green:F
  override setupLightingModel(){
    const kind=varyingProperty('vec3','farKind'),needles=step(5.5,kind.x),stand=varyingProperty('vec2','farStand'),height=varyingProperty('vec4','farTree').w,{sky}=this._u
    // How much of the wood around it is higher than this place, as a share of the leaves that all of it has. A bare wood takes less.
    const above=stand.x.sub(height).div(stand.x.mul(.7).max(.01)).clamp(0,1).mul(stand.y).mul(this._u.leaves.mul(.7).add(.3)).toVar()
    const wood={sun:exp(above.mul(-DEEP.sun).div(sky?sky.sunDir.y.max(.3):float(.7))).mul(1.1),sky:exp(above.mul(-DEEP.sky))}
    return new LeafLight(this._u,mix(15,mix(1,2,needles),this._green),float(.7),false,false,{wood,is:this._green,upper:normalize(this._from),seen:float(1),far:float(1),vein:float(0),crown:{from:this._from,mean:this._mean,alone:1,needles,sheer:sheerOf(kind.x)}})
  }
}
