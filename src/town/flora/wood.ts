import {DoubleSide,type Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,attribute,cameraPosition,cameraViewMatrix,clamp,cross,dFdx,dFdy,distance,dot,exp,float,floor,fract,instanceColor,length,max,min,mix,normalFlat,normalGeometry,normalize,
  output,positionGeometry,pow,property,referenceAttribute,select,sin,smoothstep,step,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {raised} from '../../render/dress.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {rime} from '../../render/frost.js'
import {NEEDLES,frosts} from '../../render/rime.js'
import {LeafLight,MARK,bareEnd,gale,needled,spray,wood,type FloraUniforms} from './shader.js'
import {BARK,NEEDLE,TWIG} from './habits.js'
import {COARSE,GRAIN,LINE,PIXEL,RINGS,SPREAD} from './timber.js'

type V3=Node<'vec3'>
const byKind=(table:readonly (readonly [number,number,number,number?])[],kind:Node<'float'>)=>
  table.slice(1).reduce<V3>((all,[r,g,b],i)=>mix(all,vec3(r,g,b),step(i+.5,kind)) as V3,vec3(table[0][0],table[0][1],table[0][2]))
const furrows=(kind:Node<'float'>)=>BARK.slice(1).reduce<Node<'float'>>((all,row,i)=>mix(all,row[3],step(i+.5,kind)),float(BARK[0][3]))
/** How high the bark stands, from 0 in a furrow. */
const relief=property('float','woodRelief')
/** The wood of trees without leaves, from the trunk to the last twig, with the snow that lies on it. */
export class WoodMaterial extends SheenMaterial {
  constructor(private readonly _atlas:TextureNode,private readonly _u:FloraUniforms){
    super()
    const u=_u,facing=varyingProperty('vec3','woodNormal'),lay=varyingProperty('vec4','woodLay'),kind=varyingProperty('vec2','woodKind'),thickness=varyingProperty('vec3','woodThickness'),needle=varyingProperty('float','woodNeedle'),blade=varyingProperty('vec4','woodBlade')
    this.positionNode=Fn(()=>{
      const matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>,own=referenceAttribute('instanceColor','vec3') as unknown as V3
      const grain=attribute<'vec4'>('grain','vec4').mul(vec4(...GRAIN)).toVar(),origin=matrix.mul(vec4(0,0,0,1)).xyz.toVar(),phase=dot(origin.xz,vec2(.43,.29)).toVar()
      instanceColor.assign(vec3(1))
      const kept=floor(own.x),light=fract(own.x).mul(2),leaf=step(3.5,grain.w)
      const wide=length(matrix.mul(vec4(1,0,0,0)).xyz).toVar(),tall=length(matrix.mul(vec4(0,1,0,0)).xyz).toVar()
      const {gust,sway}=gale(u,origin,phase,tall,positionGeometry.y),bend=positionGeometry.toVar()
      // Boughs give way before the trunk does, and the thin ones first of all.
      const branch=sin(u.time.mul(2.3).add(phase).add(dot(positionGeometry,vec3(9,5,7)))).mul(gust.mul(.7).add(.3))
      bend.y.addAssign(length(positionGeometry.xz).mul(branch).mul(u.wind).mul(.02))
      const range=max(length(vec2(distance(origin.xz,u.eye.xz),tall.mul(.4))).mul(u.sparing),step(own.z,-.5).mul(RINGS[3])).toVar()
      // Far leaves are larger and fewer, so that the crown stays as full. A leaf turns about its stalk in the wind.
      const big=range.mul(SPREAD).add(1).toVar(),flutter=sin(u.time.mul(6.1).add(phase.mul(5)).add(grain.w.mul(90)).add(positionGeometry.x.mul(40))).mul(gust.mul(gust).add(.18)).mul(u.wind).mul(.22)
      const stays=smoothstep(grain.y.mul(.85),grain.y,u.leaves.div(big.mul(big)))
      bend.addAssign(normalGeometry.add(vec3(normalGeometry.z,normalGeometry.x.abs(),normalGeometry.x.negate()).mul(flutter)).mul(grain.x).mul(big).mul(stays).mul(u.leafSize).mul(leaf))
      const p=matrix.mul(vec4(bend,1)).xyz.toVar()
      p.xz.addAssign(sway)
      const flat=step(.95,grain.w.abs()),needles=step(1.5,grain.w.abs()).sub(leaf).toVar(),side=clamp(grain.w,-1,1),way=normalize(matrix.mul(vec4(normalGeometry.add(vec3(0,leaf.mul(.01),0)),0)).xyz).toVar()
      // A twig never gets thinner than a line that the picture can hold. So that the crown stays as open as it is, the
      // fewer of them are there the further away it stands.
      const radius=grain.x.mul(wide).add(frosts()?rime.mul(flat.sub(needles).sub(leaf)).mul(.0032):0).toVar(),least=range.mul(range.mul(LINE[1]).add(LINE[0])).mul(PIXEL).mul(needles.mul(range).mul(COARSE).add(1)).toVar()
      const there=smoothstep(grain.y.mul(.8).sub(.01),grain.y.add(.01),radius.div(least))
      // A needle ends in a point.
      const full=max(radius,least.mul(flat)).mul(there).mul(step(2.5,grain.w).oneMinus()).toVar()
      const toEye=normalize(cameraPosition.sub(p)),across=normalize(cross(way,toEye)).toVar()
      const edge=across.mul(side)
      p.addAssign(mix(way,edge,flat).mul(full))
      const front=cross(across,way),n=normalize(mix(mix(way,edge.mul(.9).add(front.mul(.45)),flat),way.mul(.7).add(front.mul(.5)).add(edge.mul(.25)),needles)).toVar()
      // The crown as a whole is round, and a leaf far away takes its light from there.
      n.assign(mix(n,normalize(matrix.mul(vec4(positionGeometry.sub(vec3(0,.55,0)),0)).xyz),leaf))
      // Snow lies where the wood is flat enough, more of it in the forks. Wind has shaken some of it off.
      const at=grain.z.mul(tall),lumps=sin(at.mul(5.3).add(phase.mul(3)).add(positionGeometry.x.mul(90))).mul(.3).add(sin(at.mul(13.7).add(positionGeometry.y.mul(170))).mul(.2)).add(.62)
      const load=lumps.add(exp(at.mul(-3.4)).mul(.6)).mul(u.broadleaf.oneMinus()).toVar()
      const above=smoothstep(.2,.8,n.y)
      p.y.addAssign(above.mul(needles.add(leaf).oneMinus()).mul(load).mul(min(.075,radius.mul(.8).add(.007))).mul(there))
      facing.assign(cameraViewMatrix.mul(vec4(n,0)).xyz)
      lay.assign(vec4(mix(n.y,way.y,needles),mix(load,grain.z,needles.add(leaf)),grain.w,at))
      needle.assign(needles.add(leaf.mul(2)))
      kind.assign(vec2(kept,light))
      blade.assign(vec4(floor(own.y).div(255),own.z,fract(own.y),smoothstep(5,45,range)))
      thickness.assign(vec3(radius,positionGeometry.y.mul(tall),positionGeometry.y))
      const gone=step(bareEnd(u,phase),distance(origin.xz,u.eye.xz))
      return select(gone.greaterThan(.5),origin,p)
    })()
    this.colorNode=Fn(()=>{
      const leaf=step(1.5,needle),leafy=step(.5,needle).sub(leaf),sky=lay.y,pine=step(5.5,kind.x).mul(step(kind.x,6.5))
      wood.assign(step(needle,.5))
      spray.assign(mix(.02,.12,sky))
      const {x:radius,y:height}=thickness,thick=smoothstep(.012,.04,radius).toVar(),white=step(kind.x,.5)
      // The sheet of leaves holds a square of pale and one of dark bark. Along the trunk every other one is upside down.
      const fold=fract(lay.w.mul(.55)).mul(2).sub(1).abs(),round=lay.z.mul(.5).add(.5)
      const row=mix(3,1,white.mul(step(.9,height.add(sin(lay.z.mul(9).add(height.mul(5))).mul(.35)))))
      const at=vec2(round.mul(.92).add(3.04),float(3).sub(row).add(fold.mul(.74).add(.2))).div(4)
      const least=(d:Node<'vec2'>)=>clamp(d,vec2(-.02),vec2(.02)),bark=_atlas.sample(at).grad(least(dFdx(at)),least(dFdy(at))).rgb.toVar()
      const grey=dot(bark,vec3(.3,.59,.11)).toVar()
      // An oak has deep furrows, and a maple or a cherry is nearly smooth.
      const depth=furrows(kind.x),middle=mix(.48,.105,step(2,row)),cut=pow(max(grey,.004).div(middle),depth.sub(1))
      // The upper trunk of a pine is orange.
      const rust=mix(vec3(1),vec3(3.4,1.75,.95),pine.mul(smoothstep(.26,.5,thickness.z.add(sin(lay.z.mul(8)).mul(.03)))))
      const trunk=mix(vec3(grey),bark,.35).mul(cut).mul(byKind(BARK,kind.x)).mul(rust)
      relief.assign(grey.mul(thick).mul(depth))
      const colour=mix(byKind(TWIG,kind.x),trunk,thick).mul(kind.y).toVar()
      // Little light finds the foot of a tree.
      colour.mulAssign(exp(height.mul(-2.2)).mul(-.45).add(1))
      const lies=smoothstep(.36,.56,lay.x.add(lay.y.sub(.62).mul(.62)).sub(grey.mul(.25).mul(thick)).sub(smoothstep(.004,.02,radius).oneMinus().mul(.34)))
      colour.assign(mix(colour,vec3(.8,.85,.92),lies.mul(step(.12,lay.y)).mul(u.broadleaf.oneMinus())))
      // Needles are dark inside the crown. Snow lies on those that see the sky.
      const snow=smoothstep(.74,1,lay.x.mul(.55).add(sky)).mul(u.broadleaf.oneMinus())
      const green=mix(vec3(...NEEDLE[2]),vec3(...NEEDLE[3]),step(6.5,kind.x)).mul(sky.mul(.7).add(.3)).mul(kind.y)
      needled.assign(mix(snow.oneMinus(),1,leaf))
      colour.assign(mix(colour,mix(green,vec3(.74,.8,.88),snow),leafy))
      // No two leaves have the same green. Those inside see others and little of the sky.
      const tone=lay.z.sub(4),fresh=blade.rgb.mul(mix(vec3(.7,.74,.8),vec3(1.32,1.24,1.1),tone)).mul(sky.mul(.7).add(.3)).mul(kind.y)
      colour.assign(mix(colour,fresh,leaf))
      // Needles of ice cover a thin twig all around, and the outer needles of a conifer. On boughs and trunks they fill the furrows of the bark, from the side of the sky.
      if(frosts())colour.assign(mix(colour,NEEDLES,rime.mul(leaf.oneMinus()).mul(mix(1,smoothstep(.2,.9,sky).mul(.7),leafy)).mul(mix(.94,smoothstep(.1,.9,lay.x.mul(.35).add(grey.mul(-1.6)).add(.75)).mul(smoothstep(.04,.17,radius).mul(-.5).add(.85)),thick))))
      return vec4(colour,1)
    })()
    this.normalNode=mix(raised(relief.mul(.02),normalize(facing)),normalize(mix(normalFlat,normalize(facing),blade.w.mul(.6).add(.15))),step(1.5,needle))
    this.roughnessNode=mix(.92,.5,step(1.5,needle))
    this.outputNode=vec4(output.rgb,MARK)
    this.side=DoubleSide
    this.wear(_atlas.value)
  }
  wear(atlas:Texture){steady(this,atlas,this._u.sheet)}
  override setupLightingModel(){
    const needle=varyingProperty('float','woodNeedle')
    return new LeafLight(this._u,mix(mix(15,2,needle),1,step(1.5,needle)),float(.7),true,false,step(1.5,needle))
  }
}
