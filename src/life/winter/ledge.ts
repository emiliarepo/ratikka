import {Discard,Fn,If,attribute,cameraPosition,cameraViewMatrix,cos,cross,dot,float,floor,fwidth,length,max,min,mix,normalLocal,normalWorldGeometry,normalize,positionGeometry,property,select,sign,sin,smoothstep,step,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {addLamplight} from '../../render/lamplight.js'
import {SNOW} from '../../render/materials.js'
import {streetFill} from '../../render/street-sky.js'
import {snowFill} from '../../render/street-snow.js'
import {fresh} from '../../render/winter-day.js'
import {lumpsIn,type Winter} from './crust.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Where the kerb lies below the ledge, in parts of its width. */
export const KERB=-.58
/** Metres from the road up to the pavement. */
const STEP=.13
const ease=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// The blade cuts it steep on the side of the road. Towards the houses it is trodden down and runs out.
const CUT=[-1.06,-.6] as const,TAIL=[-.5,2.05] as const
/** Corners across the ledge and how much of its height it has there. The outer ones carry only what was thrown clear of it. */
export const ledge:readonly (readonly [number,number])[]=[-1.8,-1.55,-1.35,-1.2,-1.08,-.98,-.89,-.8,-.71,-.62,-.52,-.4,-.26,-.12,.02,.16,.3,.45,.6,.75,.9,1.06,1.22,1.4,1.6,1.82,2.05,2.3]
  .map(z=>[z,ease(...CUT,z)*(1-ease(...TAIL,z))])
/** The same with fewer corners, for the middle distance. */
export const simpler=ledge.filter((_,i)=>i%2===0||i===ledge.length-1)

/** The ledge of snow that ploughs leave along a kerb, on Ultra. Its shape comes from the place alone: clods, shoe prints and lumps that rolled
 * clear of it, and it breaks off where nothing is left of its height. Between the distances of `reach` it settles into `roof`. */
export function ledgeMaterial(u:Winter,reach:V2,[[left],[top,peak],[right]]:readonly (readonly [number,number])[]){
  const one=float(1),grains=texture(u.grains.value),lumps=lumpsIn(grains)
  const at=varyingProperty('vec3','ledgeAt'),lie=varyingProperty('vec4','ledgeLie'),facing=property('vec3','ledgeFacing'),shade=property('float','ledgeShade'),clean=property('float','ledgeClean')
  const read=(uv:V2)=>grains.sample(uv) as unknown as Node<'vec4'>,still=(uv:V2)=>grains.sample(uv).level(float(0)) as unknown as Node<'vec4'>
  /** Shoe prints, one or none to a square, each its own way round: 1 at the bottom. */
  const prints=(p:V2)=>{
    const q=p.div(.47).toVar(),cell=floor(q).toVar(),own=still(cell.add(.5).div(256)).toVar(),turn=own.z.mul(6.28)
    const off=q.sub(cell).sub(.5).sub(own.xy.sub(.5).mul(.34)).mul(.47).toVar(),c=cos(turn),s=sin(turn)
    return one.sub(smoothstep(.7,1.2,length(vec2(off.x.mul(c).add(off.y.mul(s)).div(.15),off.y.mul(c).sub(off.x.mul(s)).div(.06))))).mul(step(.38,own.w))
  }
  const positionNode=Fn(()=>{
    const from=attribute<'vec4'>('ridgeFrom','vec4'),to=attribute<'vec4'>('ridgeTo','vec4'),form=attribute<'vec4'>('ridgeForm','vec4')
    const along=positionGeometry.x,across=positionGeometry.z
    const away=smoothstep(reach.x,reach.y,length(mix(from,to,along).xz.sub(cameraPosition.xz))).toVar()
    // XYZ is the place and W how high the snow lies there over the ground.
    const spot=(t:F,z:F)=>{
      const side=mix(vec2(sin(form.x),cos(form.x)),vec2(sin(form.y),cos(form.y)),t),crest=mix(from,to,t).toVar(),wide=mix(form.z,form.w,t)
      const cap=select(from.w.equal(0).or(to.w.equal(0)),from.w.add(to.w).mul(t).mul(one.sub(t)),0),high=crest.w.add(cap).toVar()
      const place=crest.xz.add(side.mul(z).mul(wide)).toVar(),broad=still(place.div(256*.8)).toVar()
      const body=smoothstep(...CUT,z).mul(one.sub(smoothstep(...TAIL,z))).mul(high).mul(broad.x.mul(.75).add(.62)).toVar()
      const roof=min(z.sub(left).div(top-left),float(right).sub(z).div(right-top)).max(0).mul(peak).mul(high)
      const live=min(1,body.mul(11)).toVar(),large=lumps(place.add(broad.yz.sub(.5).mul(.22)),.38).z.toVar(),small=lumps(place.add(3.1),.17).z
      const heap=body.add(live.mul(large.sub(.42).mul(.14).add(small.sub(.36).mul(.06)))).sub(prints(place).mul(live).mul(.06).mul(smoothstep(-.7,-.35,z)))
      // Some lumps lie by themselves on both sides, fewer the farther out.
      const thrown=large.sub(smoothstep(-1.8,-1,z).mul(smoothstep(1.3,2.3,z).oneMinus()).mul(-.34).add(1.02)).mul(.3).mul(min(1,high.mul(8)))
      const lies=mix(max(heap,thrown).add(fresh.mul(.03).mul(min(1,high.mul(8)))).sub(.03),roof.sub(.05),away).toVar()
      return vec4(place.x,crest.y.add(lies).sub(one.sub(smoothstep(KERB-.06,KERB+.03,z)).mul(STEP)),place.y,lies)
    }
    const here=spot(along,across).toVar()
    const up=normalize(cross(spot(along,across.add(.1)).sub(here).xyz,spot(along.add(.045),across).sub(here).xyz)).toVar()
    // The step at the kerb is no slope of the snow.
    normalLocal.assign(mix(up.mul(sign(up.y)),vec3(0,1,0),.12))
    at.assign(here.xyz)
    lie.assign(vec4(here.w,across,away,0))
    return here.xyz
  })()
  const colorNode=Fn(()=>{
    const p=at.xz,pixel=length(fwidth(p)).toVar(),smooth=normalize(normalWorldGeometry).toVar()
    const coarse=read(p.mul(.072)).toVar(),fine=read(p.mul(.31)).toVar(),old=read(p.mul(.0131)).toVar(),close=one.sub(lie.z)
    // Its rim is torn finer than the corners are apart.
    const high=lie.x.add(coarse.x.sub(.5).mul(.05).add(fine.y.sub(.5).mul(.026)).mul(close)).toVar()
    Discard(high.lessThan(0).and(lie.z.lessThan(.6)))
    const clods=(place:V2,size:number)=>mix(vec3(0,0,.4),lumps(place,size),one.sub(smoothstep(.2,.55,pixel.div(size)))).toVar()
    const torn=(large:V2,small:V2)=>p.add(large.sub(.5).mul(.08)).add(small.sub(.5).mul(.03))
    const lump=clods(torn(coarse.yw,fine.zw).add(3),.15),crumb=clods(torn(coarse.wx,fine.wz),.05)
    const slope=lump.xy.mul(.075).add(crumb.xy.mul(.03)).add(fine.xz.sub(.5).mul(.34)).toVar(),print=float(0).toVar()
    If(pixel.lessThan(.05),()=>{
      print.assign(prints(p))
      slope.addAssign(vec2(prints(p.add(vec2(.02,0))),prints(p.add(vec2(0,.02)))).sub(print).mul(-1.7).mul(smoothstep(.015,.05,pixel).oneMinus()).mul(smoothstep(-.7,-.3,lie.y)))
    })
    facing.assign(normalize(smooth.sub(vec3(slope.x,0,slope.y))))
    const hollow=smoothstep(.02,.5,lump.z.mul(.6).add(crumb.z.mul(.3)).add(coarse.z.mul(.12)))
    shade.assign(hollow.mul(.4).add(.62).mul(facing.y.mul(.5).add(.54)).mul(dot(facing.xz,u.sunDir.xz).mul(u.night.oneMinus()).mul(.45).add(1)).mul(print.mul(.22).oneMinus()).mul(fine.y.mul(.14).add(.93)))
    // Wheels throw slush at the side of the road, feet carry grit over the rest, and where it is thin the water shows.
    const road=one.sub(smoothstep(-1.02,-.12,lie.y.add(old.x.sub(.5).mul(.9)).add(coarse.x.sub(.5).mul(.5)))),thin=one.sub(smoothstep(.012,.085,high.add(coarse.y.sub(.5).mul(.05))))
    const trodden=smoothstep(.42,.7,old.y.mul(.55).add(coarse.w.mul(.45))).mul(.42).add(print.mul(.26))
    const specks=smoothstep(.76,.84,fine.w.mul(.7).add(old.z.mul(.3))).mul(smoothstep(.01,.05,pixel).oneMinus())
    const dirt=max(max(road.mul(.8),thin.mul(.9)),max(trodden,specks.mul(.7))).mul(fresh.mul(.85).oneMinus()).toVar()
    clean.assign(one.sub(dirt.mul(.8)))
    return mix(vec3(...SNOW),mix(vec3(.33,.295,.255),vec3(.15,.122,.096),max(thin,road.mul(road))).mul(coarse.x.mul(.7).add(.64)),dirt)
  })()
  const material=new SheenMaterial(light=>{
    light.indirectDiffuse.mulAssign(streetFill(u,at))
    snowFill(light,clean,u)
    addLamplight(light,at,vec3(0,1,0))
    light.indirectDiffuse.mulAssign(shade)
    light.directDiffuse.mulAssign(shade)
  })
  return steady(Object.assign(material,{roughness:.86,metalness:0,positionNode,colorNode,normalNode:normalize(cameraViewMatrix.mul(vec4(facing,0)).xyz)}))
}
