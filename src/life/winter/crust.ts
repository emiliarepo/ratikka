import type {IUniform,Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraViewMatrix,cos,cross,dot,float,floor,fwidth,length,max,min,mix,normalLocal,normalWorldGeometry,normalize,positionGeometry,property,select,sign,sin,smoothstep,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {addLamplight} from '../../render/lamplight.js'
import {SNOW} from '../../render/materials.js'
import {streetFill} from '../../render/street-sky.js'
import {snowFill} from '../../render/street-snow.js'
import type {SkyUniforms} from '../../render/weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** The sky over the snow, and the noise of the city. */
export type Winter=SkyUniforms&{grains:IUniform<Texture>}
/** Where a bank ends on the side of the plough and behind it, in parts of its width. */
export const FOOT=-1,BACK=1.9
/** Added to the angle of a bank that no road throws grit at. Two turns change nothing else. */
export const CLEAN=4*Math.PI
// Snow that was pushed aside slumps on both sides, further behind than towards the blade.
const FRONT=1.15,REAR=1.7
// Its foot is gentle. High measures contact shade from the depth of the picture, and a steep foot or deep lumps turn a white bank dark.
const hump=(x:number)=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)}
/** Metres that a bank begins below the ground, and how much deeper its last corners go. */
export const ROOT=.05,SKIRT=.05
/** Corners across the heap: the place and how much of the full height the snow has there. */
export const heaped:readonly (readonly [number,number])[]=[FOOT,-.82,-.64,-.46,-.26,-.04,.2,.46,.74,1.05,1.4,BACK].map(z=>[z,hump((z-FOOT)/FRONT)*hump((BACK-z)/REAR)])
/** Metres across the lumps: the corners carry the first, the light shows the others. */
const LUMPS=[.42,.17,.062] as const

/** Lumps side by side, each broken along a face of its own. XY is the slope, and Z the height: 0 in the hollows and at most 1 on top. */
export const lumpsIn=(grains:TextureNode)=>(p:V2,size:number)=>{
  const q=p.div(size).toVar(),corner=floor(q.sub(.5)).toVar(),top=vec3(0).toVar()
  for(const x of [0,1])for(const y of [0,1]){
    const cell=corner.add(vec2(x,y)),own=(grains.sample(cell.add(.5).div(256)).level(float(0)) as unknown as Node<'vec4'>).toVar()
    const off=q.sub(cell).sub(own.xy.mul(.6).add(.2)).toVar(),r=own.z.mul(.42).add(.28).toVar(),face=own.yw.sub(.5)
    const round=r.sub(dot(off,off).div(r)).toVar(),flat=dot(off,face).add(r.mul(.35)).toVar(),high=min(round,flat)
    If(high.greaterThan(top.z),()=>{top.assign(vec3(select(round.lessThan(flat),off.mul(-2).div(r),face),high))})
  }
  return top.div(vec3(.7*size,.7*size,.7)).toVar()
}

/** Broken crust for graphics with corners to spare: lumps of all sizes, white on top and gritty along the road. Between the two distances of
 * `reach` it settles into `roof`, the three corners that are left of it from afar. */
