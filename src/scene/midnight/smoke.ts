import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,Loop,attribute,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,exp,float,length,max,min,mix,normalize,positionGeometry,select,smoothstep,texture,uniformArray,varyingProperty,vec2,vec3,vec4,renderGroup} from 'three/tsl'
import {random} from '../../core/random.js'
import {number,pair} from '../../render/gpu/nodes.js'
import type {Level} from '../../render/levels.js'
import {edge} from './fire.js'
import {SALTS,fullness,type Ground,type Rocket} from './plan.js'
import type {Firelight} from './swell.js'

type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** What bursts leave that hangs in the air at once, the veils over the town, and bursts that light them. */
const CLOUDS={deep:[300,110],full:[64,24],compact:[16,8]} as const,LIGHTS=6
/** Seconds for which the smoke of a burst can be seen, and metres within which it is worth keeping. */
const LASTS=19,NEAR=3200
/** How many scraps of smoke a large burst leaves. */
const SCRAPS=9
/** The same for a veil, which many rockets have made together. */
const HANGS=210,TOWN=5200
/** When a veil is born, in seconds after midnight. The wall of the first minute makes many at once. */
const DENSE=60,FIRST=4,QUICK=.45
const bornAt=(n:number,every:number)=>n<0?FIRST+n*every:n<DENSE?FIRST+n*QUICK:FIRST+DENSE*QUICK+(n-DENSE)*every
/** Metres by which the wind draws smoke out in a second, as it blows faster above than below. */
const SHEAR=7
/** The picture of a cloud: soft lumps, made once. */
function lumps(){
  const size=128,data=new Uint8Array(size*size*4)
  const cell=(x:number,y:number,n:number,k:number)=>{const h=Math.imul(((x%n+n)%n)*374761393+((y%n+n)%n)*668265263+k*974634777,1274126177);return ((h^h>>>16)>>>0)/4294967296}
  const at=(x:number,y:number,n:number,k:number)=>{
    const u=x*n,v=y*n,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,p=a*a*(3-2*a),q=b*b*(3-2*b)
    return (cell(i,j,n,k)*(1-p)+cell(i+1,j,n,k)*p)*(1-q)+(cell(i,j+1,n,k)*(1-p)+cell(i+1,j+1,n,k)*p)*q
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)for(let c=0;c<4;c++){
    let sum=0
    for(let o=0;o<4;o++)sum+=at(x/size,y/size,4<<o,c*7+o)/2**(o+1)
    data[(y*size+x)*4+c]=sum/.9375*255
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

/** The smoke stays where a rocket burst, goes with the wind, is drawn out to a long thin veil, and is lit by whatever bursts next. Over
 * the houses, where thousands go up, the veils of all of them lie on top of each other. */
export function createSmoke({deep,compact}:Pick<Level,'deep'|'compact'>,ground:Ground,height:(x:number,z:number)=>number){
  const [puffs,veils]=deep?CLOUDS.deep:compact?CLOUDS.compact:CLOUDS.full,count=puffs+veils
  const place=new T.InstancedBufferAttribute(new Float32Array(count*4),4),form=new T.InstancedBufferAttribute(new Float32Array(count*4),4)
  const g=new T.InstancedBufferGeometry(),map=lumps()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  g.setAttribute('place',place)
  g.setAttribute('form',form)
  g.instanceCount=count
  const spots=Array.from({length:LIGHTS},()=>new T.Vector4()),tints=Array.from({length:LIGHTS},()=>new T.Vector4())
  const list=(values:T.Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):V4}
  const where=list(spots),what=list(tints),u={t:number(),share:number(1),busy:number(),wind:pair(),air:{r:number(),g:number(),b:number()}}
  const lit=varyingProperty('vec3','smokeLit'),thick=varyingProperty('float','smokeThick'),spot=varyingProperty('vec2','smokeSpot'),own=varyingProperty('float','smokeOwn'),stretch=varyingProperty('float','smokeStretch')
  const mat=new NodeMaterial()
  Object.assign(mat,{name:'Smoke of rockets',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  mat.vertexNode=Fn(()=>{
    const p=attribute<'vec4'>('place','vec4'),f=attribute<'vec4'>('form','vec4'),age=u.t.sub(p.w).toVar(),out=vec4(0,0,2,-1).toVar()
    lit.assign(vec3(0));thick.assign(0);spot.assign(positionGeometry.xy);own.assign(f.y);stretch.assign(1)
    const life=f.w
    If(f.x.greaterThan(0).and(age.greaterThan(0)).and(age.lessThan(life)),()=>{
      const at=p.xyz.add(vec3(u.wind.x.mul(age),age.mul(-.1),u.wind.y.mul(age))).toVar()
      // At first it is round. Then the wind draws it out, and it grows no thicker by that.
      const wide=f.x.mul(mix(.5,.72,float(1).sub(exp(age.div(-7))))).toVar(),flow=normalize(vec3(u.wind.x,0,u.wind.y).add(vec3(.0009,0,-.0004))).toVar()
      const long=age.mul(SHEAR).add(select(life.greaterThan(LASTS+1),wide.mul(3.4),0)).toVar()
      const eye=cameraViewMatrix.mul(vec4(at,1)).xyz.toVar(),far=length(eye).toVar()
      thick.assign(smoothstep(.6,select(life.greaterThan(LASTS+1),6,3.5),age).mul(smoothstep(life,life.mul(.45),age)).mul(wide.div(wide.add(long.mul(.55))).pow(.36)).mul(f.z).mul(u.share).mul(smoothstep(wide.mul(.5),wide.mul(1.6),far)))
      If(thick.greaterThan(.004).and(eye.z.lessThan(wide)),()=>{
        // Seen from the side it is a band, and along the wind only its round end.
        // It never blows quite straight, so there is always some width to see.
        const over=cameraViewMatrix.mul(vec4(flow,0)).xyz.toVar()
        over.x.assign(select(over.x.lessThan(0),min(over.x,-.5),max(over.x,.5)))
        const flat=length(over.xy).toVar(),along=over.xy.add(vec2(.0001,0)).div(flat.add(.0001)).toVar(),q=positionGeometry.xy
        const reach=wide.add(long.mul(flat)).toVar(),corner=along.mul(q.x.mul(reach)).add(vec2(along.y.negate(),along.x).mul(q.y.mul(wide))).toVar()
        const tip=at.add(cameraViewMatrix.transpose().mul(vec4(corner,0,0)).xyz.mul(.7)).toVar(),sum=vec3(u.air.r,u.air.g,u.air.b).toVar()
        Loop(LIGHTS,({i})=>{
          const from=where.element(i),light=what.element(i),d=length(from.xyz.sub(tip)),r=max(from.w,1)
          sum.addAssign(light.rgb.div(d.div(r).pow(2).mul(3).add(1)))
        })
        // What burns behind a veil over the town is too small to name. Its colours come and go slowly.
        const own=(k:number)=>{const w=cos(u.t.mul(1.9-k*.37).add(f.y.mul(61+k*37))).mul(.5).add(.5);return w.mul(w)}
        sum.addAssign(vec3(own(0).mul(.55).add(.36),own(1).mul(.42).add(.22),own(2).mul(.5).add(.24)).mul(select(life.greaterThan(LASTS+1),u.busy.mul(2),0)))
        // However near the fire, thin smoke never shines like a lamp.
        const most=max(sum.r,max(sum.g,sum.b)).toVar()
        lit.assign(sum.div(most.mul(.75).add(1)).mul(exp(far.div(-7000))))
        stretch.assign(reach.div(wide))
        eye.xy.addAssign(corner)
        eye.mulAssign(min(1,edge().div(far)))
        out.assign(cameraProjectionMatrix.mul(vec4(eye,1)))
      })
    })
    return out
  })()
  mat.fragmentNode=Fn(()=>{
    const r=length(spot).toVar(),uv=vec2(spot.x.mul(min(stretch,7).mul(.085)),spot.y.mul(.2)).add(vec2(own.mul(7.3),own.mul(3.1)))
    const a=texture(map,uv).toVar(),b=texture(map,uv.mul(2.3).add(a.xy.mul(.16))).toVar(),lump=a.r.mul(.6).add(b.g.mul(.4)).toVar()
    const body=smoothstep(1,.15,r.add(lump.sub(.5).mul(4.2))).mul(smoothstep(1,.55,r)).toVar(),cover=clamp(body.mul(thick).mul(smoothstep(.3,.75,lump).mul(1.2).add(.12)),0,.9)
    return vec4((lit as V3).mul(cover).mul(mix(.55,1.35,b.b)),cover)
  })()
  const mesh=new T.Mesh(g,mat)
  mesh.name='Smoke of rockets'
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  // The stars shine through it.
  mesh.renderOrder=9550
  let next=0,filled=NaN,born=0
  const seen=new Set<number>(),every=HANGS/veils
  /** One more veil over a quarter where people live, or over the water beside it. The more of them, the more smoke. */
  function veil(n:number,eye:{x:number;z:number}){
    const roll=random(Math.imul(n+1,0x9e3779b1)),slot=puffs+(n%veils+veils)%veils,since=bornAt(n,every),full=fullness(since)
    let x=0,z=0,homes=0
    for(let k=0;k<8;k++){
      const way=roll()*Math.PI*2,far=700+(TOWN-700)*roll()**.8
      x=eye.x+Math.cos(way)*far;z=eye.z+Math.sin(way)*far;homes=ground.homes(x,z)??0
      if(roll()<homes*1.4)break
      homes=0
    }
    place.setXYZW(slot,x,height(x,z)+45+roll()*150,z,since)
    form.setXYZW(slot,homes&&full>.04?55+roll()*70:0,roll(),(.36+.22*homes)*Math.min(1,full*1.5),Math.min(HANGS,bornAt(n+veils,every)-since))
    place.needsUpdate=form.needsUpdate=true
  }
  return {
    mesh,
    update(flying:readonly (Rocket|undefined)[],{strongest,share:gain}:Firelight,t:number,eye:{x:number;y:number;z:number},wind:{x:number;z:number},air:{r:number;g:number;b:number},share:number){
      u.share.value=share
      if(!(t>=filled)||t-filled>20){form.array.fill(0);form.needsUpdate=true;seen.clear();born=Math.floor((t-FIRST-HANGS)/every)}
      // It is there already for whoever comes later.
      for(;bornAt(born,every)<=t;born++)veil(born,eye)
      filled=t
      u.busy.value=Math.min(1,fullness(t)*1.4)
      u.t.value=t
      u.wind.value.set(wind.x,wind.z)
      u.air.r.value=air.r;u.air.g.value=air.g;u.air.b.value=air.b
      for(const r of flying){
        if(!r||t<r.burst)continue
        const x=r.x+r.dx,z=r.z+r.dz,away=Math.hypot(x-eye.x,z-eye.z)
        if(away>NEAR||seen.has(r.id)||r.kind==='comet')continue
        seen.add(r.id)
        // Small ones far away leave too little to see.
        if(r.size/(away+30)<.032)continue
        // A large one leaves torn scraps where its sparks went out, and a small one a single puff.
        const large=r.size/(away+30)>.09,scraps=large?SCRAPS:1,roll=random(r.id),y=height(r.x,r.z)+r.up
        for(let n=0;n<scraps;n++){
          const way=(n+roll())/scraps*Math.PI*2,up=roll()*1.5-.85,flat=Math.sqrt(1-up*up),far=large?r.size*(.2+.24*roll()):0
          place.setXYZW(next,x+Math.cos(way)*flat*far,y+up*far-(large?6:0),z+Math.sin(way)*flat*far,r.burst+(large?roll()*1.4:0))
          form.setXYZW(next,r.kind==='salute'?11:r.size*(large?.09+.1*roll():.3),roll(),r.kind==='salute'?.5:.34,LASTS*(.6+.4*roll()))
          next=(next+1)%puffs
        }
        place.needsUpdate=form.needsUpdate=true
      }
      if(seen.size>4000)seen.clear()
      for(let i=0;i<LIGHTS;i++){
        const one=strongest[i]
        if(!one){tints[i].set(0,0,0,0);continue}
        const {r,y}=one,now=one.now*gain,[a,b,c]=SALTS[r.salt]
        spots[i].set(r.x+r.dx,y-2*(t-r.burst)**2*.5,r.z+r.dz,r.size*.75)
        tints[i].set((a*3.6+.25)*now,(b*3.6+.21)*now,(c*3.6+.17)*now,0)
      }
    },
    dispose(){g.dispose();mat.dispose();map.dispose()},
  }
}
