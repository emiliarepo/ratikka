import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,abs,cameraFar,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,cross,exp,float,floor,hash,instanceIndex,int,ivec2,length,max,min,mix,normalize,positionGeometry,select,sin,smoothstep,sqrt,textureLoad,varyingProperty,vec2,vec3,vec4,viewportSize} from 'three/tsl'
import {number,pair} from '../../render/gpu/nodes.js'
import type {Level} from '../../render/levels.js'
import {GOLD,SALTS,fullness,golden,type Kind,type Plan,type Rocket} from './plan.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Rockets of one size in the picture: how many may fly at once, the stars of each, and the pieces of a star's trail. */
interface Tier {/** Only for the great willows at the end of the first minute, which find their places free. */gold?:true;rockets:number;stars:number;pieces:number;/** Radians across, from which on a burst belongs here. */from:number}
interface Budget {tiers:readonly Tier[];/** Metres to the farthest rocket of the plan, and to the farthest great shell over the water. */reach:number;sea:number}
const ULTRA:Budget={reach:1300,sea:5200,tiers:[{gold:true,rockets:36,stars:200,pieces:9,from:.13},{rockets:40,stars:460,pieces:6,from:.13},{rockets:460,stars:130,pieces:3,from:.028},{rockets:4800,stars:20,pieces:1,from:0}]}
const HIGH:Budget={reach:900,sea:3600,tiers:[{gold:true,rockets:24,stars:100,pieces:5,from:.13},{rockets:12,stars:240,pieces:4,from:.13},{rockets:120,stars:70,pieces:2,from:.028},{rockets:2900,stars:8,pieces:1,from:0}]}
const FEW:Budget={reach:480,sea:1500,tiers:[{gold:true,rockets:10,stars:56,pieces:3,from:.16},{rockets:6,stars:100,pieces:2,from:.13},{rockets:40,stars:36,pieces:1,from:.028},{rockets:1000,stars:6,pieces:1,from:0}]}
export const budgetOf=({deep,compact}:Pick<Level,'deep'|'compact'>)=>deep?ULTRA:compact?FEW:HIGH

/** Texels that say all about one rocket. */
const WIDE=5
const KINDS:readonly Kind[]=['peony','chrysanthemum','willow','palm','ring','crackle','comet','salute','crossette','strobe']
/** What a kind does. `drag` is how fast its stars lose their speed, a second. `tail` is how long their sparks glow, in seconds. `even` is how alike their speeds are. */
const WAYS:Record<Kind,{drag:number;tail:number;even:number}>={
  peony:{drag:2.6,tail:.1,even:.93},chrysanthemum:{drag:1.9,tail:.5,even:.86},willow:{drag:1.05,tail:1.5,even:.45},palm:{drag:1.5,tail:1.25,even:.55},
  ring:{drag:2.4,tail:.12,even:.98},crackle:{drag:2.5,tail:.12,even:.6},comet:{drag:3,tail:.2,even:.3},salute:{drag:7,tail:.09,even:.5},
  crossette:{drag:1.7,tail:.42,even:1},strobe:{drag:3.2,tail:.03,even:.35},
}
/** Nothing is drawn beyond this. What is farther away stands there as small as it is. The camera of a mirror sees less far than the eye. */
export const edge=()=>cameraFar.mul(.85)
/** How bright a star is beside the lamps of the town. */
export const GAIN=4.4
/** Seconds of the plan that are read at once. */
const AHEAD=.25
/** A rocket that leaves the ground this near to the eye shows no way up. Nobody lights one beside a driver. */
const CLOSE=25
/** What all rockets share. */
export interface Clock {t:F;wind:Node<'vec2'>;gain:F;busy:F}

