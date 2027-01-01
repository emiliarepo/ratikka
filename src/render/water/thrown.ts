import {BufferGeometry,CustomBlending,DoubleSide,Float32BufferAttribute,InstancedBufferGeometry,Mesh,OneFactor,OneMinusSrcAlphaFactor,type Texture} from 'three'
import {NodeMaterial,type ComputeNode,type Node} from 'three/webgpu'
import {Fn,If,abs,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,cross,dFdx,dFdy,dot,exp,float,floor,fract,instanceIndex,instancedArray,int,length,max,min,mix,normalize,positionGeometry,reflect,screenUV,select,sin,smoothstep,step,storage,texture,uint,
  varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import type {Over} from '../showers.js'
import {BEAT,HOLDS,WHEELS,type Field} from './field.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
type I=Node<'int'>
/** Drops in the air at once, and how many each wheel may throw in a step. */
const DROPS=65536,EACH=36
/** Steps that the sheet beside a wheel remembers, and points across it. */
const ROWS=54,ACROSS=8

/** The light that water in the air shows at a place, seen along `sight`: what comes through it, and what a face that looks along `face` gives back. */
export type Glow=(p:V3,sight:V3,face?:V3)=>V3

/** What wheels throw out of standing water: beside each a thin sheet that hangs together for some tenths of a second, and drops. Both fly as anything
 * that is thrown. How much there is goes by the depth of the water before the wheel and by its speed, and where a drop comes down the street is wetter. */
export function createThrown(display:Display,field:Field,noise:Texture,glow:Glow,over?:Pick<Over,'clear'|'picture'>){
  const place=instancedArray(DROPS,'vec4'),way=instancedArray(DROPS,'vec4'),rim=instancedArray(WHEELS*ROWS,'vec4'),fling=instancedArray(WHEELS*ROWS,'vec4')
  const {beat,at,form,late}=field,grains=texture(noise)
  const lot=(n:F,k:number)=>fract(sin(n.mul(12.9898).add(beat.mul(3.7)).add(k)).mul(43758.5453)) as F
  /** The street before a wheel: how high it is drawn there, how much water lies in its way and how hard it is hit. What a flange
   * presses out of its groove is in answers/groove.ts. */
  const before=(w:I)=>{
    const spot=at.element(w).toVar(),shape=form.element(w).toVar(),p=spot.xy.sub(spot.zw.mul(shape.y.mul(late))).toVar(),front=p.add(spot.zw.mul(.3)).toVar()
    const b=(field.ground.element(field.wide.index(floor(front.div(field.wide.cell)))) as unknown as V4).toVar(),deep=max(field.read(front).x.sub(HOLDS),0).toVar(),near=field.inside(p,1)
    return {spot,shape,p,deep,y:b.x.sub(b.w).toVar(),speed:shape.y,/** How far and high it goes: the deeper and faster, the more of the speed goes into the water. A slow wheel only pushes a wave. */power:smoothstep(.001,.024,deep).sqrt().mul(smoothstep(4,10,shape.y)).toVar(),hard:smoothstep(.0006,.0055,deep).mul(smoothstep(3,9,shape.y)).mul(step(.08,shape.x)).mul(near).toVar()}
  }
  const throwing=Fn(()=>{
    const own=place.element(instanceIndex).toVar() as unknown as V4,go=way.element(instanceIndex).toVar() as unknown as V4,n=float(instanceIndex).toVar()
    // The oldest ones make room for the new ones, wheel by wheel.
    const turn=n.sub(beat.mul(WHEELS*EACH)).toVar(),slot=turn.sub(floor(turn.div(DROPS)).mul(DROPS)).toVar()
    If(slot.lessThan(WHEELS*EACH-.5),()=>{
      const w=int(floor(slot.div(EACH))).toVar(),{spot,shape,p,deep,y,speed,hard,power}=before(w),a=lot(n,1).toVar(),b=lot(n,2).toVar(),c=lot(n,3).toVar(),d=lot(n,4).toVar()
      go.w.assign(0)
      // On a street that is only wet a tyre flicks up a few fine drops.
      const film=smoothstep(3,14,speed).mul(field.inside(p,1)).mul(smoothstep(HOLDS*.4,HOLDS,field.read(p).x)).mul(.22)
      If(speed.greaterThan(.5).and(a.lessThan(max(hard,film))),()=>{
        const sheet=step(a,hard).toVar(),right=vec2(spot.w.negate(),spot.z),side=select(d.lessThan(.8),shape.z,shape.z.negate()).toVar()
        const out=mix(d.sub(.5).mul(1.6),side.mul(mix(.08,.27,b)).mul(speed).mul(power.mul(.6).add(.4)),sheet),up=mix(c.mul(1.5).add(.2),mix(.03,.4,c.mul(c)).mul(speed).mul(power.mul(.85).add(.15)),sheet)
        const flat=spot.zw.mul(speed.mul(mix(.12,.34,c))).add(right.mul(out)),start=p.add(spot.zw.mul(mix(-.25,.2,b))).add(right.mul(shape.x).mul(side)).sub(spot.zw.mul(speed.mul(BEAT).mul(a)))
        const litres=deep.mul(800*2).mul(shape.x).mul(speed).mul(BEAT/EACH)
        own.assign(vec4(start.x,y.add(.015),start.y,litres.mul(sheet)))
        go.assign(vec4(flat.x,up,flat.y,1.4))
      })
    }).ElseIf(go.w.greaterThan(0),()=>{
      go.xyz.mulAssign(Math.exp(-BEAT*.9))
      go.y.subAssign(9.81*BEAT)
      own.xyz.addAssign(go.xyz.mul(BEAT))
      go.w.subAssign(BEAT)
      const p=own.xz,b=(field.ground.element(field.wide.index(floor(p.div(field.wide.cell)))) as unknown as V4).toVar()
      If(own.y.lessThan(b.x.sub(b.w)).and(go.y.lessThan(0)),()=>{
        If(field.inside(p,.5).greaterThan(.5),()=>{field.land(p,own.w)})
        go.w.assign(0)
      })
    })
    place.element(instanceIndex).assign(own)
    way.element(instanceIndex).assign(go)
  })().compute(DROPS)
  throwing.setName('Drops off the wheels')
  const lifting=Fn(()=>{
    const w=int(instanceIndex).toVar(),{spot,shape,p,y,speed,hard,power}=before(w),n=float(instanceIndex),k=w.mul(ROWS).add(int(beat.sub(floor(beat.div(ROWS)).mul(ROWS)).add(.5))).toVar()
    const right=vec2(spot.w.negate(),spot.z),wild=lot(n,5).mul(.24).add(.88)
    const out=right.mul(shape.z).mul(speed.mul(.24).mul(wild)).mul(power.mul(.5).add(.5)).add(spot.zw.mul(speed.mul(.2))),from=p.add(right.mul(shape.x).mul(shape.z))
    // A wheel that takes the seat of another begins a sheet of its own. Joined to the last one, it lay as white lines right across the street.
    const fresh=shape.w.greaterThan(.5).toVar()
    rim.element(k).assign(vec4(from.x,y.add(.01),from.y,select(speed.greaterThan(.5).and(fresh.not()),hard,0)))
    If(fresh,()=>{
      const last=w.mul(ROWS).add(int(beat.add(ROWS-1).sub(floor(beat.add(ROWS-1).div(ROWS)).mul(ROWS)).add(.5))).toVar()
      rim.element(last).assign(vec4(rim.element(last).xyz,0))
    })
    fling.element(k).assign(vec4(out.x,mix(.05,.38,power).mul(speed).mul(wild),out.y,lot(n,6)))
  })().compute(WHEELS)
  lifting.setName('Sheets off the wheels')

  const drawn={transparent:true,depthTest:!over,depthWrite:false,fog:false,lights:false,side:DoubleSide,forceSinglePass:true,blending:CustomBlending,blendSrc:OneFactor,blendDst:OneMinusSrcAlphaFactor}
  const behind=(off:V2)=>over?over.picture(vec2(screenUV.x,screenUV.y.oneMinus()).add(off)):vec3(.05,.05,.05)
  const ahead=varyingProperty('float','thrownAhead'),lit=varyingProperty('vec3','thrownLit')
  const shown=(v:F)=>over?v.mul(over.clear(ahead)):v

  const g=new InstancedBufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.instanceCount=DROPS
  const across=varyingProperty('vec2','dropAcross'),solid=varyingProperty('float','dropSolid'),slim=varyingProperty('float','dropSlim'),bead=Object.assign(new NodeMaterial(),{name:'Drops off the wheels',...drawn})
  const lies=storage(place.value,'vec4').toReadOnly(),goes=storage(way.value,'vec4').toReadOnly()
  bead.vertexNode=Fn(()=>{
    const own=lies.element(instanceIndex).toVar() as unknown as V4,go=goes.element(instanceIndex).toVar() as unknown as V4,out=vec4(2,2,2,1).toVar()
    If(go.w.greaterThan(0),()=>{
      const p=own.xyz.add(go.xyz.mul(late)).toVar(),mv=cameraViewMatrix.mul(vec4(p,1)).toVar(),n=float(instanceIndex)
      // Most drops are small, and the shutter draws each as a short streak.
      const size=fract(sin(n.mul(78.233)).mul(9631.7)).pow(3).mul(.0055).add(.0022).toVar(),streak=cameraViewMatrix.mul(vec4(go.xyz,0)).xy.mul(.007).toVar(),long=length(streak).toVar(),along=streak.div(max(long,1e-5)).toVar()
      const thick=max(size,mv.z.negate().mul(.0006)).toVar()
      ahead.assign(mv.z.negate())
      across.assign(positionGeometry.xy)
      // What is thinner than a pixel is as much fainter.
      solid.assign(size.div(thick).mul(smoothstep(.25,1,ahead)))
      slim.assign(thick.div(long.add(thick)))
      lit.assign(glow(p,normalize(p.sub(cameraPosition))))
      mv.xy.addAssign(along.mul(positionGeometry.y).mul(long.add(thick)).add(vec2(along.y.negate(),along.x).mul(positionGeometry.x).mul(thick)))
      out.assign(cameraProjectionMatrix.mul(mv))
    })
    return out
  })()
  bead.fragmentNode=Fn(()=>{
    const end=vec2(across.x,max(across.y.abs().sub(slim.oneMinus()),0).div(max(slim,.001))).toVar(),r=dot(end,end).toVar()
    r.greaterThan(1).discard()
    // A drop shows the street upside down: dark above, light below, and a point of the lamp.
    const cover=shown(smoothstep(1,.35,r).mul(solid)).mul(.8).toVar(),body=mix(behind(vec2(across.x.mul(-.012),across.y.mul(-.02))).mul(.8),lit,smoothstep(.6,-.8,across.y).mul(.6).add(.3))
    return vec4(body.mul(cover),cover)
  })()
  const beads=new Mesh(g,bead)

  const s=new InstancedBufferGeometry(),grid:number[]=[],faces:number[]=[]
  for(let r=0;r<ROWS-1;r++)for(let c=0;c<ACROSS;c++){
    grid.push(c/(ACROSS-1),r,0)
    if(r<ROWS-2&&c<ACROSS-1){const k=r*ACROSS+c;faces.push(k,k+1,k+ACROSS,k+ACROSS,k+1,k+ACROSS+1)}
  }
  s.setAttribute('position',new Float32BufferAttribute(grid,3))
  s.setIndex(faces)
  s.instanceCount=WHEELS
  const world=varyingProperty('vec3','sheetWorld'),thin=varyingProperty('float','sheetThin'),old=varyingProperty('float','sheetOld'),reach=varyingProperty('vec2','sheetReach')
  const film=Object.assign(new NodeMaterial(),{name:'Sheets off the wheels',...drawn}),rims=storage(rim.value,'vec4').toReadOnly(),flings=storage(fling.value,'vec4').toReadOnly()
  film.vertexNode=Fn(()=>{
    const c=positionGeometry.x,r=positionGeometry.y,back=beat.sub(r).add(ROWS*200).toVar(),k=int(instanceIndex).mul(ROWS).add(int(back.sub(floor(back.div(ROWS)).mul(ROWS)).add(.5))).toVar()
    const from=rims.element(k).toVar() as unknown as V4,go=flings.element(k).toVar() as unknown as V4,out=vec4(2,2,2,1).toVar()
    const t=r.mul(BEAT).add(late).toVar(),p=from.xyz.add(vec3(go.x,0,go.z).mul(c.mul(-.32).add(1)).mul(t)).toVar(),y=go.y.mul(c.mul(.9).add(.1)).mul(t).sub(t.mul(t).mul(4.905)).toVar()
    p.y.addAssign(max(y,-.012))
    const mv=cameraViewMatrix.mul(vec4(p,1)).toVar()
    ahead.assign(mv.z.negate())
    world.assign(p)
    old.assign(t)
    reach.assign(vec2(c,back.mul(.09)))
    // All of it leaves the tyre equally fast, flat at its foot and steep at its rim, so it stands beside the wheel like a curtain.
    // It is as thin as it has spread, and gone where it has come down.
    thin.assign(from.w.mul(exp(t.mul(-2.4))).mul(smoothstep(-.012,.02,y.add(c.mul(.004)))).mul(smoothstep(.5,1.5,ahead)))
    lit.assign(glow(p,normalize(p.sub(cameraPosition))))
    out.assign(cameraProjectionMatrix.mul(mv))
    return out
  })()
  film.fragmentNode=Fn(()=>{
    const at=(p:V2)=>grains.sample(p.div(256)).level(float(0)) as unknown as V4,sight=normalize(world.sub(cameraPosition)).toVar(),flat=normalize(cross(dFdx(world),dFdy(world))).toVar()
    // It tears from its rim, in threads along its way that break up into drops.
    const thread=at(vec2(reach.y.mul(84),reach.x.mul(9).sub(old.mul(9)))).toVar(),lump=at(vec2(reach.y.mul(37).add(7),reach.x.mul(15).sub(old.mul(14)))).toVar()
    const torn=thread.x.mul(.55).add(lump.y.mul(.45)).toVar(),holds=smoothstep(old.mul(1.7).add(reach.x.mul(.3)).sub(.1),old.mul(1.7).add(reach.x.mul(.3)).add(.1),torn).toVar()
    const cover=shown(thin.mul(holds)).toVar()
    cover.lessThan(.004).discard()
    const face=normalize(flat.mul(dot(flat,sight).sign().negate()).add(vec3(thread.y.sub(.5),lump.x.sub(.5),thread.z.sub(.5)).mul(1.1))).toVar(),edge=abs(dot(face,sight)).min(1).oneMinus().pow(5).mul(.9).add(.04).toVar()
    // Water in the air is clear. It bends what is behind it, and is bright only where it lies edge on, where it tears, and against a lamp.
    const rim=holds.mul(holds.oneMinus()).mul(4).toVar(),gleam=glow(world,sight,face).mul(edge.mul(.7).add(rim.mul(.3)).add(smoothstep(.84,.97,thread.w).mul(.25))).add(lit.mul(rim.mul(.16).add(.02))).mul(cover.min(1)).toVar()
    const body=min(cover.mul(1.6),1).toVar()
    // Without a picture of what is behind it, it only darkens that a little.
    return over?vec4(behind(face.xy.mul(.024)).mul(.9).mul(body).add(gleam),body):vec4(gleam,body.mul(.12))
  })()
  const sheets=new Mesh(s,film)
  for(const mesh of [beads,sheets]){mesh.name=(mesh.material as NodeMaterial).name;mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.visible=false;mesh.renderOrder=3}
  const clear=Fn(()=>{way.element(instanceIndex).assign(vec4(0));If(instanceIndex.lessThan(uint(WHEELS*ROWS)),()=>{rim.element(instanceIndex).assign(vec4(0))})})().compute(DROPS)
  let calm=Infinity
  return {
    meshes:[sheets,beads] as const,
    /** Runs after every step of the water. */
    steps:[throwing,lifting] as readonly ComputeNode[],
    /** Whether anything may be in the air: until a while after the last wheel. */
    update(steps:number,rolls:boolean){
      calm=rolls?0:calm+steps
      const flies=calm<100
      for(const mesh of [beads,sheets])mesh.visible=flies
      return flies
    },
    clear(){display.compute(clear);calm=Infinity;for(const mesh of [beads,sheets])mesh.visible=false},
    dispose(){for(const one of [throwing,lifting,clear,bead,film] as {dispose():void}[])one.dispose();for(const shape of [g,s] as BufferGeometry[])shape.dispose()}
  }
}
export type Thrown=ReturnType<typeof createThrown>
