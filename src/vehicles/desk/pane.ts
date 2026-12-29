import {AddEquation,BufferGeometry,CustomBlending,Float32BufferAttribute,Mesh,OneFactor,ZeroFactor,type Object3D} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,acos,atan,dot,exp,float,fwidth,length,max,min,mix,normalize,pow,reflect,select,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {openSky} from '../../render/gpu/lit.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {ownTriple,steady} from '../../render/gpu/nodes.js'
import {tones,windowSun} from '../../render/rainlight/shaders.js'
import {CabMaterial,aside,eye,hood,lamp,lampLight,pane,place as p,skyLight,streetShade,sun,sunLight,type F,type Opening,type V3} from './light.js'

const one=float(1)
const pivot=ownTriple<CabMaterial>(m=>m.pivot),sweep=ownTriple<CabMaterial>(m=>m.sweep)

/** The way across the scratches of the wiper at a place on the glass, which scratch it is, in metres along the blade, and
 * how far inside the area that the blade wipes. */
const wiped=Fn(([at]:[Node<'vec2'>])=>{
  const across=vec2(0,1).toVar(),along=float(0).toVar(),inside=float(-1).toVar()
  If(sweep.y.greaterThan(0),()=>{
    If(pivot.z.greaterThan(0),()=>{
      // A pair of upright blades mirrors at the middle. A single one turns below it.
      const side=select(pivot.x.greaterThan(0),select(at.x.lessThan(0),-1,1),1),c=at.x.mul(side).sub(pivot.x).div(pivot.z).toVar()
      const turn=acos(c.clamp(-1,1)).toVar()
      across.assign(vec2(c.clamp(-1,1).mul(side),sin(turn)))
      along.assign(at.y.sub(sin(turn).mul(pivot.z)))
      inside.assign(min(min(along.sub(sweep.x),sweep.y.sub(along)),sweep.z.sub(abs(c)).mul(pivot.z)))
    }).Else(()=>{
      const from=at.sub(pivot.xy).toVar()
      along.assign(length(from))
      across.assign(from.div(max(along,.01)))
      inside.assign(min(min(along.sub(sweep.x),sweep.y.sub(along)),sweep.z.sub(abs(atan(from.x,from.y))).mul(along)))
    })
  })
  return vec3(atan(across.y,across.x),along,inside)
})

/** What a light behind the glass shows on it: a film of dust, thinner where the wiper goes, and the fine scratches that the
 * wiper has left. Each scratch glints where it runs across the way to the light, so together they draw rays around it. */
function against(way:V3,view:V3){
  const near=dot(view,way).max(0).toVar(),sum=float(0).toVar()
  If(near.greaterThan(.55),()=>{
    const at=wiped(p.xy).toVar(),t=pane.x.mul(eye.y.sub(.97)).sub(eye.z).div(min(way.z.sub(way.y.mul(pane.x)),-.05))
    const from=p.xy.sub(eye.add(way.mul(t)).xy).toVar(),far=length(from).toVar()
    const clean=smoothstep(-.004,.012,at.z)
    const film=grain(p.xy.mul(vec2(2.3,1.7))).mul(.6).add(grain(p.xy.mul(vec2(31,3.1))).mul(.5)).mul(mix(1.5,.5,clean)).add(.1)
    // Water ran down here once and left its salt.
    const runs=smoothstep(.62,.9,grain(vec2(p.x.mul(13),p.y.mul(.35)))).mul(clean.oneMinus()).mul(.9)
    const texel=fwidth(at.y).toVar(),fine=smoothstep(.0011,.004,texel).oneMinus()
    const lines=pow(grain(vec2(at.y.mul(300),at.x.mul(.17))),5).mul(2.4).mul(fine).add(fine.oneMinus().mul(.18))
    const glint=pow(abs(dot(from.div(max(far,.001)),vec2(at.x.cos(),at.x.sin()))),90).mul(lines).mul(clean)
    const grains=smoothstep(.985,1,speck(p.xy.mul(700).floor())).mul(smoothstep(.0009,.0022,texel).oneMinus())
    const close=pow(near,34),wide=pow(near,7)
    sum.assign(film.add(runs).mul(close.mul(.045).add(wide.mul(.007))).add(glint.mul(exp(far.mul(-3.1))).mul(.16)).add(grains.mul(close.mul(.3).add(wide.mul(.05)))))
  })
  return sum
}

