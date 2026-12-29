import {initialLevel} from '../../render/levels.js'
import {soaked,wetMarking} from '../../render/rainlight/shaders.js'
import {ruts} from '../../render/ruts.js'
import type {Node} from 'three/webgpu'
import {Discard,Fn,If,attribute,cameraPosition,cameraViewMatrix,distance,dFdx,dFdy,float,luminance,max,mix,normalWorldGeometry,normalize,positionWorld,property,select,smoothstep,vec3} from 'three/tsl'
import type {Batch} from '../../render/mesh.js'
import {ASPHALT,MEAN,METRES,PLASTER,SNOW,askew,lying,scan,scanEdition,scanSlope,scanned,setts,surfaceWater} from '../../render/materials.js'
import {sightline} from '../../render/relief.js'
import {LAYER,crust,snowCover} from '../../render/snow-cover.js'
import {steady} from '../../render/gpu/nodes.js'
import {lampLit} from '../../render/lamplight.js'
import {localSurface} from '../ground/spatial.js'

/** Ground of setts, by the numbers of the compiler. */
const SETTS=new Set([11,13,17,20,22])
/** Mark the paint that lies on setts, so that it can follow the stones. The shader puts the blue back. */
export function markSetts({p,c}:Pick<Batch,'p'|'c'>,tile:Parameters<typeof localSurface>[0]){
  for(let i=0;i<p.length;i+=3)if(SETTS.has(localSurface(tile,p[i],p[i+2]).id))c[i+2]=0
}

const leans=property('vec2','paintLean')
const water=property('float','paintWater'),wear=property('float','paintWear')
const worn=Fn(()=>{
  const raw=attribute<'vec3'>('color','vec3'),stony=raw.z.lessThan(raw.x.mul(.4)).toVar()
  // White paint has .845 of its red as blue. As a lower bound that also mends corners between marked and unmarked, and leaves zinc its blue.
  const paint=vec3(raw.xy,raw.z.max(raw.x.mul(.845))).toVar()
  leans.assign(vec3(0).xy)
  if(!initialLevel.compact){
    water.assign(soaked({rain:surfaceWater,snow:lying},distance(cameraPosition,positionWorld)))
    wear.assign(.5)
  }
  const place=positionWorld.xz,p=askew(place).toVar(),x=dFdx(p).toVar(),y=dFdy(p).toVar(),px=dFdx(place).toVar(),py=dFdy(place).toVar()
  If(scanned.greaterThan(0),()=>{
    const rub=scan(float(PLASTER),p.yx.div(3.3),x.yx.div(3.3),y.yx.div(3.3)).w.mul(.7).toVar(),kept=float(1).toVar(),joint=float(0).toVar(),bare=vec3(.15).toVar()
    const grit=scan(float(ASPHALT),p.div(METRES[ASPHALT]),x.div(METRES[ASPHALT]),y.div(METRES[ASPHALT])).toVar()
    rub.addAssign(grit.w.mul(.3))
    if(!initialLevel.compact){
      // A film of water fills the pits first. Paint retains the aggregate
      // relief of the road even where the white binder covers its colour.
      const relief=scanSlope(float(ASPHALT),p.div(METRES[ASPHALT]),x.div(METRES[ASPHALT]),y.div(METRES[ASPHALT]))
      leans.assign(relief.mul(water).mul(.47))
      wear.assign(smoothstep(.42,.73,rub.add(grit.w.sub(.5).mul(.28))))
      // It stands above the road and drinks nothing, so it is dry long before the asphalt.
      water.mulAssign(smoothstep(.5,.85,surfaceWater.add(rub.sub(.6).mul(.35))))
    }
    If(stony,()=>{
      // Paint does not reach the joints, and wheels rub it off the highest stones first.
      const {seen,slope}=setts(p,x,y),deep=smoothstep(.12,.5,seen.w).oneMinus()
      leans.assign(slope)
      joint.assign(deep)
      bare.assign(seen.rgb.mul(.20/MEAN).mul(mix(1.12,.36,deep)))
      kept.assign(deep.mul(.9).oneMinus().mul(smoothstep(.62,.82,rub.add(seen.w.mul(.12))).mul(.55).oneMinus()))
    }).Else(()=>{kept.assign(smoothstep(.60,.80,rub.add(grit.w.sub(.5).mul(.3))).mul(.5).oneMinus())})
    paint.assign(mix(bare,paint.mul(luminance(grit.rgb).div(MEAN).mul(.12).add(.86)),kept))
    If(lying.greaterThan(0),()=>{
      const lie=snowCover(place,px,py),cover=max(lie.cover,joint.mul(.7)).mul(lying).toVar()
      if(initialLevel.deep){
        // The edge of the snow in front of a line hides it.
        const before=crust(place.sub(sightline(positionWorld).mul(LAYER*.5)),px,py,{pavement:float(0)},undefined,false).height
        cover.assign(max(cover,smoothstep(.4,.6,before).mul(smoothstep(18,30,distance(cameraPosition,positionWorld)).oneMinus()).mul(lying)))
      }
      // Expose worn paint in the wheel tracks. Under deeper powder
      // let the ground itself carry the snow, its ridges and its light.
      Discard(cover.greaterThan(grit.w.mul(.23).add(.39)))
      paint.assign(mix(paint,mix(vec3(...SNOW),lie.tone,.85).mul(grit.w.mul(.12).add(.86)),cover))
      leans.mulAssign(cover.mul(.9).oneMinus())
    })
  })
  if(!initialLevel.compact)paint.mulAssign(water.mul(wear.mul(-.52).sub(.26)).add(1))
  return paint
})()
// Paint is seen from above, whichever way round its corners go.
const leaning=Fn(()=>{
  const up=normalWorldGeometry.mul(select(normalWorldGeometry.y.lessThan(0),-1,1))
  return normalize(cameraViewMatrix.transformDirection(up.add(vec3(leans.x,0,leans.y)))) as Node<'vec3'>
})()

/** Lines, zebras and arrows on the ground. */
export function roadPaint(){
  const material=lampLit({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  Object.assign(material,{colorNode:worn,normalNode:leaning,vertexColors:false})
  if(!initialLevel.compact){
    material.roughnessNode=mix(.72,wear.mul(-.23).add(.37),water)
    material.emissiveNode=Fn(()=>{
      const image=vec3(0).toVar()
      If(water.greaterThan(.001),()=>{
        image.assign(wetMarking(leans,wear).mul(water))
      })
      return image
    })()
  }
  return steady(material,scanEdition,ruts)
}
