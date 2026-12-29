import * as T from 'three'
import type {Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,acos,asin,atan,clamp,cos,dot,exp,float,floor,fract,length,max,min,mix,mod,pow,select,sign,sin,smoothstep,sqrt,step,texture,varying,vec2,vec3,vec4} from 'three/tsl'
import {four,matrix,number,pair,triple} from '../gpu/nodes.js'
import {look,pictureNode} from '../gpu/passes.js'
import type {Sky,SkyTime} from '../weather.js'
import {rainfall} from '../wetness.js'
import {carMotion,type MovingCar,type RoadBody} from './velocity.js'
import {speckle,type Space} from './space.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

// Where the glass of the player's vehicle is. The tangent and centre describe
// the car around the eye. A `wide` one is a train. Anything beside or ahead of that box is outside.
export interface Cabin {x:number;y:number;z:number;tx:number;tz:number;along:number;front:boolean;car:T.Object3D;wide?:boolean
  /** The camera hangs before the windscreen, with no glass around it. */
  outside?:boolean}
export interface CinemaFrame extends Pick<SkyTime,'weather'|'turning'> {time:number;night:number;cars?:readonly MovingCar[];road?:readonly RoadBody[];cabin?:Cabin|null;tracking?:boolean;still?:boolean}

const SHUTTER=1/160
export const TRAM_SIDE=1.33
/** What the camera and the glass around it tell the last pass. */
export const cinemaUniforms=()=>({
  motion:carMotion(),sunLens:four(),carSide:four(0,0,0,99),carAhead:four(),carUp:triple(),carLocal:matrix(),
  // Blade: phase, period, middle angle, kind. Pane: foot, slope, half width, eye height.
  blade:four(),pane:four(),bladeArm:four(),lastClip:matrix(),smear:number(),wetGlass:number(),seconds:number(),
  // How far drops have run down the glass, in seconds of standing still, and how much the wind leans their way.
  wind:pair(),aspect:number(1)})
export type CinemaUniforms=ReturnType<typeof cinemaUniforms>

