import {AddEquation,BufferGeometry,CustomBlending,DoubleSide,Float32BufferAttribute,Mesh,OneFactor,ZeroFactor} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,acos,atan,dot,exp,float,floor,fwidth,length,max,min,mix,normalize,pow,reflect,select,sin,smoothstep,step,uv,vec2,vec3} from 'three/tsl'
import {openSky} from '../../render/gpu/lit.js'
import {frost} from '../../render/frost.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {initialLevel} from '../../render/levels.js'
import {drawLater} from '../../render/optics/later.js'
import {ownTriple,steady} from '../../render/gpu/nodes.js'
import {skyIn,streetSun,windowSun} from '../../render/rainlight/shaders.js'
import {driverSeen,saloonSeen} from './behind.js'
import {LEFT,type Nose} from './console.js'
import {touched} from './film.js'
import type {Daylight} from './openings.js'
import {CabMaterial,aged,aside,dayInside,eye,hood,lamp,lampLight,pane,paper,pastArm,rim,place as p,skyLight,streetShade,sun,sunLight,throughWindows,waiting,type F,type Opening,type V3} from './light.js'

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
    const film=grain(p.xy.mul(vec2(2.3,1.7))).mul(.6).add(grain(p.xy.mul(vec2(31,3.1))).mul(.5)).mul(mix(1.5,.5,clean)).add(.1).toVar()
    // Water ran down here once and left its salt.
    const runs=smoothstep(.62,.9,grain(vec2(p.x.mul(13),p.y.mul(.35)))).mul(clean.oneMinus()).mul(.9)
    const texel=fwidth(at.y).toVar(),fine=smoothstep(.0011,.004,texel).oneMinus()
    // Fingers have pointed at things, and a sleeve has wiped the mist away. Only against the light does it show.
    if(initialLevel.deep){
      const reach=smoothstep(.62,.3,p.y.sub(rim.x)).mul(smoothstep(.3,.75,abs(p.x).div(pane.z))).toVar()
      const sleeve=smoothstep(.5,.92,grain(vec2(length(p.xy.sub(vec2(.2,1.2))).mul(210),p.x.mul(5)))).mul(smoothstep(.45,.75,grain(p.xy.mul(3.7).add(4))))
      film.addAssign(touched(p.xy.add(5)).mul(3.2).add(sleeve.mul(.8)).mul(reach).mul(frost.oneMinus()))
    }
    const lines=pow(grain(vec2(at.y.mul(300),at.x.mul(.17))),5).mul(2.4).mul(fine).add(fine.oneMinus().mul(.18))
    const glint=pow(abs(dot(from.div(max(far,.001)),vec2(at.x.cos(),at.x.sin()))),90).mul(lines).mul(clean)
    const grains=smoothstep(.985,1,speck(p.xy.mul(700).floor())).mul(smoothstep(.0009,.0022,texel).oneMinus())
    const close=pow(near,34),wide=pow(near,7)
    sum.assign(film.add(runs).mul(close.mul(.045).add(wide.mul(.007))).add(glint.mul(exp(far.mul(-3.1))).mul(.16)).add(grains.mul(close.mul(.3).add(wide.mul(.05)))))
    // The dry cold leaves the glass clean, and there is more to see behind it.
    sum.mulAssign(frost.mul(.8).oneMinus())
  })
  return sum
}

