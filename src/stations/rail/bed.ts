import {BoxGeometry,BufferGeometry,DataTexture,Float32BufferAttribute,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from 'three'
import {abs,attribute,float,floor,fwidth,instanceColor,length,max,mix,normalView,normalize,positionGeometry,positionWorld,smoothstep,step,varying,vec2,vec3} from 'three/tsl'
import {sliced} from '../../core/works.js'
import {hash,waves} from '../../core/trackbed.js'
import {heap} from '../../render/broken-stone.js'
import {ink,raised} from '../../render/dress.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {ballast,wheelDust} from '../../render/gpu/ballast.js'
import {lampLit} from '../../render/lamplight.js'
import {SOAKS,dulled,streetWet} from '../../render/soak.js'
import {xyz,type Batch,type LinePose} from '../../render/mesh.js'
import {cornerDepth,exposed,SNOW,sleeperDepth,sleeperPlace,snowOnTrack,unwashed} from './exposure.js'
import type {Track} from './turnouts.js'

/** From the middle of a track outwards: metres, and how high the stones lie there on average, below the head of the rail.
 * They stop short of the tops of the sleepers and lie in a heap against their ends. */
export const HEAPED:readonly (readonly [offset:number,height:number])[]=[[0,-.19],[1.2,-.187],[1.47,-.135],[1.76,-.15],[2.34,-.46]]
/** Where tracks part, one's heap would lie on the rails of the other. */
const LEVEL:typeof HEAPED=[[0,-.19],[1.2,-.19],[1.47,-.19],[1.86,-.19],[2.34,-.46]]
/** In the yard of a big station the stones reach from one track to the next. Beyond the last track they slope down. */
export const FILLED:typeof HEAPED=[[0,-.19],[1.9,-.19],[2.42,-.24],[2.9,-.46]]
/** Metres from a set of points within which the bed is level. */
const POINTS=45

/** What tells one place of a bed from another: metres from the middle of the track, and from 0 to 1 how new its stone is and how much
 * oil has dripped there. */
export type Lay=number[]
/** How new the stone is. Now and then a gang has filled up a stretch. */
export function fresh(track:Track,s:number){
  const seed=Math.round(track.p[0][0]*7+track.p[0][2]*13)
  return Math.max(0,Math.min(1,(waves(seed,s/130)-.45)*5))
}
export const levelled=(track:Track,x:number,z:number)=>track.joints.some(({at})=>Math.hypot(at[0]-x,at[2]-z)<POINTS)

/** The stones of one length of track. */
export function layStones(m:Batch,lay:Lay,a:LinePose,b:LinePose,track:Track,s:number,n:number,oil:(x:number,z:number)=>number,yard=false){
  const shape=yard?FILLED:levelled(track,(a.x+b.x)/2,(a.z+b.z)/2)?LEVEL:HEAPED,drop=-track.layer*.004
  const from=[yard?0:fresh(track,s),oil(a.x,a.z)],to=[yard?0:fresh(track,s+n),oil(b.x,b.z)]
  for(const side of [-1,1])for(let i=1;i<shape.length;i++){
    const [u,h]=shape[i-1],[v,g]=shape[i]
    m.stripe(a,b,side*u,side*v,h+drop,0xffffff,g+drop)
    lay.push(u,...from,v,...from,v,...to,u,...to)
  }
}

/** Broken granite, brown beside the rails, black with oil where trains stand and pale where it is new. */
export function stoneBed(){
  const mat=lampLit({vertexColors:false}),lay=varying(attribute<'vec3'>('lay','vec3')),at=attribute<'vec2'>('uv','vec2')
  const sky=exposed(cornerDepth()),wet=streetWet.mul(sky.rain),stones=ballast(positionWorld.xz,lay.x,{fresh:lay.y,stop:lay.z,wet,dust:unwashed(cornerDepth())},at)
  const snow=snowOnTrack(lay.x,sky.snow,smoothstep(.2,.75,stones.height)).toVar()
  mat.colorNode=mix(stones.colour,SNOW,snow)
  mat.normalNode=normalize(mix(stones.normal,normalView,snow.mul(.8)))
  mat.roughnessNode=mix(.94,.42,wet.mul(smoothstep(.25,.8,stones.height)))
  return mat
}

/** The same stones as a plain picture, for the levels that draw them without a shader of their own. */
export function stonePrint(){
  const n=512,pixels=new Uint8Array(n*n*4).fill(176)
  for(let i=3;i<pixels.length;i+=4)pixels[i]=255
  const map=new DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  map.onUpdate=()=>{
    map.onUpdate=null
    void sliced(heap(n,1.92),()=>new Promise(done=>setTimeout(done,16)),2).then(({pixels:from})=>{
      for(let i=0;i<pixels.length;i+=4)for(let k=0;k<3;k++)pixels[i+k]=Math.min(255,34+from[i+3]*.93)
      map.needsUpdate=true
    })
  }
  return map
}

/** Metres of the picture above. */
export const PRINT=1.92

/** A sleeper of concrete lies on its broad side. Its top slopes at the edges, dips between the rails and falls away at the ends. */
export function sleeperShape(){
  // Metres along the sleeper, how high its top is there, and half the width of the top and of the foot.
  const along:readonly (readonly [number,number,number,number])[]=[[-1.3,.03,.085,.125],[-1.255,.062,.1,.142],[-.98,.07,.104,.145],[-.52,.07,.104,.145],[-.36,.058,.098,.138],
    [.36,.058,.098,.138],[.52,.07,.104,.145],[.98,.07,.104,.145],[1.255,.062,.1,.142],[1.3,.03,.085,.125]]
  const p:number[]=[],index:number[]=[]
  const face=(...corners:readonly (readonly [number,number,number])[])=>{
    const j=p.length/3
    for(const c of corners)p.push(...c)
    index.push(j,j+1,j+2,j,j+2,j+3)
  }
  const across=([x,y,top,foot]:typeof along[number]):[number,number,number][]=>[[x,-.07,foot],[x,y-.013,top+.012],[x,y,top],[x,y,-top],[x,y-.013,-top-.012],[x,-.07,-foot]]
  for(let i=1;i<along.length;i++){
    const a=across(along[i-1]),b=across(along[i])
    for(let k=1;k<a.length;k++)face(a[k-1],b[k-1],b[k],a[k])
  }
  for(const [end,back] of [[along[0],true],[along[along.length-1],false]] as const){
    const ring=across(end)
    if(back)ring.reverse()
    face(ring[0],ring[1],ring[4],ring[5])
    face(ring[1],ring[2],ring[3],ring[4])
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Years outdoors take the yellow out of cement and timber. */
const AGED=vec3(.93,1.02,1.16)
/** Sleepers take the rust of the rails and the dust of the brakes. The colour of the copy tells concrete from wood. */
export function sleeperPaint(){
  const mat=lampLit({vertexColors:false}),x=abs(positionGeometry.x),up=positionGeometry.y
  // Metres in the city are too coarse for sand and cracks, so these count from the middle of the sleeper. Its own colour moves them, so no two are alike.
  const own=instanceColor.r.mul(391).toVar(),side=positionGeometry.z.add(up.mul(2.3)),lies=vec2(positionGeometry.x,side),at=lies.add(own).toVar(),point=length(fwidth(lies)).toVar()
  const until=(a:number,b:number)=>smoothstep(a,b,point).oneMinus().toVar()
  const fine=until(.001,.0032),near=until(.003,.01)
  const sand=grain(at.mul(430)).sub(.5).mul(fine).toVar(),coarse=grain(at.mul(140)).sub(.5).mul(near).toVar(),lump=grain(at.mul(38)).toVar(),wide=grain(at.mul(vec2(2.3,6))).toVar()
  const dust=wheelDust(x).toVar(),sky=exposed(sleeperDepth()),wet=streetWet.mul(sky.rain).toVar()
  const snow=snowOnTrack(x,sky.snow,float(.42)).mul(smoothstep(.02,.06,up)).toVar(),snowless=snow.oneMinus()
  mat.positionNode=sleeperPlace()
  // Holes that air has left in the cast.
  const cell=at.mul(70).toVar(),luck=speck(floor(cell)).toVar(),middle=vec2(luck.mul(57).fract(),luck.mul(131).fract()).mul(.5).add(.25)
  const hole=smoothstep(.55,1,length(cell.fract().sub(middle)).div(luck.mul(17).fract().mul(.13).add(.07))).oneMinus().mul(step(.62,luck)).mul(fine).toVar()
  // Tamping has broken chips off the edges, and paler stone shows there.
  const rim=smoothstep(.034,.006,abs(up.sub(.052))).mul(smoothstep(.07,.1,abs(positionGeometry.z)))
  const chip=smoothstep(.66,.72,lump.mul(.55).add(grain(at.mul(11)).mul(.45)).add(coarse.mul(.12))).mul(rim).toVar()
  // Every third has a hairline crack or two across it, most of them near the clips.
  const track=positionGeometry.x.add(grain(vec2(side.mul(19),own)).sub(.5).mul(.05)).add(grain(vec2(side.mul(83),own)).sub(.5).mul(.012)),odds=own.mul(7.3).fract().toVar()
  const crack=[odds.mul(3.1).sub(.6),odds.mul(-2).add(.2)].map(c=>smoothstep(point.mul(.8).add(.0011),point.mul(.25),abs(track.sub(c)))).reduce((a,b)=>max(a,b)).mul(step(.62,own.mul(3.7).fract())).mul(until(.002,.007)).toVar()
  // Rust runs from each clip over the shoulder, in tongues.
  const tongue=grain(vec2(positionGeometry.x.mul(46),own)).mul(.6).add(grain(at.mul(29)).mul(.4)).toVar(),clip=smoothstep(.36,.1,abs(x.sub(.762)).add(abs(positionGeometry.z).mul(.7)).add(tongue.sub(.5).mul(.3))).toVar()
  // Old grease and dust lie in the hollow, thinner on one than on the next, and break up at their edge.
  const dirt=smoothstep(.5,.74,wide.mul(.6).add(lump.mul(.28)).add(coarse.mul(.3)).add(odds.mul(.22)).sub(smoothstep(.3,1.2,x).mul(.16))).toVar()
  // Its foot stands in dust.
  const low=smoothstep(-.02,.055,up).mul(.45).add(.55)
  mat.normalNode=raised(sand.mul(.0007).add(coarse.mul(.0009)).sub(hole.mul(.0016)).sub(chip.mul(.004).mul(near)).sub(crack.mul(.0008)).mul(snowless))
  const cast=mix(vec3(1),vec3(.74,.6,.49),dust.mul(.34)).mul(mix(float(1),.66,dirt)).mul(lump.mul(.1).add(.95)).mul(sand.mul(.5).add(coarse.mul(.36)).add(1))
  const chipped=mix(cast,vec3(1.12,1.1,1.06).mul(coarse.mul(1.2).add(1)),chip.mul(.6)),rusted=mix(chipped,vec3(.62,.33,.19).mul(coarse.mul(.5).add(1)),clip.mul(tongue.mul(.7).add(.3)).mul(.8))
  const worn=rusted.mul(hole.mul(-.6).add(1)).mul(crack.mul(-.62).add(1))
  // Water sinks into the coarse places first.
  const soaked=wet.mul(smoothstep(0,.5,wet.add(lump.sub(.5).mul(.3)))).toVar()
  const bare=worn.mul(AGED).mul(mix(vec3(1),vec3(.66,.58,.5),unwashed(sleeperDepth()).mul(lump.mul(.5).add(.6)))).mul(low).mul(dulled(soaked.mul(SOAKS.concrete)))
  // Three multiplies the colour of the sleeper in later, and snow must not take it on.
  mat.colorNode=mix(bare,SNOW.div(instanceColor.max(.05)),snow)
  mat.roughnessNode=mix(.93,.42,soaked.mul(lump.mul(.5).add(.5)))
  return mat
}

const RUST=0x54433a,DARK=0x3b302a,HEAD=0xc9c8c3,EDGE=0x6a5f57,BURNT=0x4a3a35
/** Half the section of a rail: metres from its middle and below its head. */
const SECTION:readonly (readonly [number,number,number])[]=[[.075,-.142,RUST],[.072,-.13,RUST],[.012,-.112,RUST],[.009,-.05,DARK],[.036,-.038,RUST],[.036,-.009,EDGE],[.027,0,EDGE]]
/** One length of rail: foot, web and head, with a bright band where the wheels run. */
export function steelRail(m:Batch,a:LinePose,b:LinePose,r:number){
  for(const side of [-1,1])for(let i=1;i<SECTION.length;i++){
    const [u,h]=SECTION[i-1],[v,g,colour]=SECTION[i]
    m.stripe(a,b,r+side*u,r+side*v,h,colour,g)
  }
  m.stripe(a,b,r-.027,r+.027,0,HEAD)
}
export interface RailMark {kind:'weld'|'joint';rail:-1|0|1}
/** What a wheel hears: a weld, with its collar and burnt steel around it, or a joint with its two fishplates. */
export function railMark(m:Batch,p:LinePose,{kind,rail}:RailMark){
  for(const side of rail?[rail]:[-1,1]){
    const r=side*.762
    if(kind==='weld'){
      m.axis(p,r,-.088,0,.034,.075,.035,0x6e5748)
      m.axis(p,r,-.128,0,.158,.02,.04,0x6e5748)
      for(const u of [-1,1])m.stripe(at(p,-.07),at(p,.07),r+u*.0365,r+u*.0365,-.004,BURNT,-.04)
      m.stripe(at(p,-.035),at(p,.035),r-.028,r+.028,.0006,0x8f8a84)
      continue
    }
    for(const u of [-1,1]){
      m.axis(p,r+u*.024,-.081,0,.022,.074,.62,DARK)
      for(const along of [-.24,-.09,.09,.24])m.axis(p,r+u*.044,-.081,along,.024,.03,.03,0x77502f)
    }
    m.stripe(at(p,-.005),at(p,.005),r-.036,r+.036,.0007,0x17120f)
  }
}
const at=(p:LinePose,along:number):LinePose=>({...p,x:p.x+p.tx*along,z:p.z+p.tz*along})

/** The steel shines where its colour is that of the head. The rest is rust. */
export function railPaint(){
  const mat=lampLit({vertexColors:false}),place=positionWorld.xz,bright=smoothstep(.28,.5,ink.g).toVar()
  const rust=grain(place.mul(37)).mul(.5).add(grain(place.mul(6)).mul(.5)).toVar()
  const wet=streetWet.mul(exposed(cornerDepth()).rain)
  mat.colorNode=ink.mul(mix(rust.mul(.75).add(.62),rust.mul(.14).add(.93),bright)).mul(mix(dulled(wet.mul(SOAKS.wood)),1,bright))
  mat.metalnessNode=bright.mul(.72)
  mat.roughnessNode=mix(mix(.93,.5,wet),.27,bright)
  return mat
}

/** What holds one rail on one sleeper: a pad, two shoulders and two bent springs. The middle of the rail's foot is its origin. */
export function clipShape(){
  const p:number[]=[],n:number[]=[],c:number[]=[],index:number[]=[]
  const box=(w:number,h:number,d:number,x:number,y:number,z:number,[r,g,b]:readonly [number,number,number],lean=0)=>{
    const g0=new BoxGeometry(w,h,d)
    if(lean)g0.rotateY(lean)
    g0.translate(x,y,z)
    const j=p.length/3
    p.push(...g0.attributes.position.array);n.push(...g0.attributes.normal.array)
    for(let i=0;i<g0.attributes.position.count;i++)c.push(r,g,b)
    if(g0.index)for(const i of g0.index.array)index.push(i+j)
    g0.dispose()
  }
  const pad=[.045,.042,.04] as const,iron=[.085,.062,.048] as const,spring=[.105,.07,.05] as const
  box(.19,.008,.165,0,-.004,0,pad)
  for(const s of [-1,1]){
    box(.034,.028,.055,s*.106,.01,0,iron)
    // The spring goes through the shoulder, bends round and presses on the foot of the rail.
    box(.013,.013,.105,s*.112,.028,-s*.008,spring)
    box(.05,.012,.013,s*.09,.027,s*.047,spring,s*.35)
    box(.013,.013,.078,s*.068,.019,s*.01,spring,s*.12)
    box(.042,.012,.013,s*.093,.025,-s*.056,spring,-s*.25)
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setAttribute('normal',new Float32BufferAttribute(n,3))
  g.setAttribute('color',new Float32BufferAttribute(c,3))
  g.setIndex(index)
  return g
}

/** Dry stems at the foot of the stones, in groups. None grow where a platform or another track is close. */
export function weeds(m:Batch,a:LinePose,n:number,s:number,track:Track,free:(x:number,z:number)=>boolean){
  const seed=Math.round(track.p[0][0]*11+track.p[0][2]*5)
  for(let k=Math.ceil(s/.45);k*.45<s+n;k++)for(const side of [-1,1]){
    if(waves(seed+side,k*.45/7)+hash(seed+3*side,k)*.8<.75)continue
    const p=at(a,k*.45-s),out=side*(1.95+hash(seed+7*side,k)*.5),[x,,z]=xyz(p,out)
    if(!free(x,z))continue
    const y=-.15-(Math.abs(out)-1.76)*.534
    for(let j=0;j<5;j++){
      const turn=hash(seed+j,k*2+side)*6.3,tall=.08+.2*hash(seed+9+j,k*2+side)**2,lean=tall*.45,u=Math.cos(turn),v=Math.sin(turn),[bx,by,bz]=xyz(p,out,y)
      const ink=[0x6f6a3b,0x857a4a,0x59602f][j%3],w=.006
      m.quad([bx-v*w,by,bz+u*w],[bx+v*w,by,bz-u*w],[bx+u*lean+v*.001,by+tall,bz+v*lean-u*.001],[bx+u*lean-v*.001,by+tall,bz+v*lean+u*.001],ink)
    }
  }
}