const TURN=2*Math.PI,one=float(1)
/** Drops on the glass of the own car, and the wiper that clears them. Without the `small` ones for a phone, where they are finer than a pixel. */
export function dropNodes({blade,bladeArm,seconds,wind}:CinemaUniforms,grains:Texture,small=true){
  const grain=(at:V2)=>texture(grains,at).level(float(0)) as unknown as Node<'vec4'>
  const chance=(cell:V2)=>grain(floor(cell).add(.5).div(256))
  // Seconds since a blade last crossed this part of the windscreen, the place along that blade, and how far inside the
  // area that the blades wipe, both in metres.
  const wiped=Fn(([p]:[V2])=>{
    const turn=float(0).toVar(),along=float(0).toVar(),inside=float(-9).toVar()
    If(blade.w.lessThan(.5),()=>{}).ElseIf(blade.w.lessThan(1.5),()=>{
      // Two upright blades on parallel arms.
      const c=abs(p.x).sub(.547).div(.483).toVar(),angle=acos(clamp(c,-1,1)).toVar()
      along.assign(p.y.sub(sin(angle).mul(.483)).sub(1.225))
      inside.assign(min(min(along,float(.846).sub(along)),min(c.add(.94),float(.97).sub(c)).mul(.483)))
      turn.assign(acos(clamp(one.sub(angle.sub(.245).div(1.275)),-1,1)))
    }).ElseIf(blade.w.lessThan(2.5),()=>{
      // One upright blade on a parallel arm.
      const s=p.x.div(.96).toVar()
      along.assign(p.y.sub(sqrt(max(0,one.sub(s.mul(s)))).mul(.96)).sub(.755))
      inside.assign(min(min(along,float(.91).sub(along)),float(.688).sub(abs(s)).mul(.96)))
      turn.assign(acos(clamp(asin(clamp(s,-1,1)).div(.76),-1,1)))
    }).Else(()=>{
      const d=p.sub(bladeArm.xy).toVar(),reach=length(d).toVar(),c=blade.z.sub(atan(d.x.negate(),d.y)).div(bladeArm.z).toVar()
      along.assign(reach.sub(bladeArm.w).add(.72))
      inside.assign(min(min(along,bladeArm.w.sub(reach)),one.sub(abs(c)).mul(bladeArm.z).mul(reach)))
      turn.assign(acos(clamp(c,-1,1)))
    })
    const gone=min(mod(blade.x.sub(turn),TURN),mod(blade.x.add(turn),TURN)).div(TURN).mul(blade.y)
    return vec3(select(inside.greaterThanEqual(0),gone,9),along,inside)
  })

  // Beads that settle, swell and dry. XY is the position inside the bead and Z
  // its coverage. Each one turns the street behind it upside down.
  const bead=(p:V2,cells:number,clear:F,few:F)=>{
    const grid=p.mul(cells).toVar(),id=floor(grid).toVar(),at=fract(grid).sub(.5)
    const h=chance(id.add(cells*3)).toVar()
    const life=fract(seconds.mul(h.w.mul(.07).add(.04)).add(h.z)).toVar()
    const size=h.x.mul(h.x).mul(h.x).mul(.29).add(.09).mul(smoothstep(0,.1,life)).mul(one.sub(smoothstep(.8,1,life))).mul(clear).mul(step(few,h.w)).min(.46).toVar()
    const d=at.sub(h.xy.sub(.5).mul(.5)).toVar()
    const bend=sin(atan(d.y,d.x).mul(2).add(h.z.mul(6.283))).mul(.22).add(1)
    d.y.mulAssign(.82)
    const r=length(d).mul(bend).div(max(size,.001))
    return vec3(d.div(max(size,.001)),one.sub(smoothstep(.8,1,r))).toVar()
  }
  const runner=(at0:V2,clear:F)=>{
    // At speed the wind drives the water up the glass and out towards the pillars.
    const p=vec2(at0.x.sub(clamp(at0.x.mul(3),-1,1).mul(at0.y.sub(1.3)).mul(wind.y).mul(step(.5,blade.w))),at0.y)
    const grid=p.mul(vec2(21,3.4)).toVar(),column=floor(grid.x).toVar(),h=chance(vec2(column,17)).toVar()
    const fall=wind.x.mul(h.y.mul(.3).add(.16)).add(h.z.mul(9)).toVar()
    // Drops stick, then let go.
    fall.addAssign(sin(fall.mul(TURN)).mul(.15))
    grid.y.addAssign(fall)
    const k=chance(vec2(column,floor(grid.y)).add(61)).toVar(),at=fract(grid).sub(.5).toVar()
    at.x.subAssign(k.x.sub(.5).mul(.5).add(sin(grid.y.mul(5).add(k.y.mul(6))).mul(.05)))
    const d=vec2(at.x,at.y.add(.32).mul(5.6)).toVar(),size=k.y.mul(.05).add(.07).mul(clear).mul(step(.62,k.z)).toVar()
    const head=one.sub(smoothstep(.8,1,length(d).div(max(size,.001)))).toVar()
    const trail=one.sub(smoothstep(0,.045,abs(at.x))).mul(smoothstep(-.3,-.2,at.y)).mul(one.sub(smoothstep(-.1,.45,at.y))).mul(step(.01,size))
    return select(head.greaterThan(0),vec3(d.div(max(size,.001)),head),vec3(at.x.mul(9),0,trail.mul(.4))).toVar()
  }
  /** `width` is what a pixel spans on the pane. */
  const raindrops=Fn(([p,width]:[V2,V2])=>{
    const texel=max(width.x,width.y).toVar(),at=wiped(p).toVar(),gone=at.x,within=step(0,at.z).toVar()
    // Only what has fallen since is on the glass behind a blade. The rest it has pushed to the edge, where the drops are heavy.
    const clear=mix(1,smoothstep(.04,1.5,gone).mul(.72),within).toVar(),ridge=smoothstep(-.045,-.006,at.z).mul(within.oneMinus()).toVar()
    const heavy=clear.mul(ridge.mul(.85).add(1))
    // Drop out layers whose beads would be smaller than a pixel.
    const c=runner(p,clear.mul(within.mul(smoothstep(.5,1.5,gone).mul(.8).sub(1)).add(1)).mul(one.sub(smoothstep(.005,.012,texel))))
    const a=bead(p,34,heavy.mul(one.sub(smoothstep(.003,.008,texel))),mix(.55,.08,ridge))
    if(!small)return select(c.z.greaterThan(.3),c,a)
    const b=bead(p.add(.37),95,heavy.mul(one.sub(smoothstep(.0012,.0030,texel))),mix(.38,.1,ridge))
    // The rubber leaves a thin film in streaks, which dries at once.
    const streak=grain(vec2(at.y.mul(1.7),.37)).x.sub(.5).add(grain(vec2(at.y.mul(.41),.71)).y.sub(.5)).toVar()
    const film=vec3(streak.mul(.05),streak.mul(.12),exp(gone.mul(-7)).mul(within).mul(.5))
    return select(c.z.greaterThan(.3),c,select(a.z.greaterThan(.02),a,select(b.z.greaterThan(.02),b,film)))
  })
  return raindrops
}