/** Dust and old polish make the top of a desk paler than its plastic when the sky lies on it. */
const DUSTY=2.2
/** The top of the desk, mirrored in the foot of the windscreen, and the glow of the screens above it at night. */
function mirrored(view:V3):V3{
  const n=normalize(vec3(pane.y.mul(p.x).mul(-2),pane.x.negate(),1)).toVar(),ray=reflect(view,n).toVar(),light=vec3(0).toVar()
  If(ray.z.greaterThan(.02),()=>{
    // The desk rises from the glass towards the hood.
    const rise=hood.y.add(p.z.sub(hood.z).mul(.5)).sub(p.y),t=rise.div(min(ray.y.sub(ray.z.mul(.5)),-.02)).toVar(),at=p.add(ray.mul(t)).toVar()
    const x=at.x.sub(aside).toVar(),screens=smoothstep(.02,-.02,abs(x).sub(hood.x)),ridge=mix(hood.z.sub(.16),hood.z,screens)
    const on=smoothstep(.006,-.006,at.z.sub(ridge)).mul(step(0,t)).toVar()
    const glass=one.sub(abs(dot(view,n)).min(1)).pow(5).mul(.92).add(.08).toVar()
    If(on.greaterThan(0),()=>{
      const sky=(skyIn as unknown as V3).mul(.6).add(vec3(.3,.24,.17).mul(windowSun)).add(vec3(.2,.14,.08).mul(skyLight.oneMinus()))
      const direct=sun.y.max(0).mul(windowSun).toVar()
      If(direct.greaterThan(.01),()=>{direct.mulAssign(streetShade(at))})
      const {deep}=initialLevel,shade=deep?mix(sky,dayInside(at,vec3(0,1,0)).mul(DUSTY),throughWindows):sky
      const ink=vec3(.05,.052,.055).toVar()
      if(deep)If(paper.greaterThan(.5),()=>{
        const off=vec2(x.sub(LEFT.x),at.z.sub(LEFT.z)).toVar(),c=Math.cos(LEFT.turn),s=Math.sin(LEFT.turn),u=off.x.mul(c).sub(off.y.mul(s)).toVar(),v=off.x.mul(s).add(off.y.mul(c)).toVar()
        const sheet=smoothstep(.004,-.004,abs(u).sub(LEFT.half)).mul(smoothstep(.004,-.004,abs(v).sub(LEFT.long/2*Math.cos(LEFT.slope))))
        // Its lines run together into bands of a paler and a darker grey.
        ink.assign(mix(ink,vec3(.2,.195,.18).mul(smoothstep(.2,.7,grain(vec2(u.mul(9),v.mul(90)))).mul(.18).add(.82)),sheet))
      })
      light.addAssign(ink.mul(shade.add(sunLight().mul(direct).mul(.5)).add(lampLight().mul(lamp.y.max(0)).mul(.4))).mul(openSky).mul(on).mul(glass))
    })
    const up=hood.z.sub(p.z).div(ray.z),over=p.y.add(ray.y.mul(up)).sub(hood.y).toVar(),beside=abs(p.x.add(ray.x.mul(up)).sub(aside)).toVar()
    const each=abs(beside.sub(hood.x.mul(.69).mul(step(hood.x.mul(.34),beside))))
    const glow=smoothstep(0,.03,over).mul(exp(over.mul(-9))).mul(smoothstep(hood.x.mul(.36),hood.x.mul(.24),each))
    // The dials of an old desk look away from the glass and only light the driver.
    // The sleeves and hands of the driver over the desk, where no hood hides them.
    if(initialLevel.deep)If(throughWindows.greaterThan(.02),()=>{
      const arm=smoothstep(.058,.036,pastArm(p,ray)).mul(max(smoothstep(-.01,.03,over),screens.oneMinus())).toVar()
      If(arm.greaterThan(.01),()=>{light.addAssign(vec3(.2,.155,.13).mul(dayInside(vec3(p.x,1.5,.8),vec3(0,.8,-.6))).mul(arm).mul(glass).mul(throughWindows))})
    })
    light.addAssign(vec3(.05,.066,.074).mul(glow).mul(glass).mul(mix(one,.25,skyLight)).mul(step(aged,.5)))
  })
  return light
}

/** What an old windscreen shows besides: a film of dirt with a ridge where the blade turns back, and at night the lit saloon behind
 * the driver, dark where the head is before it, and the sleeves and hands over the desk. */
function worn(view:V3):V3{
  const at=wiped(p.xy).toVar(),clean=smoothstep(-.004,.012,at.z).toVar(),light=vec3(0).toVar()
  const dirt=grain(p.xy.mul(vec2(4.3,2.9))).mul(.55).add(grain(p.xy.mul(vec2(71,53))).mul(.45)).mul(mix(1,.12,clean)).toVar()
  const runs=smoothstep(.6,.9,grain(vec2(p.x.mul(17),p.y.mul(.6)))).mul(clean.oneMinus()).mul(.5),ridge=exp(abs(at.z).mul(-210)).mul(grain(p.xy.mul(37))).mul(.8)
  light.assign((skyIn as unknown as V3).mul(openSky).mul(dirt.add(runs).add(ridge)).mul(.05))
  const night=skyLight.mul(openSky).oneMinus().toVar()
  If(night.greaterThan(.02),()=>{
    const n=normalize(vec3(pane.y.mul(p.x).mul(-2),pane.x.negate(),1)).toVar(),ray=reflect(view,n).toVar()
    const gives=one.sub(abs(dot(view,n)).min(1)).pow(5).mul(.92).add(.08).mul(night).toVar()
    const driver=driverSeen(p,ray).toVar()
    // Dirt on two panes takes the edge off the lamps, and the dark cab around the partition swallows the rest towards every side. What is
    // left is just there against a dark sky and gone before anything lit.
    const saloon=saloonSeen(p,ray).toVar(),behind=p.add(ray.mul(float(1.68).sub(p.z).div(ray.z.max(.05)))).toVar()
    const fades=smoothstep(2.05,2.6,behind.y).mul(smoothstep(2.92,2.66,behind.y)).mul(smoothstep(.8,.25,abs(behind.x.add(.23)))).toVar()
    light.addAssign(saloon.div(saloon.mul(2.2).add(1)).mul(fades).mul(driver.x.oneMinus()).mul(.55).add(driver.yzw).mul(gives))
    light.addAssign(vec3(.5,.42,.36).mul(smoothstep(.062,.034,pastArm(p,ray))).mul(gives).mul(.4))
  })
  return light
}
const glass=Fn(()=>{
  const view=normalize(p.sub(eye)).toVar(),light=mirrored(view).toVar()
  // By day the light from the street lies in the dust on the glass, least of all where the wiper goes.
  if(initialLevel.deep)If(throughWindows.greaterThan(.02),()=>{
    const clean=smoothstep(-.004,.012,wiped(p.xy).z),dust=grain(p.xy.mul(vec2(2.3,1.7))).mul(.7).add(grain(p.xy.mul(vec2(19,27))).mul(.3))
    light.addAssign(waiting[0].add(waiting[1]).mul(dust).mul(mix(.009,.0025,clean)).mul(throughWindows).mul(frost.mul(.8).oneMinus()))
  })
  If(aged.greaterThan(.5),()=>{light.addAssign(worn(view))})
  // The sun by day, and the nearest street lamp by night.
  const day=step(.02,windowSun.mul(openSky)).toVar(),seen:F=against(mix(lamp,sun,day),view).toVar()
  If(seen.greaterThan(.0005),()=>{
    const direct=windowSun.toVar()
    If(day.greaterThan(.5),()=>{direct.mulAssign(streetShade(eye))})
    light.addAssign(mix(lampLight().mul(.3),sunLight().mul(direct),day).mul(seen))
  })
  return light
})

