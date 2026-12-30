import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,exp,float,floor,hash,instanceIndex,int,ivec2,length,max,min,mix,positionGeometry,select,sin,smoothstep,sqrt,textureLoad,varyingProperty,vec2,vec3,vec4,viewportSize} from 'three/tsl'
import type {Level} from '../../render/levels.js'
import {drift} from '../../core/random.js'
import {BREATH,SALTS,type Ground} from './plan.js'
import {budgetOf,edge,type Clock} from './fire.js'

type F=Node<'float'>
/** Places beyond the plan, and the stars of a burst there. */
const PLACES={deep:[2600,18],full:[600,12],compact:[180,7]} as const
/** Metres to the farthest one, and the metres that the eye moves before they are chosen anew. */
const TO=9500,MOVED=400
/** Seconds from one rocket of a place to the next. */
const ROUND=3.4

/** The rockets of the far town. No bang of theirs can be told from the others, so each place sends up its own without asking the plan, and
 * the graphics chip does all of it. */
export function createFar({deep,compact}:Pick<Level,'deep'|'compact'>,ground:Ground,height:(x:number,z:number)=>number,u:Clock){
  const [places,stars]=PLACES[deep?'deep':compact?'compact':'full']
  const {reach}=budgetOf({deep,compact}),values=new Float32Array(places*4),sites=new T.DataTexture(values,places,1,T.RGBAFormat,T.FloatType),g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  g.instanceCount=0
  const light=varyingProperty('vec3','farLight'),across=varyingProperty('vec2','farAcross')
  const salts=Object.values(SALTS)
  const mat=new NodeMaterial()
  Object.assign(mat,{name:'Rockets of the far town',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  mat.vertexNode=Fn(()=>{
    const slot=int(instanceIndex).div(int(stars)).toVar(),n=float(int(instanceIndex).sub(slot.mul(int(stars)))).toVar(),out=vec4(0,0,2,-1).toVar()
    const s=(textureLoad(sites,ivec2(slot,int(0))) as unknown as Node<'vec4'>).toVar()
    const clock=u.t.div(ROUND).add(s.w.mul(977)).toVar(),turn=floor(clock).toVar(),age=clock.sub(turn).mul(ROUND).toVar()
    const own=s.w.mul(8191).add(turn.mul(13.7)).toVar(),roll=(k:number)=>hash(own.add(k*311.7)) as unknown as F
    light.assign(vec3(0));across.assign(positionGeometry.xy)
    // Each has its own luck in every round. What is open burns down before the sky goes quiet, as with the near ones.
    const since=u.t.sub(age).toVar(),[from,quiet,until,over]=BREATH
    const held=float(1).sub(smoothstep(from,quiet,since).mul(float(1).sub(smoothstep(until,over,since))).mul(.96))
    If(roll(1).lessThan(u.busy.mul(held).mul(.82)),()=>{
      const big=roll(2).greaterThan(.93),luck=roll(8).toVar(),size=select(big,mix(80,170,roll(3)),mix(11,46,roll(3).pow(2.2))) as unknown as F,burn=mix(1.5,3.1,roll(4)).toVar()
      // A third goes off behind the roofs and trees, and a few twice as high as the others.
      const up=select(big,mix(110,260,roll(9)),select(luck.lessThan(.34),mix(6,24,luck.mul(2.94)),select(luck.greaterThan(.9),mix(85,150,roll(9)),mix(26,78,roll(9)))))
      const drag=select(big,1.3,2.4) as unknown as F
      const h=float(1).sub(n.add(.5).div(stars).mul(2)).toVar(),q=n.mul(2.399963).add(own).toVar(),flat=sqrt(max(0,float(1).sub(h.mul(h)))).toVar()
      const gone=float(1).sub(exp(age.mul(drag).negate())).toVar(),fall=age.sub(gone.div(drag)).mul(9.81).div(drag)
      const at=vec3(s.x.add(roll(5).sub(.5).mul(150)),s.y.add(up).sub(fall),s.z.add(roll(6).sub(.5).mul(150))).add(vec3(cos(q).mul(flat),h,sin(q).mul(flat)).mul(size.mul(.5).mul(gone))).toVar()
      const share=age.div(burn),bright=smoothstep(1,.55,share).mul(smoothstep(0,.05,age)).mul(exp(age.mul(-6)).mul(2).add(1)).toVar()
      If(bright.greaterThan(.004),()=>{
        const eye=cameraViewMatrix.mul(vec4(at,1)).xyz.toVar(),far=length(eye).toVar(),ahead=eye.z.negate()
        If(ahead.greaterThan(1),()=>{
          const point=ahead.mul(2).div(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(viewportSize.y)),wide=max(1.1,point.mul(1.15)).toVar()
          eye.xy.addAssign(positionGeometry.xy.mul(wide))
          const pick=int(floor(roll(7).mul(salts.length*.999))),colour=vec3(0).toVar()
          salts.forEach(([r,g,b],i)=>If(pick.equal(int(i)),()=>{colour.assign(vec3(r,g,b))}))
          // The air takes blue first, and each star here stands for ten.
          light.assign(mix(vec3(1,.93,.82),colour,smoothstep(0,.25,age)).mul(bright).mul(float(1.1).div(wide).pow(1.1)).mul(exp(vec3(-1/12000,-1/9000,-1/6500).mul(far))).mul(u.gain).mul(select(big,2.6,1.9)))
          eye.mulAssign(min(1,edge().div(far)))
          out.assign(cameraProjectionMatrix.mul(vec4(eye,1)))
        })
      })
    })
    return out
  })()
  mat.fragmentNode=Fn(()=>{
    const r=across.dot(across)
    return vec4(light.mul(exp(r.mul(-4))).mul(clamp(float(1).sub(r).mul(3),0,1)),0)
  })()
  const mesh=new T.Mesh(g,mat)
  mesh.name='Rockets of the far town'
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  mesh.renderOrder=9600
  const chosen=new T.Vector2(Infinity,Infinity)
  let work:Generator<void,void,void>|undefined
  /** A few rows of the town at a time, so that no picture waits for it. */
  function* choose(x:number,z:number){
    const step=170,found:number[]=[]
    let sum=0
    for(let a=Math.floor((x-TO)/step);a<=(x+TO)/step;a++){
      for(let b=Math.floor((z-TO)/step);b<=(z+TO)/step;b++){
        const u=(a+.5)*step,v=(b+.5)*step,away=Math.hypot(u-x,v-z)
        if(away<reach||away>TO)continue
        const homes=ground.homes(u,v)??.25
        if(homes<.14||ground.water(u,v))continue
        // They stand no closer in the picture far away than near.
        const weight=homes**1.6*reach/away
        found.push(u,v,weight,drift(a*.731+.5,b*.917+.5))
        sum+=weight
      }
      yield
    }
    let n=0
    for(let i=0;i<found.length&&n<places;i+=4){
      const seed=(found[i+3]*7919)%1
      if(seed<found[i+2]/sum*places)values.set([found[i],height(found[i],found[i+1]),found[i+1],(seed*104729)%1],4*n++)
    }
    sites.needsUpdate=true
    g.instanceCount=n*stars
  }
  return {
    mesh,
    update(eye:{x:number;z:number}){
      if(Math.hypot(eye.x-chosen.x,eye.z-chosen.y)>MOVED){
        chosen.set(eye.x,eye.z)
        work=choose(eye.x,eye.z)
        // The first time there is nothing to keep meanwhile.
        if(!g.instanceCount)while(!work.next().done);
      }
      for(let i=0;i<3&&work;i++)if(work.next().done)work=undefined
    },
    dispose(){sites.dispose();g.dispose();mat.dispose()},
  }
}