export function sidePane(p:V3,{carSide,carAhead,carUp,pane}:CinemaUniforms){
  const across=dot(p,carSide.xyz).toVar(),t=pane.z.mul(sign(across)).sub(carSide.w).div(across).toVar()
  return vec3(sign(across).negate().mul(dot(p,carAhead.xyz).mul(t).add(carAhead.w)),dot(p,carUp).mul(t).add(pane.w),step(t,.985))
}

export function cinemaNodes(u:CinemaUniforms&{airTint:V3;sunlight:V3},grains:Texture,{image,rangeAt,pixel,outside}:Space,disc:Texture){
  const {blade,pane,carLocal,sunLens,aspect,smear}=u,raindrops=dropNodes(u,grains)
  const grain=(at:V2)=>texture(grains,at).level(float(0)) as unknown as Node<'vec4'>

  // Where a view ray meets the glass, in metres across and up the pane.
  // Z is 1 when the surface behind it lies outside the car.
  const paneAt=Fn(([p]:[V3])=>{
    const out=sidePane(p,u).toVar()
    If(blade.w.greaterThan(.5),()=>{
      const eye=carLocal.mul(vec4(0,0,0,1)).xyz.toVar(),ray=carLocal.mul(vec4(p,1)).xyz.sub(eye).toVar()
      // The windscreen leans back from its foot.
      const s=pane.x.add(pane.y.mul(eye.y.sub(.97))).sub(eye.z).div(ray.z.sub(pane.y.mul(ray.y))).toVar()
      If(s.greaterThan(0).and(abs(eye.x.add(ray.x.mul(s))).lessThan(1.16)),()=>{out.assign(vec3(eye.add(ray.mul(s)).xy,step(s,.985)))})
    })
    return out
  })
  // A bead is a tiny wide lens: dark rim, the sky at its foot and a glint.
  const beaded=(c:V3,drop:V3)=>{
    const r=min(1,length(drop.xy))
    const body=c.mul(mix(1.12,.42,smoothstep(.45,1,r)))
      .add(u.airTint.mul(.10).add(c.mul(.5)).mul(one.sub(smoothstep(0,.42,length(drop.xy.sub(vec2(-.32,.38)))))).mul(.8))
    return mix(c,body,drop.z)
  }

  // Measure the visible share of the sun once, then blend it over the previous frame.
  const visibility=Fn(()=>{
    const seen=float(0).toVar()
    If(sunLens.z.greaterThan(0),()=>{
      Loop(24,({i})=>{
        const a=float(i).mul(2.39996).toVar(),r=sqrt(float(i).add(.5).div(24)).mul(.011)
        const q=sunLens.xy.add(vec2(cos(a).div(aspect),sin(a)).mul(r)).toVar(),edge=min(q,vec2(1).sub(q))
        // The sky leaves the depth buffer clear.
        If(min(edge.x,edge.y).greaterThanEqual(0).and(rangeAt(q).greaterThan(outside)),()=>{
          seen.addAssign(min(1,dot(look(image,q).rgb,vec3(.3,.6,.1)).mul(.42)))
        })
      })
      const edge=min(sunLens.xy,vec2(1).sub(sunLens.xy))
      seen.mulAssign(sunLens.z.div(24).mul(smoothstep(-.005,.05,min(edge.x,edge.y))))
    })
    return vec4(vec3(seen),sunLens.w)
  })()
  const sunSeen=varying(look(pictureNode(disc),vec2(.5)).r)
  // Scatter in the eye and the glass, a few coated-lens ghosts and a thin star.
  const glare=Fn(([uv,glass]:[V2,F])=>{
    const c=vec3(0).toVar()
    If(sunLens.z.greaterThan(0).and(sunSeen.greaterThanEqual(.004)),()=>{
      const d=uv.sub(sunLens.xy).mul(vec2(aspect,1)).toVar(),r=length(d).toVar(),angle=atan(d.y,d.x).toVar()
      // A few broad, faint rays that end at their own lengths. Many fine ones look ruled.
      const needles=grain(vec2(angle.mul(.043),.31)).x.mul(grain(vec2(angle.mul(.19),.73)).y).mul(exp(r.mul(grain(vec2(angle.mul(.071),.57)).x.mul(-13).sub(4))))
      const star=pow(abs(cos(angle.mul(3).add(.5))),90).mul(exp(r.mul(-9))).mul(.22)
      const veil=exp(r.mul(-2.6)).mul(.13).add(float(.009).div(r.mul(r).add(.012))).add(needles.mul(.3)).add(star)
      c.assign(u.sunlight.mul(veil))
      c.addAssign(vec3(1,.72,.45).mul(.085).mul(exp(abs(d.y).mul(-150))).mul(exp(abs(d.x).mul(-2.4))))
      const axis=vec2(.5).sub(sunLens.xy).mul(vec2(aspect,1)).toVar()
      for(let i=0;i<5;i++){
        const at=length(d.sub(axis.mul(.55+i*.41))).div(.022+.030*((i*.618+.2)%1)).toVar()
        const disc=one.sub(smoothstep(.86,1,at)).mul(at.mul(at).mul(.65).add(.35))
        const [x,y,z]=[0,.33,.62].map(k=>.5+.5*Math.cos(TURN*(i*.23+k)))
        c.addAssign(vec3(x,y,z).mul(disc).mul(.030))
      }
      const ring=length(d).sub(.43).toVar()
      c.addAssign(cos(ring.mul(70).add(vec3(0,2.1,4.2))).mul(.5).add(.5).mul(exp(ring.mul(ring).mul(-900))).mul(.020))
      // Dust and smears on a windscreen light up around the sun.
      const dust=grain(uv.mul(vec2(aspect.mul(.013),.004))).z.mul(grain(uv.mul(vec2(.05,.019))).x)
      const specks=smoothstep(.93,1,grain(uv.mul(vec2(aspect,1)).mul(.9)).y)
      c.addAssign(glass.mul(u.sunlight).mul(dust.mul(.75).add(specks.mul(.22))).mul(exp(r.mul(-2.1))))
      c.mulAssign(sunSeen)
    })
    return c
  })

  // Ultra also follows the movement of each passing car.
  const exposed=(samples:number,moving:boolean)=>Fn(([at,uv,p,z,moves]:[V2,V2,V3,F,Node<'bool'>])=>{
    // Raw HDR and settled history both reserve alpha above one for
    // lettering. It stays sharp even beyond the dashboard depth cutoff.
    const centre=look(image,uv).toVar(),c=centre.rgb.toVar()
    If(smear.greaterThan(0).and(z.greaterThanEqual(1.2)).and(z.lessThan(45)).and(moves).and(centre.a.lessThanEqual(1.05)),()=>{
      const q=u.lastClip.mul(vec4(moving?u.motion.before(p):p,1)).toVar()
      const path=at.sub(q.xy.div(q.w).mul(.5).add(.5)).mul(smear).mul(one.sub(smoothstep(12,45,z))).toVar(),extent=length(path.mul(vec2(aspect,1))).toVar()
      If(q.w.greaterThan(0).and(extent.greaterThanEqual(pixel.y.mul(1.25))),()=>{
        path.mulAssign(min(1,float(.009).div(extent)))
        const jitter=speckle().sub(.5).toVar(),n=float(1).toVar()
        Loop({start:1,end:samples,condition:'<='},({i})=>{
          const s=uv.add(path.mul(float(i as unknown as Node<'int'>).add(jitter).div(samples).sub(.58))).toVar()
          // Do not drag window frames and the dashboard into the street.
          const w=step(z.mul(.4),rangeAt(s)).mul(step(0,min(s.x,s.y))).mul(step(max(s.x,s.y),1)).toVar()
          const sample=look(image,s).toVar(),weight=w.mul(step(sample.a,1.05))
          c.addAssign(sample.rgb.mul(weight))
          n.addAssign(weight)
        })
        c.divAssign(n)
      })
    })
    return c
  })
  return {paneAt,raindrops,beaded,glare,exposed,visibility}
}

