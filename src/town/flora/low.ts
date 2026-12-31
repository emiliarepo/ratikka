import {BufferAttribute,DoubleSide,Group,InstancedBufferAttribute,InstancedBufferGeometry,BufferGeometry,Mesh,Sphere,type Material} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,attribute,clamp,cameraViewMatrix,cos,cross,distance,dFdx,dFdy,dot,faceDirection,float,floor,fract,fwidth,length,max,min,mix,property,normalFlat,normalLocal,normalWorldGeometry,normalize,positionGeometry,positionView,select,sign,specularColor,specularF90,sin,smoothstep,step,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {random} from '../../core/random.js'
import type {Work} from '../../core/works.js'
import {grit} from '../../render/grit.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import type {Dry} from '../../render/gpu/lamplight.js'
import {steady} from '../../render/gpu/nodes.js'
import {lays,rush,stirs} from '../../render/stir/air.js'
import {blow,wind,yields} from '../../render/wind.js'
import {byKind,type Row} from './bark.js'
import {leafTone} from './leaves.js'
import {initialLevel} from '../../render/levels.js'
import {LOW_FADE,LeafLight,needled,spray,sunk,wood,type FloraUniforms} from './shader.js'
import {BLADE,DEAD,DEAD_BOX,HEAD,HEAD_LEAF,VARIANTS,leafBox,shootOf,shrubSort} from './foliage.js'
import {shrubMaps} from './leaf-maps.js'
import {KEPT,LONG,herbs,kinds,thicketSteps,type Ground,type Shoots} from './thicket.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Metres from the eye to where shrubs have gone down and their pictures have come up, and to where weeds end. */
const [START,END]=LOW_FADE,REACH=END+1,WEEDS=26
/** Within so many metres all shoots stand. Further away fewer and larger ones do. */
const FULL=6
/** Metres from the eye within which every leaf of a shoot stands for itself, for the first shoots and for the last. */
const SINGLE=[2.3,3.2] as const
/** Metres along the side of the squares whose shoots turn into single leaves together. */
const BLOCK=3
/** Fewer shoots than this get no draw of their own. */
const FEW=200
const thin=(away:number)=>Math.min(1,(FULL/Math.max(away,.1))**1.25)

// As `kinds` counts them: the leaves in summer and in autumn, and the metres that a shoot is long. These are what real leaves throw back.
// Privet and lilac are darker than one thinks, and have more blue.
const SUMMER:readonly Row[]=[[.05,.077,.021],[.062,.092,.024],[.068,.099,.028],[.036,.057,.019],[.066,.097,.03],[.053,.082,.025]]
const AUTUMN:readonly Row[]=[[.17,.085,.022],[.23,.16,.032],[.2,.11,.032],[.17,.032,.022],[.125,.036,.035],[.12,.12,.03]]
/** Metres that the box of a shoot is long, and from its middle to either side, and the metres that a leaf is long, by the number of its picture. */
const BOXES:readonly Row[]=[...kinds.flatMap((_,kind)=>Array.from({length:VARIANTS},(_,k):Row=>{
  const {long,half}=shootOf(shrubSort(kind),k)
  return [long*BLADE[kind],half*BLADE[kind],BLADE[kind]]
})),[...DEAD_BOX,1]]
/** The kind that blooms. */
const BLOOMS=kinds.indexOf('spiraea')*VARIANTS

/** Collects flat pieces with a colour of their own. */
export function pieces(){
  const position:number[]=[],ink:number[]=[]
  const tri=(a:readonly number[],b:readonly number[],c:readonly number[],shade:readonly number[])=>{
    position.push(...a,...b,...c)
    for(let i=0;i<3;i++)ink.push(...shade)
  }
  /** A leaf that rises from a place and hangs over, folded along its middle. */
  const leaf=([x,y,z]:readonly number[],turn:number,long:number,wide:number,rise:number,droop:number,shade:readonly number[],parts=2)=>{
    const c=Math.cos(turn),s=Math.sin(turn),spot=(t:number)=>[x+c*long*t*Math.cos(rise),y+long*(t*Math.sin(rise)-droop*t*t),z+s*long*t*Math.cos(rise)]
    const width=(t:number)=>wide*Math.sin(Math.PI*Math.min(1,.12+t*.88)**.85)
    const row=(t:number)=>{
      const p=spot(t),w=t>=1?0:width(t)
      return [p,[p[0]-s*w,p[1]+w*.35,p[2]+c*w],[p[0]+s*w,p[1]+w*.35,p[2]-c*w]]
    }
    // One piece alone is as wide as it gets before its middle, or both of its sides would end in the tip.
    if(parts===1){
      const [base]=row(0),[,l,r]=row(.42),[tip]=row(1)
      tri(base,l,tip,shade);tri(base,tip,r,shade)
      return
    }
    for(let i=0;i<parts;i++){
      const [m,l,r]=row(i/parts),[n,k,q]=row((i+1)/parts)
      if(i)tri(m,l,k,shade),tri(m,q,r,shade)
      if(i<parts-1)tri(m,k,n,shade),tri(m,n,q,shade)
    }
  }
  const stalk=(a:readonly number[],b:readonly number[],w:number,shade:readonly number[])=>{
    tri([a[0]-w,a[1],a[2]],[a[0]+w,a[1],a[2]],b,shade)
    tri([a[0],a[1],a[2]-w],[a[0],a[1],a[2]+w],b,shade)
  }
  const build=()=>{
    const g=new InstancedBufferGeometry()
    g.setAttribute('position',new BufferAttribute(new Float32Array(position),3))
    // The shader makes its own normals. Three still asks for this attribute.
    g.setAttribute('normal',new BufferAttribute(new Float32Array(position.length),3))
    g.setAttribute('ink',new BufferAttribute(new Float32Array(ink),4))
    return g
  }
  return {tri,leaf,stalk,build}
}

