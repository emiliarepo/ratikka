import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,abs,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,exp,float,length,max,min,mix,mx_noise_float,positionGeometry,screenSize,smoothstep,sqrt,varying,vec2,vec3,vec4} from 'three/tsl'
import {frost} from '../frost.js'
import {number} from '../gpu/nodes.js'

type F=Node<'float'>
const STEPS=28
/** How far plates of ice rock out of the level as they sink, in radians. */
export const ROCK=.014
/** Metres above the eye to which the air is full of them. */
const DEEP=400
/** The light of one watt of a lamp in a pillar, a metre above it. */
const SHARE=.16
/** How far their colours are pulled apart. */
const VIVID=1.7

/** The lamps stand all round the eye, so those further than this many metres are kept by direction. */
const CLOSE=400,DIRECTIONS=24
/** Radians for the steps that the eye takes before the lamps are sorted anew, and for a camera that leans. */
const SLACK=.17

/** Light pillars. Thin plates of ice sink level through still air, and each is a small mirror. Those that send a lamp to the eye hang halfway
 * between the two, so the eye sees the lamp drawn out into a column that stands on it. At `e` metres above a lamp, as the eye measures it there,
 * the light is that of the plates `e / 2` above the middle of the way. It falls as 1 / e, and with the share that ice mirrors at that angle:
 * nearly all of it at a flat one. The column is as wide as the plates rock, times its height above the eye. High up it is drawn thinner than that, or it would look like a beam. So a lamp far away has a low, thin
 * and bright one, and one close by a tall, pale and wide one. */
