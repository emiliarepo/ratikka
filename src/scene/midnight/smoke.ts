import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,Loop,attribute,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,exp,float,length,max,min,mix,positionGeometry,sin,smoothstep,texture,uniformArray,varyingProperty,vec2,vec3,vec4,renderGroup} from 'three/tsl'
import {number,pair} from '../../render/gpu/nodes.js'
import type {Level} from '../../render/levels.js'
import {edge} from './fire.js'
import {shining} from './glow.js'
import {SALTS,type Rocket} from './plan.js'

type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Clouds that hang in the air at once, and bursts that light them. */
const CLOUDS={deep:240,full:64,compact:16} as const,LIGHTS=6
/** Seconds for which a cloud can be seen, and metres within which one is worth keeping. */
const LASTS=95,NEAR=1500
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

/** The smoke stays where a rocket burst, goes with the wind, spreads, and is lit by whatever bursts next. */
export function createSmoke({deep,compact}:Pick<Level,'deep'|'compact'>,height:(x:number,z:number)=>number){
  const count=deep?CLOUDS.deep:compact?CLOUDS.compact:CLOUDS.full
  const place=new T.InstancedBufferAttribute(new Float32Array(count*4),4),form=new T.InstancedBufferAttribute(new Float32Array(count*4),4)
  const g=new T.InstancedBufferGeometry(),map=lumps()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  g.setAttribute('place',place)
  g.setAttribute('form',form)
  g.instanceCount=count
  const spots=Array.from({length:LIGHTS},()=>new T.Vector4()),tints=Array.from({length:LIGHTS},()=>new T.Vector4())
  const list=(values:T.Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):V4}
  const where=list(spots),what=list(tints),u={t:number(),share:number(1),wind:pair(),air:{r:number(),g:number(),b:number()}}
  const lit=varyingProperty('vec3','smokeLit'),thick=varyingProperty('float','smokeThick'),spot=varyingProperty('vec2','smokeSpot'),own=varyingProperty('float','smokeOwn')
  const mat=new NodeMaterial()
  Object.assign(mat,{name:'Smoke of rockets',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  mat.vertexNode=Fn(()=>{
    const p=attribute<'vec4'>('place','vec4'),f=attribute<'vec4'>('form','vec4'),age=u.t.sub(p.w).toVar(),out=vec4(0,0,2,-1).toVar()
    lit.assign(vec3(0));thick.assign(0);spot.assign(positionGeometry.xy);own.assign(f.y)
    If(f.x.greaterThan(0).and(age.greaterThan(0)).and(age.lessThan(LASTS)),()=>{
      const at=p.xyz.add(vec3(u.wind.x.mul(age),age.mul(-.12),u.wind.y.mul(age))).toVar()
      const wide=f.x.mul(mix(.42,1.15,float(1).sub(exp(age.div(-9))))).add(age.mul(.55)).toVar()
      const eye=cameraViewMatrix.mul(vec4(at,1)).xyz.toVar(),far=length(eye).toVar()
      // Smoke spreads, so the same grains cover less.
      thick.assign(smoothstep(.2,2.6,age).mul(smoothstep(LASTS,LASTS*.5,age)).mul(min(1,f.x.div(wide).pow(1.3))).mul(f.z).mul(u.share).mul(smoothstep(wide.mul(.5),wide.mul(1.6),far)))
      If(thick.greaterThan(.004).and(eye.z.lessThan(wide)),()=>{
        const c=cos(f.y.mul(40)),s=sin(f.y.mul(40)),q=positionGeometry.xy,corner=vec2(q.x.mul(c).sub(q.y.mul(s)),q.x.mul(s).add(q.y.mul(c)))
        const tip=at.add(cameraViewMatrix.transpose().mul(vec4(corner,0,0)).xyz.mul(wide.mul(.7))).toVar(),sum=vec3(u.air.r,u.air.g,u.air.b).toVar()
        Loop(LIGHTS,({i})=>{
          const from=where.element(i),light=what.element(i),d=length(from.xyz.sub(tip)),r=max(from.w,1)
          sum.addAssign(light.rgb.div(d.div(r).pow(2).mul(5).add(1)))
        })
        lit.assign(sum.mul(exp(far.div(-6000))))
        eye.xy.addAssign(corner.mul(wide))
        eye.mulAssign(min(1,edge().div(far)))
        out.assign(cameraProjectionMatrix.mul(vec4(eye,1)))
      })
    })
    return out
  })()
  mat.fragmentNode=Fn(()=>{
    const r=length(spot).toVar(),uv=vec2(spot.x.mul(.16),spot.y.mul(.34)).add(vec2(own.mul(7.3),own.mul(3.1)))
    const a=texture(map,uv).toVar(),b=texture(map,uv.mul(2.3).add(a.xy.mul(.16))).toVar(),lump=a.r.mul(.6).add(b.g.mul(.4)).toVar()
    const body=smoothstep(1,.15,r.add(lump.sub(.5).mul(2.4))).mul(smoothstep(1,.8,r)).toVar(),cover=clamp(body.mul(thick).mul(smoothstep(.3,.75,lump).mul(1.2).add(.12)),0,.9)
    return vec4((lit as V3).mul(cover).mul(mix(.55,1.35,b.b)),cover)
  })()
  const mesh=new T.Mesh(g,mat)
  mesh.name='Smoke of rockets'
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  // The stars shine through it.
  mesh.renderOrder=9550
  let next=0,filled=NaN
  const seen=new Set<number>()
  return {
    mesh,
    update(flying:readonly (Rocket|undefined)[],t:number,eye:{x:number;y:number;z:number},wind:{x:number;z:number},air:{r:number;g:number;b:number},share:number){
      u.share.value=share
      if(!(t>=filled)||t-filled>20){form.array.fill(0);form.needsUpdate=true;seen.clear()}
      filled=t
      u.t.value=t
      u.wind.value.set(wind.x,wind.z)
      u.air.r.value=air.r;u.air.g.value=air.g;u.air.b.value=air.b
      const bright:{r:Rocket;y:number;now:number;got:number}[]=[]
      for(const r of flying){
        if(!r||t<r.burst)continue
        const x=r.x+r.dx,z=r.z+r.dz,away=Math.hypot(x-eye.x,z-eye.z)
        if(away>NEAR*2)continue
        const y=height(r.x,r.z)+r.up,now=shining(r,t)
        if(now>.02)bright.push({r,y,now,got:now*r.size/(away+80)})
        if(away>NEAR||seen.has(r.id)||r.kind==='comet')continue
        seen.add(r.id)
        // Small ones far away leave too little to see.
        if(r.size/(away+30)<.022)continue
        place.setXYZW(next,x,y,z,r.burst)
        form.setXYZW(next,r.size*.42,r.seed,r.kind==='willow'?.36:.25,0)
        place.needsUpdate=form.needsUpdate=true
        next=(next+1)%count
      }
      if(seen.size>4000)seen.clear()
      bright.sort((a,b)=>b.got-a.got)
      for(let i=0;i<LIGHTS;i++){
        const one=bright[i]
        if(!one){tints[i].set(0,0,0,0);continue}
        const {r,y,now}=one,[a,b,c]=SALTS[r.salt]
        spots[i].set(r.x+r.dx,y-2*(t-r.burst)**2*.5,r.z+r.dz,r.size*.75)
        tints[i].set((a*1.5+.1)*now,(b*1.5+.08)*now,(c*1.5+.06)*now,0)
      }
    },
    dispose(){g.dispose();mat.dispose();map.dispose()},
  }
}
