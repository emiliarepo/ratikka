import * as T from 'three'
import {NodeMaterial} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,exp,float,length,max,mix,normalize,positionGeometry,smoothstep,varyingProperty,vec2,vec3,vec4,viewportSize} from 'three/tsl'
import type {Strike} from '../../core/storm.js'
import {flares} from '../../render/flares.js'
import {number} from '../../render/gpu/nodes.js'
import {STRIKE,rainVeil,storm} from '../../render/storm.js'
import type {Sky} from '../../render/weather.js'
import {createHold} from '../midnight/glow.js'
import type {Piece} from './plan.js'

/** Pieces that one strike can have. */
const MOST=900
/** Metres across the channel with the glow around it, and how much of that is the channel. */
const WIDE=20,CORE=.075
/** How bright it is beside the lamps of the town, and what of its light the street gets: straight, from the open sky, and in the air. */
const BRIGHT=15,STRAIGHT=2.3,SKY=.85,AIR=.17
/** Metres at which a strike has lost half of its light. */
const HALF=850

/** The channel of a strike, and the light that it throws on the city. One at a time, as the plan never has two. */
export function createBolts(scene:T.Scene,sky:Sky,ground:{height(x:number,z:number):number|undefined}){
  const {sun,fill,u}=sky,held=createHold(sky),now=number(),top=number(1)
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,0,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  const [from,to]=['boltFrom','boltTo'].map(name=>{
    const row=new T.InstancedBufferAttribute(new Float32Array(MOST*4),4).setUsage(T.DynamicDrawUsage)
    g.setAttribute(name,row)
    return row
  })
  g.instanceCount=0
  const across=varyingProperty('float','boltAcross'),glow=varyingProperty('float','boltGlow'),core=varyingProperty('float','boltCore')
  const mat=new NodeMaterial()
  Object.assign(mat,{name:'Lightning',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  mat.vertexNode=Fn(()=>{
    const a=attribute<'vec4'>('boltFrom','vec4'),b=attribute<'vec4'>('boltTo','vec4'),s=positionGeometry.x,out=vec4(2,2,2,1).toVar()
    If(now.greaterThan(0),()=>{
      const p=mix(a.xyz,b.xyz,s).toVar(),q=mix(b.xyz,a.xyz,s).toVar(),one=cameraViewMatrix.mul(vec4(p,1)).toVar(),two=cameraViewMatrix.mul(vec4(q,1)).toVar()
      const away=max(one.z.negate(),1).toVar(),pixel=away.mul(2).div(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(viewportSize.y)).toVar()
      const flat=one.xy.div(one.z).sub(two.xy.div(two.z)).mul(mix(-1,1,s)).toVar(),side=normalize(vec2(flat.y.negate(),flat.x).add(vec2(1e-6,0))).toVar()
      // Branches are thinner. Nothing is thinner than a pixel, and what is made wider gives up some of its light.
      const thick=a.w.sqrt().mul(WIDE*CORE),seen=max(thick,pixel.mul(1.5)).toVar(),wide=max(a.w.sqrt().mul(WIDE*.5),seen.mul(3)).toVar()
      one.xy.addAssign(side.mul(positionGeometry.y).mul(wide))
      across.assign(positionGeometry.y)
      core.assign(seen.div(wide).mul(.5))
      const far=rainVeil(u,p).amount.oneMinus()
      glow.assign(now.mul(mix(.35,1,a.w)).mul(thick.div(seen).sqrt()).mul(smoothstep(top.sub(20),top.sub(170),p.y)).mul(mix(.25,1,far)).mul(exp(length(p.sub(cameraPosition)).div(-7000))))
      out.assign(cameraProjectionMatrix.mul(one))
    })
    return out
  })()
  mat.fragmentNode=Fn(()=>{
    const d=across.abs().toVar(),line=smoothstep(core,core.mul(.4),d),halo=exp(d.mul(-5.5)).mul(d.oneMinus()).mul(.05)
    return vec4(mix(vec3(...STRIKE),vec3(1),line.mul(.7)).mul(glow).mul(line.add(halo)).mul(BRIGHT),float(0))
  })()
  const mesh=new T.Mesh(g,mat)
  mesh.name='Salama'
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  mesh.renderOrder=9100
  scene.add(mesh)
  let drawn=-1
  const way=new T.Vector3(),tint=new T.Color(...STRIKE)
  function draw(id:number,pieces:readonly Piece[]){
    if(drawn===id)return
    drawn=id
    g.instanceCount=Math.min(MOST,pieces.length)
    for(let i=0;i<g.instanceCount;i++){
      const p=pieces[i]
      from.setXYZW(i,p.x0,p.y0,p.z0,p.share)
      to.setXYZW(i,p.x1,p.y1,p.z1,p.share)
    }
    from.needsUpdate=to.needsUpdate=true
  }
  function restore(){
    storm.struck.value=0
    if(held.lit)flares.live.value=0
    held.restore()
  }
  return {
    restore,
    /** `shut` is how far the eye is out of the sun. A strike cannot take the place of the sun while that shines. */
    light(one:{strike:Strike;now:number;pieces:readonly Piece[]}|undefined,eye:T.Vector3,open:number,shut:number){
      restore()
      now.value=one?one.now:0
      // It stays in the scene, so that its shader is there before the first strike.
      if(!one||one.now<=0)return
      const {strike,pieces}=one,far=Math.hypot(strike.x-eye.x,strike.z-eye.z),near=1/(1+(far/HALF)**2),k=one.now*open
      top.value=strike.top
      draw(strike.id,pieces)
      if(!open)return
      held.hold()
      const add=(value:T.Color,by:number)=>value.setRGB(value.r+tint.r*by,value.g+tint.g*by,value.b+tint.b*by)
      const lift=k*SKY*(.25+.75*near)
      add(fill.color,lift*.5)
      fill.intensity*=1+lift*.7
      for(const [value,by] of [[u.horizon.value,1],[u.hazeTint.value,1],[u.skyMid.value,.7],[u.sunside.value,1],[u.cloudShade.value,.7]] as const)add(value,k*AIR*by*(.4+.6*near))
      if(shut>.99){
        way.set(strike.x-eye.x,0,strike.z-eye.z).normalize()
        way.y=Math.min(1.4,Math.max(.2,strike.top*.45/Math.max(40,far)))
        sun.position.copy(sun.target.position).addScaledVector(way.normalize(),160)
        sun.color.copy(tint)
        sun.intensity=STRAIGHT*k*(.2+.8*near)
        storm.struck.value=1
      }
      flares.live.value=1
      flares.places.forEach((place,i)=>{place.set(0,1e5,0,1);flares.tints[i].set(0,0,0,0)})
      const low=ground.height(strike.x,strike.z)??0
      for(const [i,share] of [.15,.5,.85].entries()){
        flares.places[i].set(strike.x,low+(strike.top-low)*share,strike.z,130)
        flares.tints[i].set(tint.r*k*near*3,tint.g*k*near*3,tint.b*k*near*3,0)
      }
    },
    clear(){restore();now.value=0},
    dispose(){scene.remove(mesh);g.dispose();mat.dispose()},
  }
}