function tier(data:T.DataTexture,first:number,{rockets,stars,pieces}:Tier,u:Clock){
  const g=new T.InstancedBufferGeometry(),place:number[]=[],order:number[]=[]
  for(let i=0;i<=pieces;i++)place.push(i/pieces,-1,0,i/pieces,1,0)
  for(let i=0;i<pieces;i++)order.push(2*i,2*i+1,2*i+2,2*i+2,2*i+1,2*i+3)
  g.setAttribute('position',new T.Float32BufferAttribute(place,3))
  g.setIndex(order)
  g.instanceCount=rockets*stars
  const light=varyingProperty('vec3','fireLight'),across=varyingProperty('vec2','fireAcross')
  const mat=new NodeMaterial()
  Object.assign(mat,{name:'Rockets '+stars,transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  mat.vertexNode=Fn(()=>{
    const slot=int(instanceIndex).div(int(stars)).toVar(),star=int(instanceIndex).sub(slot.mul(int(stars))).toVar(),n=float(star).toVar()
    const read=(k:number)=>textureLoad(data,ivec2(int(k),slot.add(int(first)))) as unknown as V4
    const from=read(0).toVar(),to=read(1).toVar(),out=vec4(0,0,2,-1).toVar()
    const age=u.t.sub(to.w).toVar(),flown=u.t.sub(from.w).toVar(),how=read(3).toVar(),burn=how.y
    light.assign(vec3(0))
    across.assign(vec2(0))
    If(flown.greaterThan(0).and(age.lessThan(burn.mul(1.25).add(.6))).and(to.y.greaterThan(0)),()=>{
      const one=read(2).toVar(),two=read(4).toVar(),kind=int(one.w).toVar(),ways=read(3).toVar(),size=ways.x,seed=ways.z
      const roll=(k:number)=>hash(float(instanceIndex).mul(4.17).add(k*917.3).add(seed.mul(7919))) as unknown as F
      const a=roll(1).toVar(),b=roll(2).toVar(),c=roll(3).toVar(),s=positionGeometry.x,side=positionGeometry.y
      const is=(k:Kind)=>kind.equal(int(KINDS.indexOf(k)))
      const by=(value:(k:Kind)=>number)=>KINDS.slice(1).reduce<F>((rest,k)=>select(is(k),float(value(k)),rest) as unknown as F,float(value('peony'))).toVar()
      const burstAt=from.xyz.add(to.xyz).toVar(),here=vec3(0).toVar(),before=vec3(0).toVar(),thick=float(0).toVar(),bright=float(0).toVar(),fade=float(1).toVar(),colour=one.rgb.toVar()
      If(age.greaterThan(0),()=>{
        // A burst. Every star leaves the middle at the speed that its drag lets it have, then only sinks, and dies in its own time.
        const golden=ways.w.greaterThanEqual(GOLD.calibre)
        const drag=by(k=>WAYS[k].drag).div(sqrt(clamp(size.div(45),.8,3.2))).mul(select(golden,.85,1)).toVar(),even=by(k=>WAYS[k].even),tail=by(k=>WAYS[k].tail).mul(select(golden,1.9,1)).toVar()
        const up=float(1).sub(n.add(.5).div(stars).mul(2)).toVar(),turn=n.mul(2.399963).add(seed.mul(40)).toVar(),flat=sqrt(max(0,float(1).sub(up.mul(up)))).toVar()
        const way=vec3(cos(turn).mul(flat),up,sin(turn).mul(flat)).add(vec3(a,b,c).sub(.5).mul(.16)).toVar()
        If(is('ring'),()=>{
          // A wheel that leans.
          const lean=seed.mul(2.6).sub(1.3),w=vec3(cos(turn),0,sin(turn)).toVar()
          way.assign(vec3(w.x.mul(cos(lean)),w.x.mul(sin(lean)),w.z).add(vec3(a,b,c).sub(.5).mul(.13)))
        })
        If(is('palm'),()=>{
          // A few thick arms.
          const arm=floor(a.mul(11)),q=arm.mul(2.399963).add(seed.mul(17)),h=hash(arm.add(seed.mul(331))).mul(1.15).sub(.25) as unknown as F
          way.assign(vec3(cos(q),h,sin(q)).normalize().add(vec3(a.mul(91).fract(),b,c).sub(.5).mul(.03)))
        })
        const aside=vec3(0).toVar()
        If(is('crossette'),()=>{
          // Few stars, and each breaks into a cross.
          const arm=floor(n.div(4)).mod(16),k=n.mod(4),h=float(1).sub(arm.add(.5).div(8)),q=arm.mul(2.399963).add(seed.mul(17)),level=sqrt(max(0,float(1).sub(h.mul(h))))
          way.assign(vec3(cos(q).mul(level),h,sin(q).mul(level)))
          const one=normalize(cross(way,vec3(.31,.87,.38))).toVar(),two=cross(way,one)
          aside.assign(mix(one,two,floor(k.div(2))).mul(k.mod(2).mul(2).sub(1)).mul(size.mul(.17)))
        })
        const speed=size.mul(.5).mul(drag).mul(mix(even,1,b)).toVar()
        const past=(back:F)=>{
          const w=max(0,min(age,burn.mul(1.2)).sub(back)).toVar(),gone=float(1).sub(exp(w.mul(drag).negate())).div(drag).toVar()
          const fall=w.sub(gone).mul(9.81).div(drag)
          const split=float(1).sub(exp(max(0,w.sub(.85)).mul(-2.6)))
          return burstAt.add(way.mul(speed).mul(gone)).add(aside.mul(split)).add(vec3(u.wind.x.mul(w).mul(.7),fall.negate(),u.wind.y.mul(w).mul(.7)))
        }
        const life=burn.mul(mix(.78,1.12,c)).toVar(),share=age.div(life).toVar(),long=min(age,tail).toVar()
        here.assign(past(long.mul(s)))
        before.assign(past(long.mul(s.add(.04)).add(.004)))
        // It burns at full strength until the salt is gone.
        // In the middle all of them lie on top of each other, and there each gives less, or they would melt into one white ball.
        bright.assign(smoothstep(1,.72,share).mul(mix(select(golden,.7,select(is('palm').or(is('willow')),.34,.1)) as unknown as F,1,smoothstep(.04,.34,length(here.sub(burstAt)).div(size)))))
        fade.assign(float(1).sub(s.pow(.7)))
        thick.assign(mix(.34,.5,clamp(size.div(200),0,1)))
        colour.assign(mix(one.rgb,two.rgb,smoothstep(.46,.56,share).mul(select(seed.greaterThan(.5),1,0))))
        If(is('willow').or(is('palm')).or(is('chrysanthemum')),()=>{
          // Charcoal cools from yellow over orange to red.
          const cool=clamp(share.add(s.mul(.35)),0,1),gold=mix(vec3(1,.66,.3),select(golden,vec3(1,.38,.085),vec3(.9,.19,.03)) as unknown as V3,cool)
          colour.assign(mix(gold,one.rgb,select(is('chrysanthemum'),float(1).sub(s).mul(.8),0)))
          bright.mulAssign(select(is('willow'),mix(1,.5,share),select(is('palm'),.24,1)))
          // The great ones open softly.
          bright.mulAssign(select(golden,smoothstep(0,.45,age).mul(1.5),1))
          // The end of a willow glitters.
          bright.mulAssign(mix(1,select(hash(floor(u.t.mul(19)).add(n)).greaterThan(.45),1.5,.35) as unknown as F,smoothstep(select(golden,.4,.55) as unknown as F,.9,share)))
        })
        If(is('crossette'),()=>{bright.mulAssign(select(n.lessThan(64),1.7,0))})
        // A few dozen stars, so that there is dark between them from the side, too.
        If(is('ring'),()=>{bright.mulAssign(select(n.lessThan(38),1.6,0))})
        If(is('strobe'),()=>{
          // Grains that go on and off by themselves.
          bright.assign(smoothstep(1,.8,share).mul(smoothstep(.1,.5,age)).mul(select(hash(floor(u.t.mul(9).add(a.mul(9))).add(n.mul(37))).greaterThan(.76),2.4,.05) as unknown as F))
          thick.assign(.4)
        })
        If(is('crackle'),()=>{
          // Grains that burst by themselves, each at its own moment.
          const pop=mix(.42,1.05,a).mul(burn),near=abs(age.sub(pop)).div(.035)
          bright.assign(bright.mul(.35).mul(smoothstep(.7,.45,share)).add(exp(near.mul(near).negate()).mul(2.6)))
          thick.mulAssign(exp(near.negate()).mul(.35).add(.75))
          colour.assign(mix(colour,vec3(1,.86,.62),smoothstep(.35,.5,share)))
        })
        // In the first instant it is white.
        colour.assign(mix(vec3(1,.93,.82),colour,smoothstep(0,.12,age)))
        If(star.equal(int(0)),()=>{
          // The powder of the burst itself.
          here.assign(burstAt.add(vec3(0,s.sub(.5).mul(.02),0)))
          before.assign(here.sub(vec3(0,.01,0)))
          // A hard point. The glare around it is made by the eye.
          thick.assign(select(is('salute'),2.6,1.6))
          bright.assign(exp(age.mul(-11)).mul(select(is('salute'),5,select(golden,0,2.4))))
          colour.assign(vec3(1,.9,.74))
          fade.assign(1)
        })
        If(is('comet'),()=>{bright.mulAssign(.5)})
        // A short star around a point, white and gone at once.
        If(is('salute').and(star.greaterThan(int(0))),()=>{bright.assign(select(n.lessThan(46),smoothstep(1,.1,share).mul(2.2),0))})
      }).Else(()=>{
        // On its way up. The sparks of the tail stay behind where they fell out, and die there.
        const rise=to.w.sub(from.w).toVar(),shell=how.w.greaterThan(60),part=n.div(stars).toVar()
        // It burns out below its height and goes on in the dark for a moment. That wait makes people look up.
        const dark=select(is('comet'),1,select(shell,.74,.62)) as unknown as F
        const path=(q:F)=>{
          const w=clamp(q.div(rise),0,1).toVar(),high=float(1).sub(float(1).sub(w).pow(1.75))
          const shake=select(shell,.0,.55) as unknown as F
          return from.xyz.add(vec3(to.x.mul(w),to.y.mul(high),to.z.mul(w))).add(vec3(sin(q.mul(17).add(seed.mul(60))),0,cos(q.mul(14).add(seed.mul(80)))).mul(shake.mul(w)))
        }
        const life=mix(.18,.75,a.mul(a)).mul(select(is('comet'),1.7,1)).toVar(),left=part.mul(rise).mul(dark).toVar(),old=flown.sub(left).toVar()
        const loose=vec3(b,a,c).sub(.5).mul(3.6).toVar()
        const fell=(back:F)=>{const w=max(0,old.sub(back)).toVar();return path(left).add(loose.mul(w)).sub(vec3(0,w.mul(w).mul(2.6),0))}
        here.assign(fell(s.mul(.05)))
        before.assign(fell(s.mul(.05).add(.004)))
        bright.assign(select(old.greaterThan(0).and(old.lessThan(life)),float(1).sub(old.div(life)).mul(select(shell,.5,.7)),0))
        thick.assign(.12)
        // The head of a rocket flies on for longer than a spark lives.
        const cooled=clamp(old.div(life),0,1).toVar()
        colour.assign(mix(vec3(1,.62,.26),vec3(1,.3,.07),cooled))
        If(is('comet'),()=>{colour.assign(mix(one.rgb,colour,cooled));bright.mulAssign(1.7)})
        If(star.equal(int(0)),()=>{
          here.assign(path(flown.sub(s.mul(.03))))
          before.assign(path(flown.sub(s.mul(.03)).sub(.004)))
          bright.assign(select(shell,.7,1).mul(smoothstep(dark.add(.04),dark,flown.div(rise))))
          thick.assign(.2)
        })
      })
      // One answer for all corners of a star: a ribbon with one end left out would reach across the whole picture.
      If(bright.mul(select(age.lessThan(0),two.w,1)).greaterThan(.002),()=>{
        const eye=cameraViewMatrix.mul(vec4(here,1)).xyz.toVar(),then=cameraViewMatrix.mul(vec4(before,1)).xyz.toVar(),far=length(eye).toVar(),ahead=max(eye.z.negate(),1).toVar()
        // Metres that one point of the picture covers there.
        const point=ahead.mul(2).div(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(viewportSize.y)).toVar()
        // A grain is small. What makes it large is its glare, and that is as wide in the eye wherever it burns.
        thick.assign(min(thick,max(.09,ahead.mul(select(star.equal(int(0)),.0034,.0021)))))
        const wide=max(thick,point.mul(1.25)).toVar(),line=eye.xy.div(ahead).sub(then.xy.div(max(then.z.negate(),1))).add(vec2(1e-7,0)),along=normalize(line).toVar()
        const cap=select(s.lessThan(.001),1,select(s.greaterThan(.999),-1,0)) as unknown as F
        eye.xy.addAssign(vec2(along.y.negate(),along.x).mul(side.mul(wide)).add(along.mul(cap.mul(wide))))
        // A thinner one keeps the width of a point and gives up light for it. A far burst has fewer stars, and each stands for several.
        const less=thick.div(wide)
        // Eyes and film see deep blue and violet as darker than they burn.
        const dull=float(1).sub(colour.dot(vec3(.21,.72,.07))).mul(1.5).add(.75)
        light.assign(colour.mul(dull).mul(bright).mul(fade).mul(less.pow(.85)).mul(exp(far.div(-7500))).mul(u.gain).mul(stars<60?3.2:stars<200?2:1.7))
        across.assign(vec2(side,cap))
        eye.mulAssign(min(1,edge().div(far)))
        out.assign(cameraProjectionMatrix.mul(vec4(eye,1)))
      })
    })
    return out
  })()
  mat.fragmentNode=Fn(()=>{
    const r=across.dot(across),core=exp(r.mul(-7)).add(exp(r.mul(-2.4)).mul(.16)).mul(smoothstep(1,.7,r))
    return vec4(light.mul(core),0)
  })()
  const mesh=new T.Mesh(g,mat)
  mesh.name='Rockets '+stars
  mesh.frustumCulled=false
  mesh.renderOrder=9600
  mesh.matrixAutoUpdate=false
  return mesh
}

/** Every rocket of the night in the picture. The graphics chip works out all of its life from what is written here once, when it leaves the ground. */
export function createFire(level:Pick<Level,'deep'|'compact'>,height:(x:number,z:number)=>number){
  const {tiers,reach,sea}=budgetOf(level),all=tiers.reduce((n,{rockets})=>n+rockets,0)
  const values=new Float32Array(all*WIDE*4),data=new T.DataTexture(values,WIDE,all,T.RGBAFormat,T.FloatType)
  data.needsUpdate=true
  const u={t:number(),wind:pair(),gain:number(GAIN),busy:number()},group=new T.Group(),until=new Float64Array(all).fill(-Infinity),flying:(Rocket|undefined)[]=Array.from({length:all})
  group.name='Midnight'
  let first=0
  const rows=tiers.map(row=>{
    const at=first
    first+=row.rockets
    const mesh=tier(data,at,row,u)
    group.add(mesh)
    return {...row,mesh,at,next:0,last:-Infinity}
  })
  /** Read from the plan already, and still on the ground. */
  let waiting:Rocket[]=[]
  let filled=NaN,by:Plan|undefined
  function write(slot:number,r:Rocket,eye:{x:number;z:number}){
    values.set([r.x,height(r.x,r.z),r.z,r.at, r.dx,r.up,r.dz,r.burst, ...SALTS[r.salt],KINDS.indexOf(r.kind), r.size,r.burn,r.seed,r.calibre, ...SALTS[r.second],Math.hypot(r.x-eye.x,r.z-eye.z)<CLOSE?0:1],slot*WIDE*4)
    until[slot]=r.burst+r.burn*1.25+.6
    flying[slot]=r
  }
  function launch(r:Rocket,t:number,eye:{x:number;y:number;z:number}){
    // The tail of a comet is what one sees of it.
    const seen=(r.kind==='comet'?r.up*.6:r.size)/Math.max(20,Math.hypot(r.x+r.dx-eye.x,r.up,r.z+r.dz-eye.z))
    // When all places of its size are taken it gets a smaller one.
    const great=golden(r)
    for(const row of rows)if(seen>=row.from&&(great||!row.gold))for(let n=0;n<row.rockets;n++){
      const slot=row.at+(row.next+n)%row.rockets
      if(until[slot]>t)continue
      row.next=(slot-row.at+1)%row.rockets
      write(slot,r,eye)
      row.last=Math.max(row.last,until[slot])
      return true
    }
    return false
  }
  return {
    group,u,
    /** What is in the air, for the light that it throws. */
    flying:flying as readonly (Rocket|undefined)[],
    /** Draws the moment `t` of a plan. */
    update(plan:Plan,t:number,eye:{x:number;y:number;z:number},wind:{x:number;z:number}){
      const before=u.t.value
      u.t.value=t
      u.busy.value=fullness(t)
      u.wind.value.set(wind.x,wind.z)
      // Outside its minute one point of the gold is drawn, so that the chip has it ready and nothing waits for it.
      for(const row of rows)if(row.gold)row.mesh.geometry.instanceCount=t<row.last?row.rockets*row.stars:1
      if(plan!==by||t<before||t-before>20){
        by=plan
        until.fill(-Infinity)
        for(const row of rows)row.last=-Infinity
        flying.fill(undefined)
        values.fill(0)
        data.needsUpdate=true
        waiting=[]
        filled=t-14
      }
      if(t>=filled){
        const to=t+AHEAD
        waiting.push(...plan.launched(filled,to,eye.x,eye.z,reach,sea))
        filled=to
      }
      let n=0
      for(;n<waiting.length&&waiting[n].at<=t;n++){
        const r=waiting[n]
        if(r.burst+r.burn>t&&launch(r,t,eye))data.needsUpdate=true
      }
      if(n)waiting.splice(0,n)
    },
    dispose(){
      data.dispose()
      for(const mesh of rows.map(row=>row.mesh)){mesh.geometry.dispose();mesh.material.dispose()}
    },
  }
}
export type Fire=ReturnType<typeof createFire>
