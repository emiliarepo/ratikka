import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,attribute,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,dot,exp,float,floor,fract,fwidth,length,max,mix,positionGeometry,select,sin,smoothstep,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {smooth} from '../../core/route.js'
import type {Sky} from '../../render/weather.js'
import {particles} from '../../life/winter/puffs.js'

type F=Node<'float'>
const kinds=['leaf','paper','dust'] as const
const COUNT=2600
/** Metres around the eye in which it flies, and how many a second there are of each kind in the first gust. */
const REACH=42,LEAVES=290,PAPERS=3,DUST=90
/** Metres above the street at which the middle of a cloud of dust starts. */
const LOW=.7
/** Metres a second that a gust carries them. */
const CARRIES=8.5

/** What the first gust picks up from a dry street: leaves, a few papers, and the dust of the summer. */
export function createLitter(scene:T.Scene,sky:Sky,share:number,ground:{height(x:number,z:number):number|undefined}){
  const pool=particles('Puuska',kinds,Math.round(COUNT*share),({tm})=>{
    const at=varyingProperty('vec2','litterAt'),own=varyingProperty('float','litterOwn'),alpha=varyingProperty('float','litterAlpha'),kind=varyingProperty('float','litterKind'),face=varyingProperty('float','litterFace'),above=varyingProperty('float','litterAbove')
    const mat=new NodeMaterial(),one=float(1)
    Object.assign(mat,{name:'Litter',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true})
    mat.vertexNode=Fn(()=>{
      const born=attribute<'vec4'>('born','vec4'),motion=attribute<'vec4'>('motion','vec4'),look=attribute<'vec4'>('look','vec4')
      const age=tm.sub(born.w).toVar(),life=motion.w,f=clamp(age.div(max(life,.001)),0,1).toVar(),out=vec4(2,2,2,1).toVar()
      If(age.greaterThanEqual(0).and(age.lessThan(life)),()=>{
        kind.assign(look.z)
        own.assign(fract(born.x.mul(7.31).add(born.z.mul(3.17)).add(born.w.mul(5.3))))
        at.assign(positionGeometry.xy.mul(2))
        const dusty=kind.greaterThan(1.5),turn=own.mul(6.28).toVar(),p=born.xyz.add(motion.xyz.mul(age)).toVar(),size=mix(look.x,look.y,f.sqrt()).toVar(),view=vec4(0).toVar()
        alpha.assign(look.w.mul(smoothstep(0,.12,f)).mul(smoothstep(1,select(dusty,.3,.85),f)))
        face.assign(1)
        above.assign(1)
        If(dusty,()=>{
          view.assign(cameraViewMatrix.mul(vec4(p,1)))
          // Wider than high, as it runs along the ground.
          view.xy.addAssign(positionGeometry.xy.mul(vec2(1.7,.8)).mul(size))
          // It thins out towards the street, which would cut it along a line.
          above.assign(motion.y.mul(age).add(positionGeometry.y.mul(size).mul(.8)).add(LOW))
        }).Else(()=>{
          // It leaps, rolls over and hurries in every eddy.
          p.xz.addAssign(vec2(sin(age.mul(3.1).add(turn)),cos(age.mul(2.3).add(turn.mul(2)))).mul(.7).mul(min1(age)))
          p.y.addAssign(sin(age.mul(2.2).add(turn)).abs().mul(own.mul(1.5).add(.25)).mul(min1(age)))
          const spin=turn.add(age.mul(own.mul(5).add(5))).toVar(),tilt=age.mul(own.mul(4).add(6)).add(turn).toVar()
          const along=vec3(cos(spin),sin(tilt).mul(.5),sin(spin)),side=vec3(sin(spin).negate().mul(cos(tilt)),sin(tilt),cos(spin).mul(cos(tilt)))
          face.assign(cos(tilt).abs().mul(.55).add(.55))
          view.assign(cameraViewMatrix.mul(vec4(p.add(along.mul(positionGeometry.x).add(side.mul(positionGeometry.y)).mul(size)),1)))
        })
        // Dust is gone before it reaches the eye. A cloud that fills the view and leaves it at once would be a flash.
        alpha.mulAssign(smoothstep(select(dusty,5,.25),select(dusty,17,.9),length(view.xyz)))
        out.assign(cameraProjectionMatrix.mul(view))
      })
      return out
    })()
    const hash=(p:Node<'vec2'>)=>fract(sin(dot(p,vec2(41.3,289.1))).mul(4758.5))
    mat.fragmentNode=Fn(()=>{
      const out=vec4(0).toVar(),light=dot(sky.u.open,vec3(.21,.72,.07)).add(dot(sky.u.shaded,vec3(.21,.72,.07))).mul(.62).toVar()
      If(kind.greaterThan(1.5),()=>{
        const p=at.mul(1.6).add(own.mul(37)).toVar(),i=floor(p).toVar(),f=smoothstep(0,1,fract(p)).toVar()
        const torn=mix(mix(hash(i),hash(i.add(vec2(1,0))),f.x),mix(hash(i.add(vec2(0,1))),hash(i.add(vec2(1,1))),f.x),f.y),body=max(0,one.sub(dot(at,at)))
        out.assign(vec4(vec3(.62,.55,.45).mul(light),alpha.mul(body.mul(body)).mul(smoothstep(0,.9,above)).mul(smoothstep(.1,.9,torn))))
      }).Else(()=>{
        const leaf=kind.lessThan(.5),edge=select(leaf,at.y.abs().sub(one.sub(at.x.mul(at.x)).mul(.6)),max(at.x.abs(),at.y.abs()).sub(.97)),soft=fwidth(edge)
        const green=mix(vec3(.13,.20,.045),vec3(.34,.33,.09),own.mul(own))
        out.assign(vec4(select(leaf,green,vec3(.78,.77,.73)).mul(face).mul(light),alpha.mul(smoothstep(soft,0,edge))))
      })
      return out
    })()
    return mat
  })
  scene.add(pool.mesh)
  const min1=(age:F)=>age.mul(1.5).min(1)
  return {
    /** `wind` is the wind at the eye, and `dry` how far the street is still dry. */
    update(clock:number,dt:number,night:number,eye:T.Vector3,forward:T.Vector3,wind:{x:number;z:number;strength:number},dry:number){
      const power=smooth((wind.strength-.75)/.6)*dry
      if(dt>0&&dt<.5&&power>.02){
        const times=(rate:number)=>Math.floor(rate*share*power*dt+Math.random())
        const start=(kind:typeof kinds[number],low:number,high:number,pace:number,life:number,from:number,to:number,alpha:number)=>{
          // Most of it before the eye, and from where the wind comes.
          const a=Math.random()*2*Math.PI,r=REACH*Math.sqrt(Math.random()),ahead=REACH*.55
          const x=eye.x+forward.x*ahead+Math.cos(a)*r-wind.x*pace*life*.4,z=eye.z+forward.z*ahead+Math.sin(a)*r-wind.z*pace*life*.4,y=ground.height(x,z)
          if(y===undefined)return
          pool.add(kind,clock-dt*Math.random(),x,y+low+(high-low)*Math.random()**2,z,wind.x*pace,.05+.35*Math.random(),wind.z*pace,life,from,to,alpha)
        }
        const pace=CARRIES*wind.strength
        for(let n=times(LEAVES);n>0;n--)start('leaf',.05,3.4,pace*(.5+.6*Math.random()),2.2+2*Math.random(),.06+.06*Math.random(),.1,1)
        for(let n=times(PAPERS);n>0;n--)start('paper',.1,2.5,pace*(.5+.5*Math.random()),3+2*Math.random(),.12,.15,1)
        for(let n=times(DUST);n>0;n--)start('dust',LOW,LOW,pace*(.6+.4*Math.random()),1.6+1.4*Math.random(),1.4,5+3*Math.random(),.26)
      }
      pool.update(clock,night)
    },
    clear(){pool.clear()},
    dispose(){pool.dispose()},
  }
}
