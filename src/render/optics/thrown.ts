import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Discard,Fn,If,abs,attribute,cos,dot,exp,float,floor,fract,ivec2,length,log2,max,min,mix,normalize,positionGeometry,select,sin,smoothstep,step,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {four,number,triple} from '../gpu/nodes.js'
import {Pass,passPicture,pictureNode,place} from '../gpu/passes.js'
import {planted} from '../rainlight/met.js'
import {sunReaches} from '../rainlight/shaders.js'
import type {SkyUniforms} from '../weather.js'
import {inOwnCar,type CinemaUniforms} from './cinema.js'
import {cityTree} from './rays.js'
import type {Space} from './space.js'
import type {OpticsUniforms} from './steps.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** A window of a house: where it hangs, which way it looks, and a number of its own. */
export interface Hung {readonly part:string;readonly matrix:T.Matrix4;readonly middle:T.Vector3;readonly size:readonly [w:number,h:number];readonly bay:readonly number[]}

/** Ways that fronts look which throw sun at the same time, texels to a side of the map of each, and metres from its middle to its rim. */
const WAYS=2,TEXELS=1024,HALF=64
const TEXEL=2*HALF/TEXELS
/** Panes in one map, and how much wider than a pane each ring around it is. Between two windows a place asks the nearest where its light would land. The
 * widest are drawn first, so the nearest pane has the last word. */
const MOST=2000,RINGS=[1.9,1.65,1.4,1.2,1.08,1]
/** Depth is kept above zero, and below it on the rim. */
const LIFTED=40
/** Metres that the eye goes before the maps are drawn anew, and how far the sun turns. After `OLD` pictures they are too, as houses and their windows
 * also arrive while the game stands still. */
/** The maps move in steps of so many texels, or their smaller copies would jump. */
const STEP=16
/** The most light that a place gets from all panes together, as a share of the sun. */
const MOST_LIGHT=.35
const MOVED=6,TURNED=.0015,OLD=60,JUMP=40,JUMPED=.1
/** Fronts count as one as long as they look the same way within this cosine. */
const ALIKE=Math.cos(4*Math.PI/180)

/** What a front throws back of the sun that shines on it: four surfaces of glass. */
const thrownShare=(facing:number)=>{const s=.043+.957*(1-facing)**5;return 4*s/(1+3*s)}
/** Metres of soft edge that the light of a pane has after `far` metres. The sun is a disc of half a degree, and no glass is flat: dirt, waves and its
 * two sheets spread the light more, the further it goes. */
const DISC=.0093,LOOSE=.0018
export const softAfter=(far:number)=>far*DISC+far*far*LOOSE
/** Between so many metres the patch of a pane melts into the light of all panes of its front. */
export const MELTS=[1.5,4] as const
/** What a high sun and a low one make of a front. `clear` is the share of panes that are flat and clean and keep a patch for longer, until it is gone
 * between `from` and `to` metres. `astray` is how many metres aside the panes throw for each metre on the way, and `clean` what dirt leaves. By day a
 * road shows hardly any patch. The last low sun lights the house opposite with soft ones. */
export const HIGH={clear:.03,from:6,to:20,astray:.08,clean:.75},LOW={clear:.3,from:14,to:45,astray:.06,clean:1}
/** How low the sun is, from 0 to 1, by its height as a sine. */
export const lowness=(up:number)=>1-T.MathUtils.smoothstep(up,.22,.47)
/** A number from 0 to 1 out of three. */
const dice=(a:number,b:number,c:number)=>{const s=Math.sin(a*12.9898+b*78.233+c*37.719)*43758.5453;return s-Math.floor(s)}

/** The ways in which the fronts around `eye` throw the sun, those that light the most first. The way of light is the sun's, mirrored in the front. */
export function frontsInSun(panes:Iterable<Hung>,eye:T.Vector3,sun:T.Vector3,reach=110){
  const fronts:{x:number;z:number;weight:number;panes:Hung[]}[]=[]
  for(const pane of panes){
    if(!/^(window|bay)/.test(pane.part))continue
    const {elements:m}=pane.matrix,long=Math.hypot(m[8],m[10]),x=m[8]/long,z=m[10]/long,facing=x*sun.x+z*sun.z,far=pane.middle.distanceTo(eye)
    if(facing<.08||far>reach)continue
    let own=fronts.find(front=>front.x*x+front.z*z>ALIKE)
    if(!own)fronts.push(own={x,z,weight:0,panes:[]})
    own.panes.push(pane)
    own.weight+=pane.size[0]*pane.size[1]*facing*thrownShare(facing)/(1+(far/30)**2)
  }
  return fronts.sort((a,b)=>b.weight-a.weight)
}