/** The top of the desk, mirrored in the foot of the windscreen, and the glow of the screens above it at night. */
function mirrored(view:V3):V3{
  const n=normalize(vec3(pane.y.mul(p.x).mul(-2),pane.x.negate(),1)).toVar(),ray=reflect(view,n).toVar(),light=vec3(0).toVar()
  If(ray.z.greaterThan(.02),()=>{
    // The desk rises from the glass towards the hood.
    const rise=hood.y.add(p.z.sub(hood.z).mul(.5)).sub(p.y),t=rise.div(min(ray.y.sub(ray.z.mul(.5)),-.02)).toVar(),at=p.add(ray.mul(t)).toVar()
    const x=at.x.sub(aside).toVar(),screens=smoothstep(.02,-.02,abs(x).sub(hood.x)),ridge=mix(hood.z.sub(.16),hood.z,screens)
    const on=smoothstep(.006,-.006,at.z.sub(ridge)).mul(step(0,t)).toVar()
    const glass=one.sub(abs(dot(view,n))).pow(5).mul(.92).add(.08).toVar()
    If(on.greaterThan(0),()=>{
      const sky=(tones.horizon as unknown as V3).mul(.6).add(vec3(.3,.24,.17).mul(windowSun)).add(vec3(.2,.14,.08).mul(skyLight.oneMinus()))
      const direct=sun.y.max(0).mul(windowSun).toVar()
      If(direct.greaterThan(.01),()=>{direct.mulAssign(streetShade(at))})
      // A sheet of paper that somebody has left behind the hood.
      const corner=abs(vec2(x.sub(.3).add(at.z.sub(.47).mul(.2)),at.z.sub(.47).sub(x.sub(.3).mul(.2)))).sub(vec2(.1,.06))
      const paper=smoothstep(.003,-.003,max(corner.x,corner.y)).mul(step(.25,hood.x))
      const albedo=mix(vec3(.05,.052,.055),vec3(.62,.6,.54),paper)
      light.addAssign(albedo.mul(sky.add(sunLight().mul(direct).mul(.5)).add(lampLight().mul(lamp.y.max(0)).mul(.4))).mul(openSky).mul(on).mul(glass))
    })
    const up=hood.z.sub(p.z).div(ray.z),over=p.y.add(ray.y.mul(up)).sub(hood.y).toVar(),beside=abs(p.x.add(ray.x.mul(up)).sub(aside)).toVar()
    const each=abs(beside.sub(hood.x.mul(.69).mul(step(hood.x.mul(.34),beside))))
    const glow=smoothstep(0,.03,over).mul(exp(over.mul(-9))).mul(smoothstep(hood.x.mul(.36),hood.x.mul(.24),each))
    light.addAssign(vec3(.05,.066,.074).mul(glow).mul(glass).mul(mix(one,.25,skyLight)))
  })
  return light
}

const glass=Fn(()=>{
  const view=normalize(p.sub(eye)).toVar(),light=mirrored(view).toVar()
  const bright=windowSun.mul(openSky).toVar()
  If(bright.greaterThan(.02),()=>{
    const seen:F=against(sun,view).toVar()
    If(seen.greaterThan(.0005),()=>{light.addAssign(sunLight().mul(windowSun).mul(seen).mul(streetShade(eye)))})
  }).Else(()=>{light.addAssign(lampLight().mul(against(lamp,view)).mul(.3))})
  return light
})

/** The inner face of the windscreen. It adds its light to the street behind it and is only shown to an eye in the cab. */
export function cabPane(opening:Opening){
  const {rake,bow,width,foot,top}=opening,n=10,geometry=new BufferGeometry(),corners:number[]=[],index:number[]=[]
  for(let i=0;i<=n;i++)for(const y of [foot,top]){
    const x=(i/n*2-1)*width
    corners.push(x,y,rake*(y-.97)+bow*x*x+.012)
    if(i<n&&y===foot)index.push(i*2,i*2+2,i*2+1,i*2+1,i*2+2,i*2+3)
  }
  geometry.setAttribute('position',new Float32BufferAttribute(corners,3))
  geometry.setIndex(index)
  const material=new CabMaterial(opening)
  material.colorNode=glass()
  Object.assign(material,{transparent:true,depthWrite:false,fog:false,toneMapped:false,blending:CustomBlending,blendEquation:AddEquation,
    blendSrc:OneFactor,blendDst:OneFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor})
  const mesh=new Mesh(geometry,steady(material))
  mesh.name='Cab pane'
  mesh.renderOrder=9500
  mesh.visible=false
  return mesh
}
let inside:Object3D|null=null
/** Say which vehicle has the eye in its cab. Only there does the glass show what it mirrors. */
export function lookThrough(car:Object3D|null){
  if(car===inside)return
  for(const [from,on] of [[inside,false],[car,true]] as const)from?.traverse(o=>{if(o.name==='Cab pane')o.visible=on})
  inside=car
}
