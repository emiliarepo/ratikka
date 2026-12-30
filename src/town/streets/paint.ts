import {initialLevel} from '../../render/levels.js'
import {soaked,wetMarking} from '../../render/rainlight/shaders.js'
import {ruts} from '../../render/ruts.js'
import type {Node} from 'three/webgpu'
import {Discard,Fn,If,attribute,cameraPosition,cameraViewMatrix,distance,dFdx,dFdy,float,luminance,max,mix,normalWorldGeometry,normalize,positionWorld,property,select,smoothstep,vec3} from 'three/tsl'
import type {Batch} from '../../render/mesh.js'
import {ASPHALT,MEAN,METRES,PLASTER,SNOW,askew,lying,scan,scanEdition,scanSlope,scanned,setts,snowCover,surfaceWater,tyrePaths} from '../../render/materials.js'
import {steady} from '../../render/gpu/nodes.js'
import {clearedSnow} from '../../render/cleared-snow.js'
import {cleared} from '../../render/winter-day.js'
import {lampLit} from '../../render/lamplight.js'
import type {Light} from '../../render/gpu/lit.js'
import {localSurface} from '../ground/spatial.js'
import {layStones,streetWay} from '../ground/stones.js'

/** Ground of setts, by the numbers of the compiler. */
const SETTS=new Set([11,13,17,20,22])
/** Mark the paint that lies on setts, so that it can follow the stones. The shader puts the blue back. */
export function markSetts({p,c}:Pick<Batch,'p'|'c'>,tile:Parameters<typeof localSurface>[0]){
  for(let i=0;i<p.length;i+=3)if(SETTS.has(localSurface(tile,p[i],p[i+2]).id))c[i+2]=0
}

const leans=property('vec2','paintLean')
const water=property('float','paintWater'),wear=property('float','paintWear')
const worn=Fn(()=>{
  // On Ultra a line has had some winters: studs have worn it down to the grains, and wet it is as grey as the road is dark.
  const old=initialLevel.passes===3
  const raw=attribute<'vec3'>('color','vec3'),stony=raw.z.lessThan(raw.x.mul(.4)).toVar()
  // White paint has .845 of its red as blue. As a lower bound that also mends corners between marked and unmarked, and leaves zinc its blue.
  const paint=vec3(raw.xy,raw.z.max(raw.x.mul(.845))).toVar()
  const way=old?streetWay():null
  leans.assign(vec3(0).xy)
  const reach=distance(cameraPosition,positionWorld)
  if(!initialLevel.compact){
    water.assign(soaked({rain:surfaceWater,snow:cleared?float(0):lying},reach))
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
    }
    If(stony,()=>{
      // Paint does not reach the joints, and wheels rub it off the highest stones first.
      let height:Node<'float'>,deep:Node<'float'>
      if(way){
        way.find(place)
        const laid=layStones({way,p:place,x:px,y:py,speck:rub,patina:rub,water,snow:lying})
        height=laid.height
        deep=laid.joint
        leans.assign(laid.lean)
        bare.assign(laid.colour)
      }else{
        const {seen,slope}=setts(p,x,y)
        height=seen.w
        deep=smoothstep(.12,.5,height).oneMinus()
        leans.assign(slope)
        bare.assign(seen.rgb.mul(.20/MEAN).mul(mix(1.12,.36,deep)))
      }
      joint.assign(deep)
      kept.assign(deep.mul(.9).oneMinus().mul(smoothstep(.62,.82,rub.add(height.mul(.12))).mul(.55).oneMinus()))
    }).Else(()=>{
      const worn=rub.add(grit.w.sub(.5).mul(.3))
      if(initialLevel.passes===3){
        // Wheels take the paint off where they cross it, down to the stones, and leave it whole between them.
        const {mark,close}=tyrePaths(place,px,py),rolled=smoothstep(.1,.7,mark).mul(close).toVar()
        kept.assign(smoothstep(.60,.80,worn.add(rolled.mul(.2))).mul(rolled.mul(.34).add(.46)).oneMinus())
      }else kept.assign(smoothstep(.60,.80,worn).mul(.5).oneMinus())
    })
    paint.assign(mix(bare,paint.mul(luminance(grit.rgb).div(MEAN).mul(.12).add(.86)),kept))
    If(lying.greaterThan(0),()=>{
      const lie=cleared?clearedSnow({p:place,across:px,down:py,reach,pavement:float(0)}):snowCover(place,px,py,{pavement:float(0)}),cover=(cleared?lie.cover:max(lie.cover,joint.mul(.7))).mul(lying).toVar()
      // Expose worn paint in the wheel tracks. Under deeper powder
      // let the ground itself carry the snow, its ridges and its light.
      Discard(cover.greaterThan(grit.w.mul(.23).add(.39)))
      paint.assign(mix(paint,mix(vec3(...SNOW),lie.tone,.85).mul(grit.w.mul(.12).add(.86)),cover))
      leans.mulAssign(cover.mul(.9).oneMinus())
      if(cleared){
        water.mulAssign(cover.oneMinus())
        // Studs, salt and brown slush leave little of its white.
        paint.mulAssign(mix(vec3(1),vec3(.74,.71,.66).mul(grit.w.mul(.4).add(.8)),lying.mul(cover.oneMinus())))
      }
    })
  })
  if(!initialLevel.compact)paint.mulAssign(water.mul(wear.mul(-.52).sub(old?.4:.26)).add(1))
  return paint
})()
// Paint is seen from above, whichever way round its corners go.
const leaning=Fn(()=>{
  const up=normalWorldGeometry.mul(select(normalWorldGeometry.y.lessThan(0),-1,1))
  return normalize(cameraViewMatrix.transformDirection(up.add(vec3(leans.x,0,leans.y)))) as Node<'vec3'>
})()

/** Lines, zebras and arrows on the ground. */
export function roadPaint(){
  // `wetMarking` knows the houses that a wet line mirrors. The sky of the material on top of it would turn every line white.
  const single=initialLevel.passes===3?({indirectSpecular}:Light)=>{indirectSpecular.mulAssign(water.oneMinus())}:undefined
  const material=lampLit({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1},single)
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