export function createCinema(sky:Sky,u:CinemaUniforms){
  const [sunLens,carSide,carAhead,carUp,carLocal,blade,pane,bladeArm,lastClip]=
    [u.sunLens.value,u.carSide.value,u.carAhead.value,u.carUp.value,u.carLocal.value,u.blade.value,u.pane.value,u.bladeArm.value,u.lastClip.value]
  const eye=new T.Vector3(),before=new T.Vector3(),v=new T.Vector3(),clip=new T.Matrix4(),old=new T.Matrix4()
  const cameraWorld=new T.Matrix4(),previousView=new T.Quaternion(),projection=new T.Matrix4()
  const orientation=new T.Quaternion()
  let clock=NaN,gust=0,car:T.Object3D|undefined,arm:T.Object3D|undefined,angle=0,rising=1,moved=-9

  // Follow the wiper the vehicle already draws.
  function follow(c:Cabin,time:number){
    if(c.car!==car){
      car=c.car
      arm=['Wipers','Wiper','Valmet wiper arm','wiper'].map(name=>c.car.getObjectByName(name)).find(Boolean)
      moved=-9
    }
    blade.w=0
    if(!arm?.parent)return
    // The car may have moved since the last picture.
    arm.parent.updateWorldMatrix(true,false)
    carLocal.copy(arm.parent.matrixWorld).invert().multiply(cameraWorld)
    if(arm.name==='Wipers'){
      blade.set(Math.min(1,(time%1.65)/1.52)*2*Math.PI,1.52,0,1)
      pane.set(arm.userData.tip,.345,0,0)
      return
    }
    if(arm.name==='Wiper'){
      blade.set(Math.min(1,(time%1.68)/1.6)*2*Math.PI,1.6,0,2)
      pane.set(arm.userData.tip,.107,0,0)
      return
    }
    const valmet=arm.name==='Valmet wiper arm',now=arm.rotation.z
    if(now!==angle){
      rising=Math.sign(now-angle)
      angle=now
      moved=time
    }
    const middle=valmet?-.1:0,swing=valmet?.77:1.07
    pane.set(arm.position.z-.02,valmet?-.075:0,0,0)
    bladeArm.set(arm.position.x,arm.position.y,swing,valmet?1.064:.94)
    const phase=Math.acos(T.MathUtils.clamp((middle-now)/swing,-1,1))
    // A stopped blade clears nothing.
    blade.set(rising>0?phase:2*Math.PI-phase,Math.abs(time-moved)<.4?valmet?Math.PI/2:1.65:1e6,middle,3)
  }
  function update(ctx:CinemaFrame,camera:T.PerspectiveCamera,on:boolean,blur:boolean){
    u.aspect.value=camera.aspect
    const dt=ctx.time-clock
    clock=ctx.time
    u.seconds.value=ctx.time%3600
    eye.setFromMatrixPosition(camera.matrixWorld)
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    // Hold the shutter open for a fixed time so 15 and 60 Hz streak alike.
    // A view change can pivot about the same eye or move the lens without
    // translating the camera. Never reproject the old view across a cut.
    orientation.setFromRotationMatrix(camera.matrixWorld)
    const travel=eye.distanceToSquared(before)
    const cut=!(dt>0&&dt<.25)||travel>9||Math.abs(orientation.dot(previousView))<.9994||
      !projection.equals(camera.projectionMatrix)
    projection.copy(camera.projectionMatrix)
    previousView.copy(orientation)
    const speed=cut?0:Math.sqrt(travel)/dt,{wind}=u
    if(dt>0&&dt<.25){
      gust+=(speed-gust)*-Math.expm1(-dt*2)
      wind.value.set(wind.value.x+dt*(1-gust/13),Math.min(1,gust/17)*.55)
    }
    u.smear.value=on&&blur&&!cut&&!ctx.tracking&&travel>dt*dt?Math.min(1,SHUTTER/dt):0
    u.motion.update(camera,ctx.cars,cut?0:dt,ctx.road)
    if(!cut)lastClip.multiplyMatrices(old,camera.matrixWorld)
    old.copy(clip)
    before.copy(eye)

    v.copy(sky.u.sunDir.value).transformDirection(camera.matrixWorldInverse)
    const facing=-v.z,p=camera.projectionMatrix.elements
    if(on&&facing>.1&&sky.u.sunBright.value>.02){
      const x=(p[0]*v.x/facing-p[8])*.5+.5,y=(p[5]*v.y/facing-p[9])*.5+.5
      const reset=cut||!sunLens.z||Math.hypot(x-sunLens.x,y-sunLens.y)>.08
      // A mast crosses the disc in a few frames. A cut or a quick turn must leave no ghost.
      sunLens.set(x,y,sky.u.sunBright.value*(1-sky.u.mist.value),reset?1:1-Math.exp(-dt/.055))
    }else sunLens.set(0,0,0,1)

    const c=ctx.cabin
    u.wetGlass.value=on&&c&&!c.outside?rainfall(ctx):0
    carSide.set(0,0,0,99)
    blade.w=0
    if(c){
      v.set(-c.tz,0,c.tx).transformDirection(camera.matrixWorldInverse)
      carSide.set(v.x,v.y,v.z,(eye.x-c.x)*-c.tz+(eye.z-c.z)*c.tx)
      v.set(c.tx,0,c.tz).transformDirection(camera.matrixWorldInverse)
      carAhead.set(v.x,v.y,v.z,c.along)
      carUp.set(0,1,0).transformDirection(camera.matrixWorldInverse)
      cameraWorld.copy(camera.matrixWorld)
      if(c.front)follow(c,ctx.time)
      pane.z=c.wide?1.6:TRAM_SIDE
      pane.w=eye.y-c.y
    }
    return !cut
  }
  return {update}
}