/** Low sun meets the windows of a street, and they throw it back onto the shaded side and the paving, as patches in the shape of their panes. For
 * each way that fronts look, a map holds the panes in the sun as seen along the light they throw. A place looks the same way into that map: if a pane
 * hangs there and nothing stands between, it is lit. No two panes hang alike, so the patches lie scattered, and a swollen pane draws its light together.
 * The light of a pane spreads on its way, and all of it stays the same. Close to the wall a pane has a patch, and some 15 m on those of a front melt into
 * one faint cloud. That is the picture of the panes, blurred over as many metres as the way asks for. */
export function createThrown(display:Display,space:Space,sky:SkyUniforms,u:OpticsUniforms,cinema:CinemaUniforms,panes:()=>Iterable<Hung>){
  const map=passPicture({minFilter:T.NearestFilter,magFilter:T.NearestFilter}),ways=Array.from({length:WAYS},()=>({
    /** The way from a place to the pane that lights it, and two sides across it. */
    d:triple(0,1,0),a:triple(1),b:triple(0,0,1),origin:triple(),share:number(),front:undefined as {x:number;z:number}|undefined,lit:false,
    /** How far aside a pane throws, in its map, for each metre from its middle and each unit that it is swollen: a matrix, row by row. */
    bends:four()}))
  map.texture.name='Panes in the sun'
  const geometry=new T.InstancedBufferGeometry(),at=(size:number)=>new T.InstancedBufferAttribute(new Float32Array(MOST*RINGS.length*WAYS*size),size).setUsage(T.DynamicDrawUsage)
  const lanes={hung:at(4),looks:at(4),bent:at(4)},plane=new T.PlaneGeometry(2,2)
  geometry.setAttribute('position',plane.getAttribute('position'))
  geometry.setIndex(plane.getIndex())
  for(const [name,lane] of Object.entries(lanes))geometry.setAttribute(name,lane)
  geometry.instanceCount=0
  const material=new NodeMaterial(),scene=new T.Scene(),camera=new T.OrthographicCamera(),sun=triple(0,1,0),low=number(),by=(name:keyof typeof HIGH)=>mix(HIGH[name],LOW[name],low)
  {
    const hung=attribute<'vec4'>('hung','vec4'),looks=attribute<'vec4'>('looks','vec4'),bent=attribute<'vec4'>('bent','vec4')
    // `looks` holds the way of the front, half the height, and the number of the map, and `bent` how wide the ring is.
    const rim=bent.w.greaterThan(1.001),way=looks.w,n=vec3(looks.x,0,looks.y),side=vec3(looks.y,0,looks.x.negate()),spread=bent.w
    const across=positionGeometry.xy.mul(spread) as unknown as V2,q=hung.xyz.add(side.mul(across.x.mul(hung.w))).add(vec3(0,across.y.mul(looks.z),0)).toVar()
    const one=(name:'d'|'a'|'b'|'origin')=>select(way.lessThan(.5),ways[0][name],ways[1][name]) as unknown as V3
    const off=q.sub(one('origin')).toVar(),x=dot(off,one('a')).div(HALF),y=dot(off,one('b')).div(HALF)
    material.vertexNode=vec4(x.add(way.mul(2).sub(1)).div(WAYS),y,.5,1)
    const vAt=varying(across.mul(vec2(hung.w,looks.z))),vQ=varying(q),vN=varying(n),vSide=varying(side),vBent=varying(bent),vRim=varying(select(rim,1,0)),vD=varying(one('d')),vA=varying(one('a')),vB=varying(one('b')),vDeep=varying(dot(off,one('d')))
    material.fragmentNode=Fn(()=>{
      const p=vQ.add(vN.mul(.2)).toVar(),lit=cityTree().strike(p,sun,float(150),float(.5)).found.lessThan(0)
      Discard(lit.not())
      const tilt=vBent.xy.add(vAt.mul(vBent.z)),m=normalize(vN.add(vSide.mul(tilt.x)).add(vec3(0,tilt.y,0))).toVar()
      // How much further to the side its light goes for each metre, against that of a flat front, and how swollen the pane is.
      const turned=sun.sub(m.mul(dot(sun,m).mul(2))).sub(vD).toVar(),to=vec2(dot(turned,vA),dot(turned,vB)).toVar()
      const deep=vDeep.add(LIFTED)
      return vec4(to,select(vRim.greaterThan(.5),deep.negate(),deep),vBent.z)
    })()
  }
  Object.assign(material,{name:'Panes in the sun',depthTest:false,depthWrite:false,fog:false,lights:false,blending:T.NoBlending,side:T.DoubleSide})
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  scene.add(mesh)

  const held=pictureNode(map.texture),load=(t:V2,way:F)=>{
    const inside=min(t.x,t.y).greaterThanEqual(0).and(max(t.x,t.y).lessThan(TEXELS))
    return select(inside,held.load(ivec2(t.clamp(0,TEXELS-1).add(vec2(way.mul(TEXELS),0)))) as unknown as V4,vec4(0))
  }
  /** Two numbers of a pane, each from 0 to 1. No two are swollen alike. */
  const own=(pane:V4,k:number)=>fract(pane.w.mul(9176.3).add(k*.37).mul(1.7).add(.5)) as unknown as F
  // What each pane gives, by its dirt, and beside it the same times its depth. The smaller copies are the light of many panes together.
  const soft=passPicture({generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),blend=new Pass('Panes blended',Fn(()=>{
    const pane=held.load(ivec2(vec2(place.x,place.y.oneMinus()).mul(vec2(WAYS*TEXELS,TEXELS)))) as unknown as V4,there=step(.001,pane.z).mul(own(pane,0).mul(.7).add(.25))
    return vec4(there,there.mul(pane.z.max(0)),0,1)
  })()),blended=pictureNode(soft.texture)
  soft.texture.name='Panes in the sun, blended'
  /** The panes around `q`, spread over `wide` metres: what they give, and that times their depth. */
  const spreadAt=(q:V2,wide:F,way:F)=>{
    const size=max(wide.div(TEXEL*2),1).toVar(),level=min(log2(size),5).toVar(),at=texels(q).toVar(),by=size.min(32).mul(.5).toVar()
    const look=(x:number,y:number)=>(blended.sample(at.add(vec2(x,y).mul(by)).clamp(by.mul(1.5),by.mul(-1.5).add(TEXELS)).add(vec2(way.mul(TEXELS),0)).div(vec2(WAYS*TEXELS,TEXELS))).level(level) as unknown as V4).xy
    return look(-1,-1).add(look(1,-1)).add(look(-1,1)).add(look(1,1)).mul(.25)
  }
  /** Counted from the middle of its map, in texels. The rows of a picture run down. */
  const texels=(q:V2)=>vec2(q.x,q.y.negate()).div(TEXEL).add(TEXELS/2)
  const light=Fn(()=>{
    const z=space.rangeAt(place).toVar(),out=vec3(0).toVar(),eye=space.ray(place).mul(z).toVar()
    If(planted.greaterThan(.5).and(z.greaterThan(.6)).and(z.lessThan(HALF)).and(inOwnCar(eye,z,cinema).not()),()=>{
      const n=u.world.mul(vec4(space.normalAt(eye,place),0)).xyz.normalize().toVar(),p=u.world.mul(vec4(eye,1)).xyz.toVar(),best=vec4(0).toVar(),reach=float(0).toVar()
      for(const [i,way] of ways.entries())If(way.share.greaterThan(.001).and(dot(n,way.d).greaterThan(.02)),()=>{
        const off=p.sub(way.origin).toVar(),flat=vec2(dot(off,way.a),dot(off,way.b)).toVar(),deep=dot(off,way.d).toVar()
        // Coarse mipmap precheck: if no lit panes exist within 4 m around `flat`, skip the 5-step search and blur taps.
        const coarseAt=texels(flat).clamp(float(12),float(TEXELS-12)).add(vec2(float(i).mul(TEXELS),0)).div(vec2(WAYS*TEXELS,TEXELS))
        const coarse=(blended.sample(coarseAt).level(float(4)) as unknown as V4).xy.toVar()
        If(coarse.x.greaterThan(.0005),()=>{
        const q=flat.toVar(),pane=vec4(0).toVar(),far=float(0).toVar(),sure=float(0).toVar(),open=float(1).toVar()
        // Where a pane hangs whose light lands here. Each look asks the pane it finds how far aside it throws, and solves where on that very pane the
        // light would come from. It counts once the next look finds the same pane there.
        const middleOf=(t:V2)=>vec2(t.x.add(.5).sub(TEXELS/2),t.y.add(.5).sub(TEXELS/2).negate()).mul(TEXEL),turned=(q:V2,m:V4)=>vec2(dot(m.xy,q),dot(m.zw,q)),last=vec2(0).toVar(),hit=float(1).toVar()
        for(let k=0;k<5;k++)If(sure.lessThan(.5).and(hit.greaterThan(.5)),()=>{
          const t=floor(texels(q)).toVar(),found=load(t,float(i)).toVar(),middle=middleOf(t).toVar()
          if(k){
            const off=length(found.xy.sub(pane.xy).sub(turned(middle.sub(last),way.bends).mul(pane.w)))
            sure.assign(step(off.add(abs(found.w.sub(pane.w))),.0012).mul(step(.001,abs(found.z))).mul(step(.001,abs(pane.z))))
          }
          pane.assign(found)
          last.assign(middle)
          far.assign(abs(pane.z).sub(LIFTED).sub(deep))
          If(pane.z.notEqual(0).and(far.greaterThan(0)),()=>{
            const m=way.bends.mul(pane.w.mul(far)).toVar(),to=flat.add(pane.xy.mul(far)).sub(turned(middle,m)).toVar()
            const x=m.x.oneMinus(),y=m.w.oneMinus(),all=x.mul(y).sub(m.y.mul(m.z)).toVar()
            open.assign(all)
            q.assign(vec2(y.mul(to.x).add(m.y.mul(to.y)),x.mul(to.y).add(m.z.mul(to.x))).div(select(all.abs().lessThan(.08),.08,all)))
          }).Else(()=>{hit.assign(0)})
        })
        // Far from the wall a place has light from many panes, and those stand about as far away as the panes around it on the map.
        const about=spreadAt(flat,float(4),float(i)).toVar(),mean=about.y.div(about.x.max(1e-4)).sub(LIFTED).sub(deep).toVar(),much=float(0).toVar(),from=mean.toVar(),to=way.d.toVar()
        const softly=(far:F)=>far.mul(DISC).add(far.mul(far).mul(LOOSE))
        If(about.x.greaterThan(.001).and(mean.greaterThan(MELTS[0])),()=>{
          much.assign(spreadAt(flat,softly(mean).add(mean.mul(by('astray'))),float(i)).x.mul(smoothstep(...MELTS,mean)))
        })
        If(sure.greaterThan(.5).and(far.greaterThan(.4)),()=>{
          const flatly=step(own(pane,1),by('clear')),patch=smoothstep(mix(MELTS[0],by('from'),flatly),mix(MELTS[1],by('to'),flatly),far).oneMinus().toVar()
          If(patch.greaterThan(0),()=>{
            // Glass that was drawn by hand has waves. Some metres on they gather its light in curls, and bend the edges of its patch.
            const old=step(own(pane,2),.6).mul(flatly.oneMinus()).mul(min(far,10)).toVar(),turn=own(pane,3).mul(40).toVar()
            const across=sin(q.y.mul(5.3).add(turn).add(cos(q.x.mul(3.7).add(turn)).mul(1.4))).toVar(),up=cos(q.x.mul(6.1).add(sin(q.y.mul(4.1).add(turn)).mul(1.7))).toVar()
            const curls=across.add(up).mul(old).mul(.045).add(1).max(.3)
            const seen=spreadAt(q.add(vec2(across,up).mul(old).mul(.008)),softly(far),float(i)).x
            much.addAssign(seen.mul(curls).mul(patch).div(max(abs(open),.6)))
            from.assign(mix(from,far,patch))
            to.assign(normalize(way.d.add(way.a.mul(pane.x)).add(way.b.mul(pane.y))))
          })
        })
        much.mulAssign(way.share.mul(by('clean')).mul(max(0,dot(n,to))))
        If(much.greaterThan(best.w),()=>{best.assign(vec4(to,much.min(MOST_LIGHT)));reach.assign(from)})
        })
      })
      If(best.w.greaterThan(.002),()=>{
        If(cityTree().strike(p.add(n.mul(z.mul(.002).add(.06))),best.xyz,reach.mul(.93).sub(.5).max(.1),float(.5)).found.lessThan(0),()=>{
          // The picture is there already, so this is how many times as much light the place gets with the patch on it.
          // Shade before a sunny front is warm from its walls already. Counted as blue sky alone, it turned the road red.
          const sent=mix(u.groundFill,u.skyFill,n.y.mul(.5).add(.5)),even=display.surroundings?.light(p,n,sent)??sent,facing=max(0,dot(n,sun)).toVar()
          If(facing.greaterThan(.01),()=>{facing.mulAssign(sunReaches(p.add(n.mul(.1))))})
          const under=even.add(u.beam.mul(facing))
          out.assign(u.beam.mul(best.w).div(max(under,.001)).mul(smoothstep(HALF*.7,HALF*.95,z).oneMinus()).mul(exp(z.mul(z).mul(sky.haze).mul(sky.haze).negate())))
        })
      })
    })
    return vec4(out,0)
  })()
  const pass=new Pass('Sun from windows',light,T.CustomBlending)
  Object.assign(pass.material,{transparent:true,blendSrc:T.DstColorFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})

  const last=new T.Vector3(Infinity),was=new T.Vector3(),clear=new T.Color(),spot=new T.Vector3()
  let count=0,drawn=false,age=0,whole=false
  /** Write the panes of one front, the farthest along the light first, as the nearest counts. */
  function write(way:typeof ways[number],i:number,list:readonly Hung[]){
    const {d,a,b,origin,front}=way
    if(!front)return
    const along=(v:T.Vector3)=>spot.copy(v).sub(origin.value).dot(d.value),kept=list.filter(({middle})=>{
      along(middle)
      return Math.abs(spot.dot(a.value))<HALF-3&&Math.abs(spot.dot(b.value))<HALF-3&&spot.dot(d.value)>-LIFTED+2
    }).sort((x,y)=>along(y.middle)-along(x.middle))
    const leaves=kept.flatMap(pane=>{
      const [w,h]=pane.size,two=w>.85&&pane.part.startsWith('window'),half=(two?w/2:w)/2-.05
      return (two?[-w/4,w/4]:[0]).map((x,leaf)=>({pane,x,leaf,half,high:h/2-.06}))
    }).slice(-MOST)
    for(const ring of RINGS)for(const {pane,x,leaf,half,high} of leaves){
      const [column,row,seed]=pane.bay,own=(k:number)=>dice(column+leaf*.37+k*3.1,row+k*1.7,(seed??0)%977)
      const {elements:m}=pane.matrix,long=Math.hypot(m[8],m[10]),nx=m[8]/long,nz=m[10]/long
      lanes.hung.setXYZW(count,pane.middle.x+nz*x,pane.middle.y,pane.middle.z-nx*x,half)
      lanes.looks.setXYZW(count,nx,nz,high,i)
      lanes.bent.setXYZW(count,(own(1)-.5)*.036,(own(2)-.5)*.044,(own(3)-.42)*.022,ring)
      count++
    }
  }
  return {
    /** Choose the fronts and draw their panes, if the eye or the sun has moved on. */
    update(eye:T.Vector3,seconds:number,on:boolean){
      const {sunDir,sunBright}=sky,up=sunDir.value.y,power=on&&planted.value?sunBright.value*T.MathUtils.smoothstep(up,.01,.05):0
      for(const way of ways)if(!way.front)way.share.value=0
      if(power<.02){
        for(const way of ways){way.share.value=0;way.front=undefined}
        last.setScalar(Infinity)
        return
      }
      const again=last.distanceTo(eye)>MOVED||was.distanceTo(sunDir.value)>TURNED||++age>OLD||!whole,first=last.distanceTo(eye)>JUMP||was.distanceTo(sunDir.value)>JUMPED
      // After a cut there is no patch to fade out.
      if(first)for(const way of ways){way.share.value=0;way.front=undefined}
      if(again){
        const found=frontsInSun(panes(),eye,sunDir.value),same=(way:typeof ways[number],front:{x:number;z:number})=>!!way.front&&way.front.x*front.x+way.front.z*front.z>ALIKE
        last.copy(eye)
        was.copy(sunDir.value)
        sun.value.copy(sunDir.value)
        low.value=lowness(up)
        age=0
        count=0
        for(const way of ways){
          // A front keeps its map as long as it is among the first. Another takes over only where that one has faded.
          const own=found.slice(0,WAYS+1).find(front=>same(way,front))
          way.lit=!!own
          if(own)way.front={x:own.x,z:own.z}
          else if(way.share.value<.004){
            const next=found.slice(0,WAYS).find(front=>!ways.some(other=>same(other,front)))
            way.front=next&&{x:next.x,z:next.z}
            way.lit=!!next
          }
          const {front,d,a,b,origin,bends}=way
          if(!front)continue
          const facing=front.x*sun.value.x+front.z*sun.value.z
          d.value.set(sun.value.x-2*facing*front.x,sun.value.y,sun.value.z-2*facing*front.z).normalize()
          a.value.set(-d.value.z,0,d.value.x).normalize()
          b.value.crossVectors(a.value,d.value).normalize()
          // The middle goes by whole steps, or every edge would crawl.
          const [x,y]=[a,b].map(axis=>Math.round(eye.dot(axis.value)/(STEP*TEXEL))*STEP*TEXEL)
          origin.value.copy(a.value).multiplyScalar(x).addScaledVector(b.value,y).addScaledVector(d.value,Math.round(eye.dot(d.value)))
          const {x:nx,z:nz}=front,side=new T.Vector3(nz,0,-nx),up=new T.Vector3(0,1,0),n=new T.Vector3(nx,0,nz)
          // A point of the wall lies at `at` in the map. If the pane leans there by one more, its light goes to `goes`.
          const at=[side,up].map(v=>[v.dot(a.value),v.dot(b.value)]),goes=[side,up].map(v=>{
            const by=n.clone().multiplyScalar(v.dot(sun.value)).addScaledVector(v,facing).multiplyScalar(-2)
            return [by.dot(a.value),by.dot(b.value)]
          }),all=at[0][0]*at[1][1]-at[1][0]*at[0][1]
          bends.value.set((goes[0][0]*at[1][1]-goes[1][0]*at[0][1])/all,(goes[1][0]*at[0][0]-goes[0][0]*at[1][0])/all,(goes[0][1]*at[1][1]-goes[1][1]*at[0][1])/all,(goes[1][1]*at[0][0]-goes[0][1]*at[1][0])/all)
          write(way,ways.indexOf(way),found.find(one=>same(way,one))?.panes??[])
        }
        geometry.instanceCount=count
        for(const lane of Object.values(lanes)){
          lane.clearUpdateRanges()
          lane.addUpdateRange(0,count*4)
          lane.needsUpdate=true
        }
        const {autoClear}=display,alpha=display.getClearAlpha()
        display.getClearColor(clear)
        display.setClearColor(0,0)
        map.setSize(WAYS*TEXELS,TEXELS)
        soft.setSize(WAYS*TEXELS,TEXELS)
        // What waits for its shader is left out of a picture. An empty map would stay for as long as the eye stands still.
        const {missed}=display
        try{
          display.autoClear=true
          display.setRenderTarget(map)
          display.render(scene,camera)
          blend.draw(display,soft)
          whole=display.missed===missed
        }finally{
          display.autoClear=autoClear
          display.setClearColor(clear,alpha)
        }
      }
      const goal=ways.map(way=>{
        const facing=way.front?way.front.x*sun.value.x+way.front.z*sun.value.z:0
        // The sun moves on, and leaves a front. Its map then goes dark and takes another.
        return way.lit&&facing>0?thrownShare(facing)*power:0
      })
      // A new front comes in within a second, so no patch springs up.
      ways.forEach((way,i)=>{way.share.value+=Math.sign(goal[i]-way.share.value)*Math.min(Math.abs(goal[i]-way.share.value),first?1:seconds*.25)})
    },
    /** Lay the light onto the picture in `target`. Once in the first picture too, or its shader would be built during a ride. */
    draw(target:T.RenderTarget){
      if(drawn&&!ways.some(way=>way.share.value>.001))return
      const {autoClear,missed}=display
      display.autoClear=false
      try{
        pass.draw(display,target)
        drawn=display.missed===missed
      }
      finally{display.autoClear=autoClear}
    },
    dispose(){map.dispose();soft.dispose();blend.dispose();geometry.dispose();plane.dispose();material.dispose();pass.dispose()},
    get count(){return count},
    ways,map}
}