/** The inner face of the windscreen. It adds its light to the street behind it and is only shown to an eye in the cab. */
export function cabPane(opening:Opening,daylight?:Daylight){
  const {rake,bow,width,foot,top}=opening,n=10,geometry=new BufferGeometry(),corners:number[]=[],index:number[]=[]
  for(let i=0;i<=n;i++)for(const y of [foot,top]){
    const x=(i/n*2-1)*width
    corners.push(x,y,rake*(y-.97)+bow*x*x+.012)
    if(i<n&&y===foot)index.push(i*2,i*2+2,i*2+1,i*2+1,i*2+2,i*2+3)
  }
  geometry.setAttribute('position',new Float32BufferAttribute(corners,3))
  geometry.setIndex(index)
  const shown=(light:V3)=>{
    const material=Object.assign(new CabMaterial(opening),daylight&&{daylight})
    material.colorNode=light
    return steady(Object.assign(material,{transparent:true,depthWrite:false,fog:false,toneMapped:false,blending:CustomBlending,blendEquation:AddEquation,
      blendSrc:OneFactor,blendDst:OneFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor}),streetSun.edition,...daylight?[daylight.there]:[])
  }
  const mesh=new Mesh(geometry,shown(glass()))
  mesh.name='Cab pane'
  mesh.renderOrder=9500
  return initialLevel.passes===3?drawLater(mesh,({open})=>shown(glass().mul(open)),true):mesh
}

/** How far the black enamel at the edge of the glass reaches, and how far apart its dots are, in metres. */
const REACH=.036,PITCH=.0026
/** The enamel is whole beside the seal and falls apart into dots that get smaller towards the clear glass. From where a dot is less than two pixels wide only
 * their average is left, so that they never flicker. */
const enamel=Fn(()=>{
  const at=uv().toVar(),share=smoothstep(1,.16,at.x.div(REACH)).toVar(),row=floor(at.x.div(PITCH*.866)).toVar()
  const cell=vec2(at.y.div(PITCH).add(row.mod(2).mul(.5)),at.x.div(PITCH*.866)).fract().sub(.5).mul(vec2(1,.866)).toVar(),pixel=max(fwidth(at.y),fwidth(at.x)).div(PITCH).toVar()
  const dots=smoothstep(pixel.mul(.6),pixel.mul(-.6),length(cell).sub(share.sqrt().mul(.62)))
  return mix(dots,share,smoothstep(.28,.5,pixel))
})
/** The black edge of the windscreen on both sides, as a print on the glass. */
export function cabFrit(opening:Opening,{at,panes,foot,top}:Pick<Nose,'at'|'panes'|'foot'|'top'>){
  const n=24,corners:number[]=[],places:number[]=[],index:number[]=[],geometry=new BufferGeometry()
  for(const s of [-1,1])for(let j=0;j<=n;j++){
    const y=foot+(top-foot)*j/n,edge=panes[0]-.0625,[ax,,az]=at(s*edge,y),[bx,,bz]=at(s*(edge-.02),y),metre=.02/Math.hypot(bx-ax,bz-az)
    for(const far of [-.006,REACH]){
      const [x,,z]=at(s*(edge-far*metre),y)
      corners.push(x,y,z+.0112)
      places.push(Math.max(0,far),y)
    }
    const k=corners.length/3
    if(j)index.push(k-4,k-3,k-2,k-2,k-3,k-1)
  }
  geometry.setAttribute('position',new Float32BufferAttribute(corners,3)).setAttribute('uv',new Float32BufferAttribute(places,2)).setIndex(index)
  const material=new CabMaterial(opening)
  material.colorNode=vec3(.004)
  material.opacityNode=enamel()
  Object.assign(material,{transparent:true,depthWrite:false,fog:false,toneMapped:false,side:DoubleSide})
  const mesh=new Mesh(geometry,material)
  mesh.name='Windscreen edge'
  mesh.renderOrder=9490
  return mesh
}