type Three=readonly [number,number,number]
/** Cards with a place in a picture. `ink` holds the tone, 1 on a flower, how far up it is, and 1 on wood. */
function cards(){
  const position:number[]=[],ink:number[]=[],lay:number[]=[],index:number[]=[]
  /** A row of four corners, two at the root and two at the tip. */
  const card=(corners:readonly Three[],places:readonly (readonly [number,number])[],shades:readonly (readonly number[])[])=>{
    const n=position.length/3
    corners.forEach((p,i)=>{position.push(...p);lay.push(...places[i]);ink.push(...shades[i])})
    index.push(n,n+1,n+3,n,n+3,n+2)
  }
  /** A head of flowers over the tip, twice as wide as `w`. */
  const head=(y:number,w:number)=>card([[-w,y,-w],[w,y,-w],[-w,y,w],[w,y,w]],[[0,-1],[1,-1],[0,1],[1,1]],Array.from({length:4},()=>[1,1,1,0]))
  const build=()=>{
    const g=new InstancedBufferGeometry(),flat=<T>(row:readonly T[],by:number)=>index.flatMap(i=>row.slice(i*by,i*by+by))
    g.setAttribute('position',new BufferAttribute(new Float32Array(flat(position,3)),3))
    g.setAttribute('normal',new BufferAttribute(new Float32Array(index.length*3),3))
    g.setAttribute('ink',new BufferAttribute(new Float32Array(flat(ink,4)),4))
    g.setAttribute('lay',new BufferAttribute(new Float32Array(flat(lay,2)),2))
    return g
  }
  return {card,head,build}
}
/** What a leaf that has gone yellow has on top of its tone. */
const SERE=2
/** Half the width of a head of flowers, in metres. */
const HEAD_WIDE=.027
/** A whole shoot as one picture. Its box is one long and reaches one to either side. */
function spread(flowers:boolean){
  const {card,head,build}=cards()
  if(!flowers)card([[-1,0,0],[1,0,0],[-1,1,0],[1,1,0]],[[0,-1],[0,1],[1,-1],[1,1]],[[1,0,0,0],[1,0,0,0],[1,0,1,0],[1,0,1,0]])
  if(flowers)head(1,1)
  return build()
}
/** The same shoot leaf by leaf, in metres. The lower part of one that is `cut` lies behind the ends of the others, where nobody sees it. */
function twig(kind:number,variant:number,cut:boolean){
  const {card,head,build}=cards(),sort=shrubSort(kind),{leaves,long,twig:line}=shootOf(sort,variant),box=leafBox(sort),blade=BLADE[kind],r=random(kind*31+variant)
  // A ribbon in three pieces. The shoots lie every way, so some always show its broad side.
  const wood:readonly (readonly number[])[]=Array.from({length:4},()=>[1,0,.3,1]),last=line.length-1,joints=[...new Set(cut?[last>>1,last]:[0,last>>1,last])]
  joints.forEach((at,k)=>{
    const [y,x]=line[at],[v,u]=k?line[joints[k-1]]:cut?line[0]:[-.8,0],w=.0009*(1.5-k*.35)
    card([[u*blade-w,v*blade,-w*.5],[u*blade+w,v*blade,w*.5],[x*blade-w,y*blade,-w*.5],[x*blade+w,y*blade,w*.5]],[[0,0],[0,0],[0,0],[0,0]],wood)
  })
  for(const {x,y,a,long:size,tone,roll,nod} of leaves){
    const c=Math.cos(a),s=Math.sin(a),l=size*blade,t=Math.min(1,Math.max(0,x/long)),up=(r()*1.35-.1)*(1-t*.5),lean=roll*(.7+.6*r())
    if(cut&&t<.3)continue
    // Along the leaf, which rises from the twig on its inner side, and across it.
    const along:Three=[s*Math.cos(up),c*Math.cos(up),Math.sin(up)-nod*.35],across:Three=[c*Math.cos(lean),-s*Math.cos(lean),Math.sin(lean)]
    const foot:Three=[y*blade,x*blade,0],spot=(u:number,v:number):Three=>[foot[0]+(along[0]*u+across[0]*v)*l,foot[1]+(along[1]*u+across[1]*v)*l,foot[2]+(along[2]*(u-box.from)+across[2]*v)*l]
    // One leaf in some twenty has gone yellow, which its shoot may show or not.
    const shade=[.68+.6*tone+(r()<.055?SERE:0),0,t,0]
    card([spot(box.from,-box.half),spot(box.from,box.half),spot(box.to,-box.half),spot(box.to,box.half)],[[0,-1],[0,1],[1,-1],[1,1]],[shade,shade,shade,shade])
  }
  if(kind*VARIANTS===BLOOMS)head(long*blade,HEAD_WIDE)
  return build()
}

