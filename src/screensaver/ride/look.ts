import {DepthTexture,FloatType,UnsignedIntType,Vector2,Vector3,Vector4} from 'three'
import {Fn,If,Loop,abs,asin,atan,clamp,cos,cross,dFdx,dFdy,dot,exp,float,floor,int,length,max,min,mix,mod,normalize,renderGroup,sin,smoothstep,sqrt,step,uniform,uniformArray,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {grain} from '../../render/gpu/grain.js'
import {matrix,number} from '../../render/gpu/nodes.js'
import type {Lamp} from '../../render/optics/lamps.js'
import type {SkyUniforms} from '../../render/weather.js'
import {depthOf,look,metresOf,Pass,pictureNode,place,scenePicture} from '../../render/gpu/passes.js'
import type {Stage} from '../../scene/stage.js'
import type {Host,Part} from '../part.js'
import {createRide} from './index.js'

type Look='miniature'|'retro'
type V2=Node<'vec2'>
type Street={active:ReadonlyMap<string,{lights:readonly Lamp[]}>}
type View=Pick<Stage,'display'|'camera'>&{sky:{u:SkyUniforms},city:Street}
const grey=(c:Node<'vec3'>)=>dot(c,vec3(.21,.72,.07))
// The console study's four-by-four ordered dither, anchored to the texels.
function order(cell:V2){
  const x=mod(cell.x,4).toVar(),y=mod(cell.y,4).toVar()
  const two=(a:Node<'float'>,b:Node<'float'>)=>mod(a.mul(2).add(b.mul(3)),4)
  return two(mod(x,2),mod(y,2)).mul(4).add(two(floor(x.div(2)),floor(y.div(2)))).add(.5).div(16)
}

/** The closest visible lamps, in screen coordinates. The ride bypasses the normal light pass. */
function streetLamps(camera:Stage['camera'],city:Street){
  const lamps=Array.from({length:16},()=>new Vector4()),count=number()
  const centres=uniformArray(lamps,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
  const v=new Vector3()
  function update(){
    count.value=0
    for(const {lights} of city.active.values())for(const [x,y,z] of lights){
      v.set(x,y,z).applyMatrix4(camera.matrixWorldInverse)
      const distance=-v.z
      if(distance<1||distance>160)continue
      v.applyMatrix4(camera.projectionMatrix)
      if(Math.abs(v.x)>1||Math.abs(v.y)>1)continue
      let i=count.value
      while(i>0&&lamps[i-1].z>distance){
        if(i<lamps.length)lamps[i].copy(lamps[i-1])
        i--
      }
      if(i===lamps.length)continue
      lamps[i].set(v.x*.5+.5,v.y*.5+.5,distance,Math.max(.085,Math.min(.2,3/distance)))
      count.value=Math.min(count.value+1,lamps.length)
    }
  }
  return {count,centres,update}
}

/** Develop the ride's own scene picture, including the underground part of a trip. */
export function createLook({display,camera,city,sky:{u}}:View,style:Look){
  const scene=scenePicture(1,1,{depthTexture:new DepthTexture(1,1,display.reversedDepthBuffer?FloatType:UnsignedIntType)})
  const image=pictureNode(scene.texture),depth=depthOf(scene),size=uniform(new Vector2()),projection=uniform(new Vector2())
  const sample=(at:V2)=>look(image,at).rgb
  const metres=(at:V2)=>projection.x.div(look(depth,at).r.add(projection.y)).abs()
  const miniature=Fn(()=>{
    // Focus on the subject in the centre. The tilted focus plane leaves a narrow strip sharp.
    const z=metres(place).toVar(),focus=clamp(metres(vec2(.5,.46)),4,80).toVar()
    const away=abs(z.sub(focus)).div(z.add(focus))
    const blur=smoothstep(.08,.57,away.mul(.42).add(abs(place.y.sub(.46)))).toVar()
    const radius=blur.mul(min(size.x,size.y)).mul(.015).div(size).toVar()
    const paint=sample(place).toVar()
    for(let i=0;i<16;i++){
      const a=i*2.4,r=Math.sqrt((i+.5)/16)
      paint.addAssign(sample(place.add(radius.mul(vec2(Math.cos(a)*r,Math.sin(a)*r)))))
    }
    paint.divAssign(17)
    const lamp=place.sub(vec2(.42,.64)).toVar()
    const warm=vec3(1.25,1.08,.88).mul(float(1.1).sub(dot(lamp,lamp).mul(.65)))
    const colour=mix(vec3(grey(paint)),paint,1.25).mul(warm).add(vec3(.026,.017,.013))
    return vec4(max(colour,0),1)
  })
  function retro(){
    const lights=streetLamps(camera,city)
    const world=matrix(),extent=uniform(new Vector2())
    const colourOf=Fn(()=>{
      const view=world.mul(vec4(place.mul(2).sub(1).mul(extent),-1,0)).xyz.toVar()
      const ray=normalize(view).toVar()
      const z=metres(place).toVar(),pixel=place.mul(size).toVar(),cell=floor(pixel.div(3)).toVar()
      const at=cell.add(.5).mul(3).div(size).toVar()
      // Leave the outlines of the buildings and the wires at the resolution of the screen.
      const same=float(1).sub(smoothstep(.015,.07,abs(metres(at).sub(z)).div(max(z,1)))).toVar()
      const ink=mix(sample(place),sample(at),same.mul(.83)).toVar(),light=grey(ink).toVar()
      const point=view.mul(z).toVar()
      const up=abs(normalize(cross(dFdx(point),dFdy(point))).y).toVar()
      const night=u.night,gold=clamp(u.amber.mul(1.5),0,1),wet=u.rain
      const facing=smoothstep(-.4,.95,dot(ray,u.sunDir)).toVar()
      const day=mix(vec3(.91,.42,.18),vec3(1,.57,.13),facing).toVar()
      const warm=mix(mix(day,vec3(.92,.23,.076),gold),vec3(.58,.35,.36),u.falling)
      const dark=mix(vec3(.007,.103,.096),vec3(.2,.093,.04),u.mist.mul(wet.oneMinus()))
      const haze=mix(warm,dark,night).toVar()
      const colour=mix(vec3(light),ink,1.14).toVar()
      If(z.greaterThan(4500),()=>{
        // A grid on the sky keeps the cloud steps still when the camera turns.
        const grid=floor(vec2(atan(ray.x,ray.z),asin(clamp(ray.y,-1,1))).mul(105)).toVar()
        const angles=grid.add(.5).div(105).toVar(),h=max(sin(angles.y),0).toVar()
        const d=vec2(sin(angles.x),cos(angles.x)).mul(cos(angles.y)).toVar()
        const v=h.add(order(grid).sub(.5).mul(.018)).toVar()
        const low=mix(mix(vec3(1,.67,.29),vec3(1,.44,.08),gold),vec3(.012,.16,.15),night)
        const mid=mix(mix(mix(vec3(.065,.32,.35),vec3(.56,.095,.15),gold),vec3(.15,.21,.38),u.falling),vec3(.004,.028,.04),night)
        const top=mix(vec3(.008,.08,.2),vec3(.002,.005,.012),night)
        colour.assign(mix(mix(mix(haze,low,smoothstep(0,.05,v)),mid,smoothstep(.05,.3,v)),top,smoothstep(.26,.78,v)))
        const slope=d.div(h.add(.16)).mul(1.15).add(4.2).toVar()
        const puff=(p:V2)=>grain(p.mul(1.5)).mul(.55).add(grain(p.mul(3.7).add(7)).mul(.3)).add(grain(p.mul(9).add(3)).mul(.15))
        const thick=puff(slope).toVar(),below=puff(slope.add(vec2(.1,.16))).toVar()
        const shown=step(float(.79).sub(max(u.cloud,.46).mul(.42)),thick).mul(smoothstep(.035,.12,h)).toVar()
        const shade=mix(vec3(.35,.22,.33),vec3(.004,.015,.03),night)
        const lit=mix(mix(vec3(1,.87,.61),vec3(1,.57,.24),gold),mix(vec3(.018,.135,.13),vec3(.52,.19,.072),u.mist.mul(wet.oneMinus())),night)
        colour.assign(mix(colour,mix(shade,lit,step(below.sub(.04),thick)),shown))
        const away=length(vec3(d.x,h,d.y).sub(u.sunDir)).toVar()
        colour.addAssign(vec3(1,.57,.17).mul(u.sunBright).mul(exp(away.mul(-5)).add(step(away,.062).mul(3))))
      }).Else(()=>{
        const sunny=smoothstep(.12,.75,light).toVar()
        const tint=mix(vec3(.86,.78,1.18),vec3(1.34,.83,.57),sunny)
        colour.mulAssign(mix(tint,vec3(.54,.89,.84),night))
        const far=mix(mix(320,800,gold),170,night).mul(u.mist.mul(-.4).add(1)).toVar()
        const t=clamp(z.sub(6).div(far),0,1).toVar()
        colour.assign(mix(colour,haze,t.mul(t.oneMinus().add(1)).mul(.98)))
        const sunset=gold.mul(smoothstep(.72,.99,dot(ray,u.sunDir))).mul(up).mul(step(ray.y,0))
        colour.assign(mix(colour,vec3(1,.49,.09),sunset.mul(.32)))
      })
      If(u.dusk.greaterThan(.1),()=>{
        const warmLight=vec3(1,.87,.61).mul(u.dusk).toVar()
        Loop({start:int(0),end:int(lights.count),type:'int'},({i}:{i:Node<'int'>})=>{
          const lamp=lights.centres.element(i).toVar()
          const delta=place.sub(lamp.xy).mul(vec2(size.x.div(size.y),1)).toVar()
          const visible=step(lamp.z.sub(2.2),metres(lamp.xy)).mul(smoothstep(80,160,lamp.z).oneMinus()).toVar()
          const a=abs(delta).div(lamp.w).toVar(),r=length(a).toVar()
          const rays=max(0,float(1).sub(sqrt(a.x.mul(a.y)).mul(9))).mul(max(0,r.oneMinus())).toVar()
          const diagonal=max(0,float(1).sub(sqrt(abs(a.x.mul(a.x).sub(a.y.mul(a.y)))).mul(11))).mul(max(0,float(1).sub(r.mul(2)))).toVar()
          const glow=exp(r.mul(r).mul(-310)).mul(3.8).add(exp(r.mul(-5)).mul(.32))
          colour.addAssign(warmLight.mul(visible).mul(rays.mul(rays).add(diagonal.mul(diagonal)).add(glow)))
          const shine=exp(a.x.mul(-11)).mul(smoothstep(.3,1,a.y)).mul(smoothstep(2,5,a.y).oneMinus())
          colour.addAssign(warmLight.mul(visible).mul(shine).mul(wet).mul(step(.8,up)).mul(step(ray.y,0)).mul(.72))
        })
        // Project lit windows and lamps down the wet street, below the horizon only.
        If(ray.y.lessThan(-.025).and(wet.greaterThan(.1)).and(up.greaterThan(.8)).and(z.lessThan(120)),()=>{
          const streak=vec3(0).toVar()
          for(let i=1;i<=20;i++){
            const uv=place.add(vec2(0,ray.y.mul(-i/10))).toVar()
            const c=sample(uv).toVar()
            streak.addAssign(min(c,3).mul(smoothstep(.12,.75,grey(c))).mul(step(uv.y,1)))
          }
          colour.addAssign(streak.mul(wet).mul(night).mul(.12))
        })
      })
      const stepped=floor(sqrt(max(colour,0)).mul(24).add(mix(.5,order(cell),same))).div(24).toVar()
      return vec4(stepped.mul(stepped),1)
    })
    return {pass:new Pass(style,colourOf()),update(){
      if(u.dusk.value>.1)lights.update()
      world.value.copy(camera.matrixWorld)
      const e=camera.projectionMatrix.elements
      extent.value.set(1/e[0],1/e[5])
    }}
  }
  const {pass,update}=style==='miniature'?{pass:new Pass(style,miniature()),update:undefined}:retro()
  return {
    draw(frame:()=>void){
      display.getDrawingBufferSize(size.value)
      scene.setSize(size.value.x,size.value.y)
      const before=display.getRenderTarget()
      try{
        display.setRenderTarget(scene)
        frame()
        metresOf(camera,projection.value)
        update?.()
        pass.draw(display,before)
      }finally{display.setRenderTarget(before)}
    },
    dispose(){pass.dispose();scene.dispose()},
  }
}

export function styledRide(host:Host,style:Look):Part{
  const look=createLook(host.stage,style)
  try{return createRide(host,look)}
  catch(error){look.dispose();throw error}
}