export function createPillars(haze:F){
  const corners:number[]=[],order:number[]=[]
  for(let i=0;i<=STEPS;i++){
    corners.push(-1,i/STEPS,0,1,i/STEPS,0)
    if(i<STEPS)order.push(i*2,i*2+1,i*2+2,i*2+2,i*2+1,i*2+3)
  }
  const strip=new T.Float32BufferAttribute(corners,3),group=new T.Group()
  group.name='Light pillars'
  const night=number(),time=number(),material=new NodeMaterial(),head=attribute<'vec4'>('lampHead','vec4')
  const way=head.xz.sub(cameraPosition.xz).toVar(),far=max(length(way),.5).toVar(),ahead=way.div(far).toVar(),side=vec2(ahead.y.negate(),ahead.x)
  const rise=head.y.sub(cameraPosition.y)
  const e=positionGeometry.y.mul(positionGeometry.y).mul(max(float(DEEP*2).sub(rise),1)).toVar(),high=e.add(rise).toVar(),slant=length(vec2(high,far)).toVar(),sine=max(high.div(slant),.0001).toVar()
  // Fresnel for ice, off the lower face and once more from inside off the upper one.
  const inside=sqrt(float(1).sub(float(1).sub(sine.mul(sine)).div(1.31*1.31))).toVar()
  const across=sine.sub(inside.mul(1.31)).div(sine.add(inside.mul(1.31))),along=inside.sub(sine.mul(1.31)).div(inside.add(sine.mul(1.31)))
  const once=across.mul(across).add(along.mul(along)).mul(.5),mirrored=once.mul(2).div(once.add(1))
  // Halfway to the lamp, and half as high as the eye sees it there.
  const middle=mix(cameraPosition.xz,head.xz,.5),plates=high.mul(.5)
  // Each lamp throws its own share of light upwards, into its own patch of air. One in five stands out.
  const lot=(n:number)=>head.w.mul(n).fract()
  const strong=lot(1).pow(6).mul(2.6).add(.15),tall=lot(17).mul(.95).add(.3)
  const breath=mx_noise_float(vec3(head.w.mul(311),time.div(34),lot(53).mul(97))).mul(.55).add(.85).clamp(.2,1.3)
  // Veils of crystals drift by, and in still air they gather in thin layers, one over the other, that all pillars share. Where the lowest air has
  // none, a pillar floats without a foot.
  const veil=mx_noise_float(vec3(middle.x.div(330).add(time.mul(.003)),plates.div(120),middle.y.div(330))).mul(1.5).add(.6).clamp(.03,1.4)
  const layer=mx_noise_float(vec3(middle.x.div(600),plates.div(10).add(mx_noise_float(middle.div(210)).mul(1.6)),middle.y.div(600).add(time.mul(.004)))).mul(1.5).add(.62).clamp(.06,1.5)
  const floor=mx_noise_float(middle.div(290).add(4.7)).mul(1.6).add(lot(29).mul(.7)).sub(.55).max(0).mul(46),foot=smoothstep(floor.mul(.55),floor.mul(1.3).add(.01),plates).mul(.97).add(.03)
  const top=float(DEEP).mul(tall),density=exp(plates.div(top.mul(.38)).negate()).mul(smoothstep(top.mul(.3),top,plates).oneMinus().pow(1.6)).mul(veil).mul(layer).mul(foot).mul(strong).mul(breath)
  const pixel=float(1).div(screenSize.y.mul(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y)).mul(2).mul(slant)
  // Some plates lie much farther out of the level than most, so high up it fades more slowly than 1 / e.
  const near=far.mul(ROCK*.5).add(.8).toVar()
  const real=high.max(0).mul(ROCK).div(high.max(0).div(80).add(1)).add(.14).toVar(),drawn=max(real,pixel.mul(.7)).toVar()
  const light=mirrored.mul(SHARE).div(near.pow(.3).mul(e.add(near).pow(.7))).mul(min(slant.div(far),4)).mul(real.div(drawn)).mul(exp(e.div(drawn).mul(-1.1)).oneMinus()).mul(smoothstep(0,ROCK,high.div(far))).mul(smoothstep(85,360,far).pow(1.3).mul(.98).add(.02))
  const thick=far.mul(haze),clear=exp(thick.mul(thick).negate())
  const place=vec3(head.x,head.y.add(e),head.z).add(vec3(side.x,0,side.y).mul(positionGeometry.x).mul(drawn).mul(2.6))
  const seen=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(place,1))).toVar()
  material.vertexNode=seen
  // The lamps stand all round the eye, and the veils are most of the work. So ask for them only in and beside the picture.
  const vLight=varying(Fn(()=>{
    const at=seen.toVar(),lit=attribute<'vec3'>('lampLight','vec3').mul(light.mul(clear)).toVar()
    If(max(abs(at.x).div(1.5),abs(at.y).div(2)).lessThan(at.w),()=>{lit.mulAssign(density)}).Else(()=>{lit.assign(vec3(0))})
    return lit
  })()),vAcross=varying(positionGeometry.x)
  material.fragmentNode=Fn(()=>{
    const x=vAcross.mul(2.6)
    return vec4(vLight.mul(exp(x.mul(x).mul(-.5))).mul(night.pow(3)).mul(frost),1)
  })()
  Object.assign(material,{name:'Light pillars',lights:false,fog:false,transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  /** Lamps that are given anew between `begin` and `end`. */
  function set(room:number,home:T.Object3D=group){
    const g=new T.InstancedBufferGeometry(),buffer=(size:number)=>new T.InstancedBufferAttribute(new Float32Array(room*size),size).setUsage(T.DynamicDrawUsage)
    let at=buffer(4),colours=buffer(3),count=0
    g.setAttribute('position',strip)
    g.setIndex(order)
    g.setAttribute('lampHead',at)
    g.setAttribute('lampLight',colours)
    g.instanceCount=0
    const mesh=new T.Mesh(g,material)
    mesh.name='Light pillars'
    mesh.frustumCulled=false
    mesh.renderOrder=5002
    home.add(mesh)
    return {mesh,
      begin(){count=0},
      /** `own` tells lamps apart. What moves keeps its number, or its pillar would flicker. */
      add(x:number,y:number,z:number,watt:number,r:number,g:number,b:number,own=Math.sin(x*12.9898+z*78.233)*43758.5453){
        if(watt<=0)return
        if(count===room)grow()
        at.setXYZW(count,x,y,z,own-Math.floor(own))
        // The lamp itself is so bright that it looks white. Its pillar is faint enough to show the colour.
        const grey=(r+g+b)/3,deep=(c:number)=>Math.max(0,grey+(c-grey)*VIVID)*watt
        colours.setXYZ(count++,deep(r),deep(g),deep(b))
      },
      end(){g.instanceCount=count;mesh.visible=count>0;at.needsUpdate=colours.needsUpdate=true}}
    function grow(){
      const before=[at,colours] as const
      room*=2
      ;[at,colours]=[buffer(4),buffer(3)]
      at.array.set(before[0].array)
      colours.array.set(before[1].array)
      g.setAttribute('lampHead',at)
      g.setAttribute('lampLight',colours)
    }
  }
  /** Lamps all round a place. Their number is what pillars cost, so each camera draws only those in the directions it looks into. */
  function ring(){
    const fan=new T.LOD(),close=set(512),far=Array.from({length:DIRECTIONS},()=>set(512,fan)),all=[close,...far]
    let x0=0,z0=0
    group.add(fan)
    // The renderer calls this for each camera.
    fan.update=({matrixWorldInverse:{elements:v},projectionMatrix:{elements:p}})=>{
      const wide=(1+Math.abs(p[8]))/Math.abs(p[0]),tall=(1+Math.abs(p[9]))/Math.abs(p[5])
      // An eye that looks up or down sees further round in the corners of its picture.
      const ahead=Math.hypot(v[2],v[10])-tall*Math.abs(v[6]),to=Math.atan2(-v[2],-v[10])
      const reach=p[15]===0&&ahead>0?Math.atan2(wide,ahead)+Math.PI/DIRECTIONS+SLACK:Math.PI
      far.forEach(({mesh},i)=>{
        const off=(i+.5)/DIRECTIONS*2*Math.PI-to
        mesh.visible=mesh.geometry.instanceCount>0&&Math.abs(Math.atan2(Math.sin(off),Math.cos(off)))<=reach
      })
    }
    return {
      begin(x:number,z:number){
        x0=x;z0=z
        for(const one of all)one.begin()
      },
      add(...lamp:Parameters<typeof close.add>){
        const x=lamp[0]-x0,z=lamp[2]-z0
        ;(Math.hypot(x,z)<CLOSE?close:far[Math.floor((Math.atan2(x,z)/2/Math.PI+1)*DIRECTIONS)%DIRECTIONS]).add(...lamp)
      },
      end(){for(const one of all)one.end()}}
  }
  return {group,night,time,set,ring,dispose(){
    group.traverse(o=>{if(o instanceof T.Mesh)(o as T.Mesh).geometry.dispose()})
    material.dispose()
  }}
}