// The colours of weeds, and in the last place 1 on what blooms.
const BROWN=[[.12,.075,.038,0],[.17,.115,.055,0],[.085,.055,.032,0],[.2,.15,.06,0]]
const YELLOW=[.78,.5,.012,1],WHITE=[.62,.6,.55,1],GREEN=[.05,.088,.026,0],PALE=[.1,.14,.05,0],STRAW=[.3,.25,.12,0],DOWN=[.42,.41,.38,1]
const weed:Record<typeof herbs[number],()=>InstancedBufferGeometry>={
  dandelion(){
    const r=random(5),{tri,leaf,stalk,build}=pieces()
    for(let i=0;i<9;i++)leaf([0,.004,0],i*2.4+r()*.4,.09+.07*r(),.014+.005*r(),.25+.35*r(),.2,GREEN,3)
    for(let i=0;i<3;i++){
      const a=i*2.2+r(),d=.02+.05*r(),h=.07+.12*r(),top=[Math.cos(a)*d,h,Math.sin(a)*d],w=.017+.004*r()
      stalk([0,0,0],top,.0028,PALE)
      // Two rows of petals, the inner one steeper.
      for(const [n,size,up] of [[11,w,.004],[8,w*.62,.009]])for(let j=0;j<n;j++){
        const b=j/n*6.283+i,c=b+6.283/n*1.05,spot=(q:number,far:number,y:number)=>[top[0]+Math.cos(q)*far,h+y,top[2]+Math.sin(q)*far]
        tri(spot(b,0,.002),spot(c,size,up),spot(b,size,up+.002),YELLOW)
      }
    }
    return build()
  },
  clover(){
    const r=random(8),{tri,leaf,stalk,build}=pieces()
    for(let i=0;i<13;i++){
      const a=r()*6.28,d=.1*Math.sqrt(r()),h=.035+.045*r(),top=[Math.cos(a)*d,h,Math.sin(a)*d]
      stalk([top[0]*.7,0,top[2]*.7],top,.0016,PALE)
      for(let j=0;j<3;j++)leaf(top,a+j*2.094,.02+.006*r(),.0085,.12,.1,GREEN,1)
    }
    for(let i=0;i<2;i++){
      const a=1+i*2.7,h=.085+.03*r(),x=Math.cos(a)*.05,z=Math.sin(a)*.05,w=.0105
      stalk([x*.6,0,z*.6],[x,h,z],.002,PALE)
      for(let j=0;j<6;j++)for(const y of [-1,1]){
        const b=j*1.047,c=b+1.047
        tri([x+Math.cos(b)*w,h,z+Math.sin(b)*w],[x+Math.cos(c)*w,h,z+Math.sin(c)*w],[x,h+y*w,z],WHITE)
      }
    }
    return build()
  },
  plantain(){
    const r=random(13),{leaf,stalk,build}=pieces()
    for(let i=0;i<8;i++)leaf([0,.004,0],i*2.4+r()*.5,.09+.06*r(),.026+.008*r(),.2+.4*r(),.18,GREEN,3)
    for(let i=0;i<3;i++){
      const a=i*2.1+r(),h=.1+.09*r(),x=Math.cos(a)*.03,z=Math.sin(a)*.03
      stalk([0,0,0],[x,h,z],.002,PALE)
      stalk([x*.6,h*.5,z*.6],[x*1.05,h*1.05,z*1.05],.0045,[.13,.12,.05,0])
    }
    return build()
  },
  clock(){
    const r=random(34),{tri,leaf,stalk,build}=pieces()
    for(let i=0;i<8;i++)leaf([0,.004,0],i*2.4+r()*.4,.09+.08*r(),.013+.005*r(),.25+.35*r(),.2,GREEN,3)
    for(let i=0;i<3;i++){
      const a=i*2.3+r(),d=.03+.06*r(),h=.15+.13*r(),x=Math.cos(a)*d,z=Math.sin(a)*d,w=.015
      stalk([0,0,0],[x,h,z],.0022,PALE)
      // The last one has lost its seeds.
      if(i<2)for(let j=0;j<6;j++)for(const y of [-1,1]){
        const b=j*1.047,c=b+1.047
        tri([x+Math.cos(b)*w,h,z+Math.sin(b)*w],[x+Math.cos(c)*w,h,z+Math.sin(c)*w],[x,h+y*w,z],DOWN)
      }
    }
    return build()
  },
  buttercup(){
    const r=random(55),{tri,leaf,stalk,build}=pieces()
    for(let i=0;i<9;i++)leaf([0,.01,0],i*2.4+r(),.07+.05*r(),.007,.7+.5*r(),.15,GREEN,2)
    for(let i=0;i<4;i++){
      const a=i*1.7+r(),d=.03+.09*r(),h=.2+.2*r(),x=Math.cos(a)*d,z=Math.sin(a)*d
      stalk([0,0,0],[x,h,z],.0011,PALE)
      leaf([x*.5,h*.5,z*.5],a+1.5,.05,.004,.8,.1,GREEN,1)
      for(let j=0;j<5;j++){
        const b=j*1.257+a,at=(q:number,far:number,up:number)=>[x+Math.cos(q)*far,h+up,z+Math.sin(q)*far]
        tri(at(b,0,0),at(b+.6,.0105,.004),at(b-.6,.0105,.004),YELLOW)
      }
    }
    return build()
  },
  yarrow(){
    const r=random(89),{tri,leaf,stalk,build}=pieces()
    for(let i=0;i<9;i++)leaf([0,.005,0],i*2.4+r(),.08+.05*r(),.006,.7+.5*r(),.2,GREEN,2)
    for(let i=0;i<2;i++){
      const a=1+i*2.6,h=.24+.12*r(),x=Math.cos(a)*.04,z=Math.sin(a)*.04
      stalk([0,0,0],[x,h,z],.0014,PALE)
      for(let j=0;j<8;j++){
        const b=j*2.4,d=.0085*Math.sqrt(j),u=x+Math.cos(b)*d,v=z+Math.sin(b)*d,y=h+.02-d*.25,w=.0065
        stalk([x,h-.02,z],[u,y,v],.0006,PALE)
        for(let k=0;k<4;k++)tri([u,y+.002,v],[u+Math.cos(k*1.57)*w,y,v+Math.sin(k*1.57)*w],[u+Math.cos(k*1.57+1.57)*w,y,v+Math.sin(k*1.57+1.57)*w],WHITE)
      }
    }
    return build()
  },
  daisy(){
    const r=random(144),{tri,leaf,stalk,build}=pieces()
    for(let i=0;i<7;i++)leaf([0,.005,0],i*2.4+r(),.07+.05*r(),.008,.8+.4*r(),.15,GREEN,2)
    for(let i=0;i<4;i++){
      const a=i*1.8+r(),d=.04+.09*r(),h=.28+.24*r(),x=Math.cos(a)*d,z=Math.sin(a)*d,tilt=.35*r()
      stalk([0,0,0],[x,h,z],.0012,PALE)
      const at=(q:number,far:number)=>[x+Math.cos(q)*far,h+Math.cos(q-a)*far*tilt+.002,z+Math.sin(q)*far]
      for(let j=0;j<11;j++){
        const b=j*.571
        tri(at(b,.004),at(b+.2,.02),at(b-.2,.02),WHITE)
      }
      for(let j=0;j<5;j++)tri([x,h+.007,z],at(j*1.257+1.257,.0068).map((v,k)=>k===1?v+.002:v),at(j*1.257,.0068).map((v,k)=>k===1?v+.002:v),YELLOW)
    }
    return build()
  },
  parsley(){
    const r=random(233),{tri,leaf,stalk,build}=pieces()
    for(let i=0;i<9;i++){
      // Leaves cut like lace.
      const a=i*2.4+r(),x=Math.cos(a),z=Math.sin(a),h=.1+.2*r()
      for(let j=0;j<5;j++)for(const side of [-1,1])leaf([x*(.05+j*.035),h+j*.018,z*(.05+j*.035)],a+side*.9,.065-.008*j,.009,.25,.2,GREEN,1)
      stalk([0,0,0],[x*.22,h+.09,z*.22],.0018,PALE)
    }
    for(let i=0;i<3;i++){
      const a=i*2.1+r(),d=.05+.1*r(),h=.55+.3*r(),x=Math.cos(a)*d,z=Math.sin(a)*d
      // As thick as a pencil up to the middle and as a knitting needle above, or the heads seem to float.
      for(const [from,to,low,high] of [[0,.5,.0042,.0034],[.5,1,.0026,.002]] as const){
        const at=(t:number,u:number,v:number)=>[x*t+u,h*t,z*t+v]
        for(const [u,v] of [[1,0],[0,1]] as const){
          tri(at(from,-low*u,-low*v),at(from,low*u,low*v),at(to,high*u,high*v),PALE)
          tri(at(from,-low*u,-low*v),at(to,high*u,high*v),at(to,-high*u,-high*v),PALE)
        }
      }
      for(let j=0;j<9;j++){
        const b=j*2.4,far=.0145*Math.sqrt(j),u=x+Math.cos(b)*far,v=z+Math.sin(b)*far,y=h+.045-far*.3
        stalk([x,h-.01,z],[u,y,v],.0012,PALE)
        for(let k=0;k<5;k++)tri([u,y+.004,v],[u+Math.cos(k*1.257)*.0125,y-.001,v+Math.sin(k*1.257)*.0125],[u+Math.cos(k*1.257+.9)*.0125,y-.001,v+Math.sin(k*1.257+.9)*.0125],WHITE)
      }
    }
    return build()
  },
  /** Dead leaves, each curled in its own way. */
  fallen(){
    const r=random(377),{leaf,build}=pieces()
    for(let i=0;i<7;i++){
      const a=r()*6.28,d=.13*Math.sqrt(r())
      leaf([Math.cos(a)*d,.004+.01*r(),Math.sin(a)*d],r()*6.28,.028+.022*r(),.009+.006*r(),.1+.4*r(),.5*r(),BROWN[i%BROWN.length],2)
    }
    return build()
  },
  tuft(){
    const r=random(21),{leaf,stalk,build}=pieces()
    for(let i=0;i<15;i++){
      const a=r()*6.28
      leaf([Math.cos(a)*.012,0,Math.sin(a)*.012],a,.13+.13*r(),.0032,1.45-.75*r(),.35,r()<.2?STRAW:GREEN,3)
    }
    for(let i=0;i<4;i++){
      const a=i*1.7+r(),h=.2+.14*r(),x=Math.cos(a)*.06,z=Math.sin(a)*.06
      stalk([0,0,0],[x,h,z],.0014,STRAW)
      for(let j=0;j<6;j++)leaf([x*(.7+j*.05),h*(.7+j*.05),z*(.7+j*.05)],j*2.4,.03-.003*j,.002,.8,.1,STRAW,1)
    }
    return build()
  }
}