export function crustMaterial(u:Winter,reach:V2,[[left],[top,peak],[right]]:readonly (readonly [number,number])[]){
  const one=float(1),grains=texture(u.grains.value),at=varyingProperty('vec3','snowAt'),rise=varyingProperty('float','snowRise')
  const read=(uv:V2)=>grains.sample(uv) as unknown as Node<'vec4'>
  const lumps=lumpsIn(grains)
  const crown=varyingProperty('float','snowCrown'),clean=property('float','snowClean'),shade=property('float','snowShade'),facing=property('vec3','snowFacing')
  const positionNode=Fn(()=>{
    const from=attribute<'vec4'>('ridgeFrom','vec4'),to=attribute<'vec4'>('ridgeTo','vec4'),form=attribute<'vec4'>('ridgeForm','vec4')
    const along=positionGeometry.x,across=positionGeometry.z
    const away=smoothstep(reach.x,reach.y,length(mix(from,to,along).xz.sub(cameraPosition.xz))).toVar()
    const rounded=(x:F)=>smoothstep(0,1,x)
    // Everything comes from the place, so neighbouring steps meet without a seam. W is the height of the lump.
    const spot=(t:F,z:F)=>{
      const side=mix(vec2(sin(form.x),cos(form.x)),vec2(sin(form.y),cos(form.y)),t),crest=mix(from,to,t).toVar()
      // At a free end the plough leaves a rounded cap. Its slope is
      // horizontal at the join and steeper where it runs into the ground.
      const cap=select(from.w.equal(0).or(to.w.equal(0)),from.w.add(to.w).mul(t).mul(one.sub(t)),0)
      const heap=mix(rounded(z.sub(FOOT).div(FRONT)).mul(rounded(float(BACK).sub(z).div(REAR))),min(z.sub(left).div(top-left),float(right).sub(z).div(right-top)).max(0).mul(peak),away).toVar()
      const p=vec4(crest.xyz.add(vec3(side.x,0,side.y).mul(z).mul(mix(form.z,form.w,t))),0).toVar()
      p.w.assign(mix(lumps(p.xz,LUMPS[0]).z,.6,away))
      const lump=p.w.sub(mix(.5,.3,heap)).mul(.07).mul(min(1,crest.w.mul(5))).mul(one.sub(away))
      p.y.addAssign(crest.w.add(cap).add(ROOT).mul(heap).sub(ROOT).sub(one.sub(heap).pow2().mul(SKIRT)).add(lump))
      return p
    }
    const here=spot(along,across).toVar()
    const up=normalize(cross(spot(along,across.add(.15)).sub(here).xyz,spot(along.add(.08),across).sub(here).xyz)).toVar()
    normalLocal.assign(up.mul(sign(up.y)))
    at.assign(here.xyz)
    crown.assign(here.w)
    // Grit is thrown at the foot, on the side of the road only. A bank on a lawn gets none.
    rise.assign(here.y.sub(mix(from.y,to.y,along)).add(smoothstep(-.75,-.1,across).mul(.3)).add(select(form.x.greaterThan(CLEAN/2),.4,0)))
    return here.xyz
  })()
  const colorNode=Fn(()=>{
    const smooth=normalize(normalWorldGeometry).toVar()
    const p=at.xz,pixel=length(fwidth(p)).toVar()
    const coarse=read(p.mul(.072)).toVar(),fine=read(p.mul(.3)).toVar(),old=read(p.mul(.0116)).z
    // Lumps thinner than two pixels give way to their mean.
    const clods=(place:V2,size:number)=>mix(vec3(0,0,.4),lumps(place,size),one.sub(smoothstep(.2,.55,pixel.div(size)))).toVar()
    // Snow breaks along a ragged line, never along a circle.
    const torn=(large:V2,small:V2)=>p.add(large.sub(.5).mul(.08)).add(small.sub(.5).mul(.03))
    const lump=clods(torn(coarse.yw,fine.zw).add(3),LUMPS[1]),crumb=clods(torn(coarse.wx,fine.wz),LUMPS[2])
    const slope=lump.xy.mul(.045).add(crumb.xy.mul(.016)).add(fine.xz.sub(.5).mul(.25))
    facing.assign(normalize(smooth.sub(vec3(slope.x,0,slope.y))))
    // Snow passes light on from side to side, so its form is a faint shade and never a dark outline on the lawn. These factors multiply, so each stays near one.
    const hollow=smoothstep(-.05,.42,crown.mul(.4).add(lump.z.mul(.35)).add(crumb.z.mul(.25)))
    shade.assign(hollow.mul(.2).add(1.02).mul(facing.y.mul(.2).add(.82)).mul(dot(facing.xz,u.sunDir.xz).mul(u.night.oneMinus()).mul(.16).add(1)).mul(fine.y.mul(.1).add(.95)))
    facing.assign(normalize(facing.add(vec3(0,1.2,0))))
    const low=one.sub(smoothstep(-.01,.1,rise.add(coarse.x.sub(.5).mul(.1)))).mul(.5)
    const specks=smoothstep(.8,.9,coarse.y.mul(.75).add(old.mul(.25))).mul(one.sub(smoothstep(.05,.25,rise))).mul(.35)
    const dirt=max(low,specks).toVar()
    clean.assign(one.sub(dirt))
    // Snow that has lain for days is a little greyer than what covers the lawn.
    return mix(vec3(...SNOW).mul(old.mul(.12).add(.92)),vec3(.25,.235,.215).mul(coarse.x.mul(.7).add(.62)),dirt)
  })()
  const material=new SheenMaterial(light=>{
    // As on the street beside it: the share of the sky, the lamps, and the shade of the form over both.
    light.indirectDiffuse.mulAssign(streetFill(u,at))
    snowFill(light,clean,u)
    addLamplight(light,at,vec3(0,1,0))
    light.indirectDiffuse.mulAssign(shade)
    light.directDiffuse.mulAssign(shade)
  })
  return steady(Object.assign(material,{loose:true,roughness:.9,metalness:0,positionNode,colorNode,normalNode:normalize(cameraViewMatrix.mul(vec4(facing,0)).xyz)}))
}