export class LowMaterial extends SheenMaterial {
  readonly dry=true
  readonly translucent=float(1) as Node<'float'>
  constructor(private readonly _u:FloraUniforms,private readonly _bark:F,private readonly _weed:boolean,private readonly _bloom:F,private readonly _leaf?:{vein:F;tilt:V3}){super();this.side=DoubleSide}
  override setupLightingModel(){
    const seen=faceDirection as unknown as F
    return new LeafLight(this._u,float(1),float(.7),true,false,{is:float(1).sub(this._bark),upper:this._leaf?normalize(normalFlat.mul(seen).add(this._leaf.tilt)):normalFlat.mul(seen),seen,far:varyingProperty('float','lowFar'),vein:this._leaf?.vein??float(0),low:true,weed:this._weed,bloom:this._bloom})
  }
}

/** The shoots with one picture on one side of a square. `go` takes its single leaves away while they stand. */
interface Block {x:number;z:number;layer:number;cut:boolean;rows:number[];go?:()=>void;/** Where these shoots stand and which way they look, on average. */at:[x:number,z:number,east:number,south:number]}
/** The inside of a bush. Nothing shines in there, and the sky must not lie on it as a grey film where one looks along it. */
class Inside extends SheenMaterial {
  override setupSpecular(){specularColor.assign(vec3(0));specularF90.assign(0)}
}
export interface Low {group:Group;update(eye:{x:number;z:number}):void;dispose():void}
/** Hedges, shrubs and weeds near the eye, leaf by leaf. */
export function createLow(u:FloraUniforms){
  const card=spread(false),flowers=spread(true),twigs=new Map<number,InstancedBufferGeometry>(),maps=shrubMaps(),plants=herbs.map(name=>weed[name]())
  const seenSide=faceDirection as unknown as F,eyes=u.eye.xz as unknown as Node<'vec2'>,out=varyingProperty('vec3','lowOut'),far=varyingProperty('float','lowFar'),tint=varyingProperty('vec4','lowTint')
  // 1 where shrubs stand and 0 where their pictures have taken over.
  const standing=(at:Node<'vec2'>)=>smoothstep(START,END,distance(at,eyes)).oneMinus().mul(u.low)
  const reach=(away:F,rank:F)=>{
    const share=min(1,float(FULL).div(away.max(.1)).pow(1.25)).toVar()
    return {size:share.pow(-.5),stays:smoothstep(rank.mul(.85),rank,share)}
  }
  /** While a year goes by nothing low has leaves in winter. */
  const leafy=mix(1,smoothstep(0,.6,u.leaves),u.passing)
  /** The picture of a shoot, and 1 if it is kept short, or long. */
  const read=(sort:F)=>{
    const long=step(LONG,sort).toVar(),kept=step(KEPT,sort.sub(long.mul(LONG))).toVar()
    return {layer:sort.sub(long.mul(LONG)).sub(kept.mul(KEPT)).toVar(),kept,long}
  }
  const herbage=()=>{
    const bark=varyingProperty('float','lowBark'),bloom=varyingProperty('float','lowBloom'),m=new LowMaterial(u,bark,true,bloom)
    m.positionNode=Fn(()=>{
      const root=attribute<'vec4'>('root','vec4'),way=attribute<'vec4'>('way','vec4'),sort=attribute<'float'>('sort','float'),ink=attribute<'vec4'>('ink','vec4'),p=positionGeometry
      const own=fract(root.w.mul(7919.3)).toVar(),other=fract(own.mul(37.7)).toVar(),away=distance(root.xz,eyes).toVar(),{size,stays}=reach(away,root.w)
      const up=normalize(way.xyz.add(vec3(own.sub(.5),0,other.sub(.5)).mul(.25))).toVar(),turn=other.mul(6.283)
      const side=normalize(cross(up,vec3(cos(turn),.01,sin(turn)))).toVar(),front=cross(side,up)
      const grown=smoothstep(WEEDS-7,WEEDS-.5,away).oneMinus().mul(sort).mul(leafy).mul(stays).mul(size).toVar()
      // A weed that stands for several is wider and not much taller, or cow parsley grew as high as a tram and its heads hung over the track.
      const tall=p.y.mul(grown.mul(size.min(1.15).div(size))).toVar()
      const at=root.xyz.add(side.mul(p.x.mul(grown)).add(up.mul(tall)).add(front.mul(p.z.mul(grown)))).toVar()
      sways(at,root,own,p.x,tall,.7,.8)
      out.assign(cameraViewMatrix.mul(vec4(way.xyz,0)).xyz)
      // The sun map looks beside a place along the normal of its shape. That of these shapes is empty, and with it every plant stood in the sun, in the deepest shade too.
      normalLocal.assign(vec3(0,1,0))
      far.assign(smoothstep(7,24,away))
      bloom.assign(ink.w)
      const dry=mix(ink.rgb,vec3(.095,.066,.032),u.autumn.mul(max(ink.w,own.mul(.45).add(.45))))
      tint.assign(vec4(dry.mul(own.mul(.4).add(.8)),0))
      bark.assign(0)
      return at
    })()
    m.colorNode=Fn(()=>{
      wood.assign(0)
      needled.assign(1)
      sunk.assign(1)
      spray.assign(.05)
      return vec4(tint.rgb,1)
    })()
    // The picture finds the light of the houses around by the side of a leaf that it shows, and shares it out against the light that the
    // leaf has. One that was lit as if it lay flat below the sky took both, and glowed yellow in the shade across from a sunlit wall.
    m.normalNode=initialLevel.passes===3?normalFlat:normalize(cameraViewMatrix.mul(vec4(0,1,0,0)).xyz)
    m.roughnessNode=mix(.6,.9,far)
    return steady(m)
  }
  /** A plant sways as one, and every shoot of it trembles. */
  function sways(at:V3&{xz:Node<'vec2'>},root:Node<'vec4'>,own:F,aside:F,tall:F,much:number,rushed:number){
    const blows=blow(root.xz).toVar(),shake=sin(u.time.mul(own.mul(3).add(4.5)).add(own.mul(70)).add(aside.mul(9))).mul(.3).add(.8)
    at.xz.addAssign(wind.way.mul(yields(blows)).mul(tall.max(0)).mul(shake).mul(much))
    if(stirs()){
      const gale=rush(root.xz).toVar()
      at.xz.addAssign(lays(gale).mul(tall.max(0)).mul(rushed).mul(sin(u.time.mul(own.mul(5).add(11)).add(own.mul(70))).mul(gale.z.min(3).mul(.22)).add(1)))
    }
  }
  /** Shoots of shrubs: leaf by leaf where the eye is `close`, and one picture for each further away. */
  function shrubs(close:boolean){
    const map=close?maps.leaves:maps.shoots,bark=varyingProperty('float','lowBark'),bloom=varyingProperty('float','lowBloom'),lay=varyingProperty('vec3','lowLay'),gloss=varyingProperty('float','lowGloss'),vein=property('float','lowVein'),tilt=property('vec3','lowTilt')
    const m=new LowMaterial(u,bark,false,bloom,{vein,tilt})
    m.positionNode=Fn(()=>{
      const root=attribute<'vec4'>('root','vec4'),way=attribute<'vec4'>('way','vec4'),ink=attribute<'vec4'>('ink','vec4'),place=attribute<'vec2'>('lay','vec2'),p=positionGeometry
      const {layer,kept,long}=read(attribute<'float'>('sort','float')),own=fract(root.w.mul(7919.3)).toVar(),other=fract(own.mul(37.7)).toVar(),third=fract(own.mul(173.1)).toVar(),away=distance(root.xz,eyes).toVar(),{size,stays}=reach(away,root.w)
      const kind=floor(layer.div(VARIANTS).add(.01)).toVar(),dead=step(DEAD-.5,layer).toVar(),box=byKind(BOXES,layer).toVar(),flower=ink.y
      const up=normalize(way.xyz.add(vec3(0,mix(.55,.2,kept),0).add(vec3(own.sub(.5),third.sub(.5),other.sub(.5)).mul(mix(1.15,1.9,kept))).mul(long.oneMinus()))).toVar(),turn=other.mul(6.283)
      const side=normalize(cross(up,vec3(cos(turn),.01,sin(turn)))).toVar(),front=cross(side,up)
      const single=step(away,mix(SINGLE[0],SINGLE[1],third)).mul(dead.oneMinus()),shown=close?single:single.oneMinus()
      const leafed=mix(leafy.mul(mix(1,u.leafSize,.6)),1,dead),grown=standing(root.xz).mul(third.mul(.35).add(.82)).mul(stays).mul(size).mul(shown).mul(mix(leafed,1,ink.w)).toVar()
      // Only the youngest shoots of one kind bloom, in June.
      const blooms=flower.mul(step(BLOOMS-.5,layer)).mul(step(layer,BLOOMS+VARIANTS-.5)).mul(step(kept.mul(.17).add(.5),other)).mul(smoothstep(.3,.8,way.w)).mul(step(third,way.y.mul(.8).add(.3))).mul(u.autumn.oneMinus()).toVar()
      const local=(close?vec3(p):mix(vec3(p.x.mul(box.y),p.y.mul(box.x),p.z.mul(box.y)),vec3(p.x.mul(HEAD_WIDE),p.y.mul(box.x),p.z.mul(HEAD_WIDE)),flower)).mul(grown).mul(mix(1,blooms,flower)).toVar()
      // The shears cut every shoot of a kept hedge at the same height, so its root lies as deep as it is long. Others stand a little below the skin.
      const deep=mix(.035,dot(up,way.xyz).mul(box.x).mul(grown).sub(.1).max(.02),kept).mul(long.oneMinus())
      // A head of flowers is held up to the sky, whichever way its shoot leans.
      const level=(own:V3,axis:V3)=>normalize(mix(own,axis.add(own.mul(.35)),flower)),at=root.xyz.sub(way.xyz.mul(deep)).add(level(side,vec3(1,0,0)).mul(local.x)).add(up.mul(local.y)).add(level(front,vec3(0,0,1)).mul(local.z)).toVar()
      sways(at,root,own,p.x,local.y,.42,.6)
      out.assign(cameraViewMatrix.mul(vec4(way.xyz,0)).xyz)
      normalLocal.assign(normalize(way.xyz.add(vec3(0,.01,0))))
      far.assign(smoothstep(7,24,away))
      bloom.assign(flower)
      const turned=u.autumn.mul(smoothstep(.1,.6,own.mul(.5).add(ink.z.mul(.5)))),fresh=mix(byKind(SUMMER,kind),byKind(AUTUMN,kind),turned)
      // Only the youngest leaves at the end of a shoot are lighter, and those of a shoot that has just grown.
      const sere=step(SERE,ink.x).toVar(),toned=ink.x.sub(sere.mul(SERE)),age=other.mul(.75).add(third.mul(.25)).toVar()
      // Old shoots are dark and leathery, this year's are paler, and no two have the same green.
      const aged=mix(vec3(.72,.7,.78),vec3(1.12,1.15,.94),smoothstep(.15,.95,age))
      const green=mix(leafTone(fresh.mul(aged).mul(mix(.84,1.16,smoothstep(.45,1,ink.z).max(long.mul(.8)))),third,ink.z),vec3(.2,.17,.035),sere.mul(step(.6,own)).mul(u.autumn.oneMinus())),petal=mix(vec3(.66,.64,.6),vec3(.55,.2,.28),step(.72,fract(dot(floor(root.xz.div(60)),vec2(.37,.61)))))
      // Little light gets to the root of a shoot, and less to the foot of the hedge.
      tint.assign(vec4(mix(mix(green,vec3(.1,.078,.06),dead),petal,flower).mul(toned),way.w.mul(ink.z.mul(.5).add(.5)).max(long.mul(.9)).clamp(0,1)))
      bark.assign(max(ink.w,dead))
      gloss.assign(mix(.6,.34,fract(own.mul(91.3))).add(age.mul(.12)))
      lay.assign(vec3(place,mix(close?kind:layer,close?HEAD_LEAF:HEAD,flower)))
      return at
    })()
    m.colorNode=Fn(()=>{
      const spot=vec2(lay.x,lay.y.mul(.5).add(.5)).toVar(),ddx=dFdx(spot).toVar(),ddy=dFdy(spot).toVar(),stalk=close?bark:float(0)
      const drawn=(texture(map,spot).depth(floor(lay.z.add(.5)) as unknown as Node<'int'>) as unknown as Node<'vec4'>).toVar()
      max(drawn.w,stalk).lessThan(close?.5:mix(.42,.3,far)).discard()
      wood.assign(bark)
      needled.assign(1)
      sunk.assign(1)
      spray.assign(.12)
      const seen=faceDirection as unknown as F,plain=max(bloom,bark).oneMinus().toVar(),ink=mix(tint.rgb,vec3(.125,.1,.072),stalk).toVar()
      if(close){
        vein.assign(drawn.x.mul(plain).mul(far.oneMinus()))
        ink.mulAssign(mix(1,mix(drawn.y,drawn.y.mul(.16).add(.88),plain),stalk.oneMinus()))
        ink.assign(mix(ink,vec3(.12,.11,.03),drawn.z.mul(.7).mul(plain)))
        // The two halves of a blade fall from its middle vein like a low roof.
        const wide=dFdx(positionView).mul(ddy.x).sub(dFdy(positionView).mul(ddx.x)).mul(sign(ddx.y.mul(ddy.x).sub(ddy.y.mul(ddx.x)))).toVar()
        tilt.assign(wide.div(length(wide).max(1e-9)).mul(clamp(lay.y.mul(5),-1,1)).mul(.3).mul(plain))
      }else{
        vein.assign(0)
        ink.mulAssign(mix(vec3(drawn.y),leafTone(vec3(1),drawn.x,float(.5)).mul(drawn.y),plain))
        tilt.assign(cameraViewMatrix.mul(vec4(drawn.z.sub(.5).mul(2.2),0,drawn.x.sub(.5).mul(1.6),0)).xyz.mul(plain))
      }
      const under=mix(ink,vec3(dot(ink,vec3(.3,.59,.11))),.3).mul(vec3(1.25,1.3,1.33))
      ink.assign(mix(ink,under,step(seen,0).mul(far.oneMinus()).mul(plain)).mul(vein.mul(.5).add(1)))
      // Deeper between the shoots less light arrives, and what does has passed other leaves. So it is a dull green there, and hardly ever black.
      return vec4(ink.mul(mix(vec3(.25,.29,.16),vec3(1),smoothstep(-.15,.68,tint.w))),1)
    })()
    m.normalNode=normalize(mix(normalFlat,normalize(out),far.mul(.2).add(.65)))
    // The shine of a leaf that is only a few points long would be a white point.
    m.roughnessNode=mix(.92,mix(gloss,.9,max(step(seenSide,0),far).max(smoothstep(.04,.2,fwidth(lay.x)))),max(bark,bloom).oneMinus())
    return steady(m,map)
  }
  const shoots=shrubs(false),single=shrubs(true),weeds=herbage()

  const body=Object.assign(new Inside(),{dry:true} satisfies Dry),inner=varyingProperty('vec3','lowInner'),spot=varyingProperty('vec3','lowSpot')
  body.positionNode=Fn(()=>{
    const inside=attribute<'vec3'>('inside','vec3'),p=positionGeometry
    inner.assign(inside)
    spot.assign(p)
    // A little below the shoots, and down in the ground where the pictures stand.
    return p.sub(normalLocal.mul(.1)).sub(vec3(0,inside.x.add(.1).mul(standing(p.xz).oneMinus()),0))
  })()
  body.colorNode=Fn(()=>{
    const n=normalWorldGeometry.abs(),flat=vec2(select(n.x.greaterThan(n.z),spot.z,spot.x),spot.y)
    const kind=floor(inner.z.add(.5)).toVar(),wide=byKind(BOXES,kind.mul(VARIANTS)).x.mul(.7).toVar()
    const on=select(n.y.greaterThan(.7),spot.xz,flat).div(wide).toVar(),right=dFdx(on).toVar(),down=dFdy(on).toVar(),blur=smoothstep(.12,.6,length(fwidth(on))).toVar()
    // More shoots deeper in, each a little darker or lighter than the next. Two colours here would look like a camouflage net.
    const row=(shift:number)=>{
      const p=on.add(shift).toVar(),lot=(texture(grit) as TextureNode).sample(floor(p).add(shift*20+.5).div(256)).level(float(0)).toVar()
      const f=fract(p).sub(.5).toVar(),turn=lot.x.mul(6.283),c=cos(turn),s=sin(turn),turned=(v:Node<'vec2'>)=>vec2(v.x.mul(c).add(v.y.mul(s)),v.y.mul(c).sub(v.x.mul(s)))
      const at=turned(f).mul(.92).add(.5),drawn=(texture(maps.shoots,at).depth(kind.mul(VARIANTS).add(step(.5,lot.y)) as unknown as Node<'int'>).grad(turned(right),turned(down)) as unknown as Node<'vec4'>).toVar()
      return vec2(step(.4,drawn.w).mul(step(at.sub(.5).abs().x.max(at.sub(.5).abs().y),.5)),drawn.y.mul(drawn.x.mul(.5).add(.6)).mul(lot.y.mul(.4).add(.7)))
    }
    const upper=row(0).toVar(),lower=row(.5).toVar(),shade=mix(mix(.13,lower.y.mul(.45),lower.x),upper.y.mul(.85),upper.x)
    // Bare stems stand at the foot.
    const stem=fract(on.x.mul(1.7).add(sin(spot.y.mul(9).add(on.x)).mul(.35))).sub(.5).abs(),foot=smoothstep(.34,.1,inner.x).mul(smoothstep(.75,.5,n.y))
    const leaf=mix(vec3(.05,.038,.028),mix(byKind(SUMMER,kind),byKind(AUTUMN,kind),u.autumn),leafy).mul(mix(shade,.5,blur))
    return vec4(mix(leaf,vec3(.06,.046,.034).mul(smoothstep(.16,.04,stem).mul(.75).add(.12)),foot).mul(inner.y.mul(.6).add(.4)).mul(smoothstep(.25,.7,n.y).mul(-.4).add(1.5)),1)
  })()
  body.roughness=1
  steady(body,maps.shoots)

  /** Everything low in one cell, or nothing if none grows there. */
  function* plant(tile:Ground,i:number,k:number,near:readonly number[],taken:(x:number,z:number)=>boolean):Work<Low|undefined>{
    const thicket=yield* thicketSteps(tile,i,k,near,taken),group=new Group(),own:[mesh:Mesh<InstancedBufferGeometry>,n:number,weed:boolean][]=[]
    const middle=new Sphere(),leave:(()=>void)[]=[],blocks=new Map<string,Block>()
    middle.center.set(i*12+6,0,k*12+6)
    /** Stands a row of plants up, and gives back how to take it away. */
    function stand(shape:InstancedBufferGeometry,material:Material,{n,root,way,sort}:Shoots,kept?:(mesh:Mesh<InstancedBufferGeometry>)=>void){
      const g=new InstancedBufferGeometry()
      for(const [name,data] of Object.entries(shape.attributes))g.setAttribute(name,data)
      g.setAttribute('root',new InstancedBufferAttribute(root,4))
      g.setAttribute('way',new InstancedBufferAttribute(way,4))
      g.setAttribute('sort',new InstancedBufferAttribute(sort,1))
      g.instanceCount=n
      let low=Infinity,high=-Infinity
      for(let j=1;j<n*4;j+=4){low=Math.min(low,root[j]);high=Math.max(high,root[j])}
      g.boundingSphere=new Sphere(middle.center.clone().setY((low+high)/2),9.5+(high-low)/2)
      const mesh=new Mesh(g,material)
      mesh.receiveShadow=true
      mesh.matrixAutoUpdate=false
      group.add(mesh)
      kept?.(mesh)
      return ()=>{
        mesh.removeFromParent()
        // Every patch in the city shares this shape. Disposing of it here would take it from the others too.
        for(const name of Object.keys(shape.attributes))g.deleteAttribute(name)
        g.dispose()
      }
    }
    const add=(shape:InstancedBufferGeometry,material:Material,rows:Shoots,small:boolean)=>{
      if(rows.n)leave.push(stand(shape,material,rows,mesh=>own.push([mesh,rows.n,small])))
    }
    add(card,shoots,thicket.shoots,false)
    // Few beds have a kind that blooms, and the others need no corners for flowers.
    {
      const {root,way,sort}=thicket.shoots,blooming=Array.from(sort.keys()).filter(j=>Math.floor(sort[j]%KEPT/VARIANTS)*VARIANTS===BLOOMS),four=(all:Float32Array)=>Float32Array.from({length:blooming.length*4},(_,j)=>all[blooming[j>>2]*4+j%4])
      add(flowers,shoots,{n:blooming.length,root:four(root),way:four(way),sort:Float32Array.from(blooming,j=>sort[j])},false)
    }
    // Which shoots stand in which square, by their kind.
    {
      const {n,root,way,sort}=thicket.shoots
      for(let j=0;j<n;j++){
        if(sort[j]%KEPT>=DEAD)continue
        const a=Math.floor(root[j*4]/BLOCK),b=Math.floor(root[j*4+2]/BLOCK),kind=Math.floor(sort[j]%KEPT/VARIANTS),layer=kind*VARIANTS+(a+b&1),cut=sort[j]>=KEPT
        const east=way[j*4],south=way[j*4+2],side=way[j*4+1]>.6?0:Math.abs(east)>Math.abs(south)?east>0?1:2:south>0?3:4,key=[a,b,layer,cut,side].join()
        // All of a kind in one square share a picture, so that they are drawn together.
        sort[j]+=layer-sort[j]%KEPT
        let block=blocks.get(key)
        if(!block)blocks.set(key,block={x:(a+.5)*BLOCK,z:(b+.5)*BLOCK,layer,cut,rows:[],at:[0,0,0,0]})
        block.rows.push(j)
        ;[root[j*4],root[j*4+2],side?east:0,side?south:0].forEach((v,k)=>{if(block)block.at[k]+=v})
      }
      // A side with few shoots is drawn with the top of its square, as every block is a draw of its own.
      for(const [key,block] of blocks){
        const top=key.slice(0,key.lastIndexOf(',')+1)+'0'
        if(key===top||block.rows.length>=FEW)continue
        blocks.delete(key)
        const into=blocks.get(top)
        if(!into){
          blocks.set(top,{...block,at:[block.at[0],block.at[1],0,0]})
          continue
        }
        into.rows.push(...block.rows)
        into.at[0]+=block.at[0]
        into.at[1]+=block.at[1]
      }
      for(const {at,rows} of blocks.values())at.forEach((v,k)=>{at[k]=v/rows.length})
    }
    /** The single leaves of a square come when the eye does, and go with it. */
    function open(block:Block,on:boolean){
      if(on===!!block.go)return
      if(!on){
        block.go?.()
        block.go=undefined
        return
      }
      const {layer,rows,cut}=block,all=thicket.shoots,part:Shoots={n:rows.length,root:new Float32Array(rows.length*4),way:new Float32Array(rows.length*4),sort:new Float32Array(rows.length)}
      rows.forEach((from,to)=>{
        part.root.set(all.root.subarray(from*4,from*4+4),to*4)
        part.way.set(all.way.subarray(from*4,from*4+4),to*4)
        part.sort[to]=all.sort[from]
      })
      const own=layer+(cut?KEPT:0)
      let shape=twigs.get(own)
      if(!shape)twigs.set(own,shape=twig(Math.floor(layer/VARIANTS),layer%VARIANTS,cut))
      block.go=stand(shape,single,part)
    }
    thicket.weeds.forEach((rows,j)=>add(plants[j],weeds,rows,true))
    if(thicket.body){
      const g=new BufferGeometry()
      g.setAttribute('position',new BufferAttribute(thicket.body.position,3))
      g.setAttribute('inside',new BufferAttribute(thicket.body.inside,3))
      g.setIndex(thicket.body.index)
      g.computeVertexNormals()
      g.computeBoundingSphere()
      const mesh=new Mesh(g,body)
      mesh.castShadow=mesh.receiveShadow=true
      mesh.matrixAutoUpdate=false
      group.add(mesh)
      leave.push(()=>{
        mesh.removeFromParent()
        g.dispose()
      })
    }
    if(!leave.length)return
    group.name='Low plants'
    return {group,
      update(eye){
        for(const block of blocks.values()){
          const off=Math.hypot(Math.max(0,Math.abs(eye.x-block.x)-BLOCK/2),Math.max(0,Math.abs(eye.z-block.z)-BLOCK/2))
          const [x,z,east,south]=block.at,behind=east*(eye.x-x)+south*(eye.z-z)<(block.go?-.9:-.6)
          // The far side of a hedge is hidden by the hedge. It goes a little later than it comes, so that nobody who sways on the line builds it every time.
          open(block,u.low.value>0&&!behind&&off<SINGLE[1]+(block.go?1.2:.5))
        }
        const away=Math.hypot(Math.max(0,Math.abs(eye.x-middle.center.x)-6),Math.max(0,Math.abs(eye.z-middle.center.z)-6))
        for(const [mesh,n,small] of own){
          mesh.visible=away<(small?WEEDS:REACH)
          // In eighths, as every change makes the renderer record this part of the city again.
          mesh.geometry.instanceCount=Math.ceil(n*Math.min(1,Math.ceil(thin(away)*1.18*8)/8))
        }
      },
      dispose(){
        group.removeFromParent()
        for(const block of blocks.values())open(block,false)
        for(const go of leave)go()
      }}
  }
  return {plant,
    /** Whether shrubs near the eye are grown, so that their pictures stay down there. */
    show(on:boolean){u.low.value=on?1:0},
    dispose(){for(const thing of [card,flowers,...twigs.values(),...plants,shoots,single,weeds,body,maps.leaves,maps.shoots])thing.dispose()}}
}
export type LowPlants=ReturnType<typeof createLow>
