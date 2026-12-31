import {BufferAttribute,DoubleSide,Group,InstancedBufferAttribute,InstancedBufferGeometry,BufferGeometry,Mesh,Sphere,type Material} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,attribute,cameraViewMatrix,cos,cross,distance,dot,faceDirection,float,floor,fract,fwidth,length,max,min,mix,normalFlat,normalLocal,normalWorldGeometry,normalize,positionGeometry,select,sin,smoothstep,step,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {random} from '../../core/random.js'
import type {Work} from '../../core/works.js'
import {grit} from '../../render/grit.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import type {Dry} from '../../render/gpu/lamplight.js'
import {steady} from '../../render/gpu/nodes.js'
import {lays,rush,stirs} from '../../render/stir/air.js'
import {blow,wind,yields} from '../../render/wind.js'
import {byKind,type Row} from './bark.js'
import {initialLevel} from '../../render/levels.js'
import {LOW_FADE,LeafLight,needled,spray,sunk,wood,type FloraUniforms} from './shader.js'
import {herbs,thicketSteps,type Ground,type Shoots} from './thicket.js'

type F=Node<'float'>
/** Metres from the eye to where shrubs have gone down and their pictures have come up, and to where weeds end. */
const [START,END]=LOW_FADE,REACH=END+1,WEEDS=26
/** Within so many metres all shoots stand. Further away fewer and larger ones do. */
const FULL=6
/** Metres that a painted leaf inside a hedge is long. */
const LEAF=.075
const thin=(away:number)=>Math.min(1,(FULL/Math.max(away,.1))**1.25)

// As `kinds` counts them: the leaves in summer and in autumn, and the metres that a shoot is long. These are what real leaves throw back.
// Privet and lilac are darker than one thinks, and have more blue.
const SUMMER:readonly Row[]=[[.046,.085,.026],[.056,.1,.028],[.063,.11,.034],[.033,.064,.025],[.061,.108,.038]]
const AUTUMN:readonly Row[]=[[.17,.085,.022],[.23,.16,.032],[.2,.11,.032],[.17,.032,.022],[.125,.036,.035]]
const SHAPE:readonly Row[]=[[.15,0,0],[.19,0,0],[.15,1,0],[.12,0,0],[.25,0,0]]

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

/** The end of a twig, one metre long, with leaves that stand off it all around. `ink` holds the tone, whether a leaf may bloom, how far up it is, and 1 on wood. */
function shoot(){
  const r=random(911),{leaf,stalk,build}=pieces(),many=9
  stalk([0,-.25,0],[0,.85,0],.012,[1,0,.4,1])
  for(let i=0;i<many;i++){
    const t=(i+.6)/many,turn=i*2.4+r()*.5
    leaf([0,t*.85,0],turn,.42-.13*t+r()*.08,.13-.03*t,.95-.75*(1-t)+r()*.25,.18,[.78+.44*r(),i>=many-3?1:0,t,0],1)
  }
  return build()
}

// The colours of weeds, and in the last place 1 on what blooms.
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
  constructor(private readonly _u:FloraUniforms,private readonly _bark:F,private readonly _weed:boolean,private readonly _bloom:F){super();this.side=DoubleSide}
  override setupLightingModel(){
    const seen=faceDirection as unknown as F
    return new LeafLight(this._u,float(1),float(.7),true,false,{is:float(1).sub(this._bark),upper:normalFlat.mul(seen),seen,far:varyingProperty('float','lowFar'),vein:float(0),low:true,weed:this._weed,bloom:this._bloom})
  }
}

export interface Low {group:Group;update(eye:{x:number;z:number}):void;dispose():void}
/** Hedges, shrubs and weeds near the eye, leaf by leaf. */
export function createLow(u:FloraUniforms){
  const twig=shoot(),plants=herbs.map(name=>weed[name]())
  const eyes=u.eye.xz as unknown as Node<'vec2'>,out=varyingProperty('vec3','lowOut'),far=varyingProperty('float','lowFar'),tint=varyingProperty('vec4','lowTint')
  // 1 where shrubs stand and 0 where their pictures have taken over.
  const standing=(at:Node<'vec2'>)=>smoothstep(START,END,distance(at,eyes)).oneMinus().mul(u.low)
  const reach=(away:F,rank:F)=>{
    const share=min(1,float(FULL).div(away.max(.1)).pow(1.25)).toVar()
    return {size:share.pow(-.5),stays:smoothstep(rank.mul(.85),rank,share)}
  }
  /** While a year goes by nothing low has leaves in winter. */
  const leafy=mix(1,smoothstep(0,.6,u.leaves),u.passing)
  function leaves(weeds:boolean){
    const bark=varyingProperty('float','lowBark'),bloom=varyingProperty('float','lowBloom'),m=new LowMaterial(u,bark,weeds,bloom)
    m.positionNode=Fn(()=>{
      const root=attribute<'vec4'>('root','vec4'),way=attribute<'vec4'>('way','vec4'),sort=attribute<'float'>('sort','float'),ink=attribute<'vec4'>('ink','vec4'),p=positionGeometry
      const own=fract(root.w.mul(7919.3)).toVar(),other=fract(own.mul(37.7)).toVar(),away=distance(root.xz,eyes).toVar(),{size,stays}=reach(away,root.w)
      const up=normalize(way.xyz.add(vec3(0,weeds?0:.55,0)).add(vec3(own.sub(.5),0,other.sub(.5)).mul(weeds?.25:.9))).toVar(),turn=other.mul(6.283)
      const side=normalize(cross(up,vec3(cos(turn),.01,sin(turn)))).toVar(),front=cross(side,up)
      const shape=byKind(SHAPE,sort).toVar(),grown=(weeds?smoothstep(WEEDS-7,WEEDS-.5,away).oneMinus().mul(sort).mul(leafy):standing(root.xz).mul(shape.x).mul(own.mul(.5).add(.75)).mul(mix(1,u.leafSize,.6))).mul(stays).mul(size).toVar()
      const wide=weeds?float(1):mix(leafy,1,ink.w)
      // A weed that stands for several is wider and not much taller, or cow parsley grew as high as a tram and its heads hung over the track.
      const tall=p.y.mul(weeds?grown.mul(size.min(1.15).div(size)):grown).toVar()
      const at=root.xyz.add(side.mul(p.x.mul(wide).mul(grown)).add(up.mul(tall)).add(front.mul(p.z.mul(wide).mul(grown)))).toVar()
      // A bush sways as one, and every shoot of it trembles.
      const blows=blow(root.xz).toVar(),shake=sin(u.time.mul(own.mul(3).add(4.5)).add(own.mul(70)).add(p.x.mul(9))).mul(.3).add(.8)
      at.xz.addAssign(wind.way.mul(yields(blows)).mul(tall.max(0)).mul(shake).mul(weeds?.7:.42))
      if(stirs()){
        const gale=rush(root.xz).toVar()
        at.xz.addAssign(lays(gale).mul(tall.max(0)).mul(weeds?.8:.6).mul(sin(u.time.mul(own.mul(5).add(11)).add(own.mul(70))).mul(gale.z.min(3).mul(.22)).add(1)))
      }
      out.assign(cameraViewMatrix.mul(vec4(way.xyz,0)).xyz)
      // The sun map looks beside a place along the normal of its shape. That of these shapes is empty, and with it every plant stood in the sun, in the deepest shade too.
      normalLocal.assign(weeds?vec3(0,1,0):normalize(way.xyz.add(vec3(0,.01,0))))
      far.assign(smoothstep(7,24,away))
      const flower=weeds?ink.w:ink.y.mul(shape.y).mul(step(.45,other)).mul(u.autumn.oneMinus())
      bloom.assign(flower)
      if(weeds){
        const dry=mix(ink.rgb,vec3(.095,.066,.032),u.autumn.mul(max(ink.w,own.mul(.45).add(.45))))
        tint.assign(vec4(dry.mul(own.mul(.4).add(.8)),0))
        bark.assign(0)
      }else{
        const turned=u.autumn.mul(smoothstep(.1,.6,own.mul(.5).add(ink.z.mul(.5)))),fresh=mix(byKind(SUMMER,sort),byKind(AUTUMN,sort),turned)
        // Only the youngest leaves at the end of a shoot are lighter.
        tint.assign(vec4(mix(fresh.mul(mix(.8,1.25,smoothstep(.45,1,ink.z))),mix(vec3(.66,.64,.6),vec3(.55,.2,.28),step(.8,fract(root.x.div(9)))),flower).mul(ink.x),way.w.mul(.7).add(ink.z.mul(.3)).clamp(0,1)))
        bark.assign(ink.w)
      }
      return at
    })()
    m.colorNode=Fn(()=>{
      wood.assign(bark)
      needled.assign(1)
      sunk.assign(1)
      spray.assign(weeds?.05:.12)
      const seen=faceDirection as unknown as F,ink=mix(tint.rgb,vec3(.075,.05,.035),bark).toVar(),under=mix(ink,vec3(dot(ink,vec3(.3,.59,.11))),.25).mul(1.35)
      ink.assign(mix(ink,under,step(seen,0).mul(far.oneMinus()).mul(weeds?0:1)))
      // Deep between the shoots it is nearly dark.
      return vec4(ink.mul(weeds?1:tint.w.mul(.78).add(.22)),1)
    })()
    // The picture finds the light of the houses around by the side of a leaf that it shows, and shares it out against the light that the
    // leaf has. One that was lit as if it lay flat below the sky took both, and glowed yellow in the shade across from a sunlit wall.
    m.normalNode=weeds?initialLevel.passes===3?normalFlat:normalize(cameraViewMatrix.mul(vec4(0,1,0,0)).xyz):normalize(mix(normalFlat,normalize(out),far.mul(.5).add(.35)))
    m.roughnessNode=mix(.6,.9,far)
    return steady(m)
  }
  const shoots=leaves(false),weeds=leaves(true)

  const body=Object.assign(new SheenMaterial(),{dry:true} satisfies Dry),inner=varyingProperty('vec3','lowInner'),spot=varyingProperty('vec3','lowSpot')
  body.positionNode=Fn(()=>{
    const inside=attribute<'vec3'>('inside','vec3'),p=positionGeometry
    inner.assign(inside)
    spot.assign(p)
    // A little below the shoots, and down in the ground where the pictures stand.
    return p.sub(vec3(0,inside.x.add(.1).mul(standing(p.xz).oneMinus()).add(.03),0))
  })()
  body.colorNode=Fn(()=>{
    const n=normalWorldGeometry.abs(),flat=vec2(select(n.x.greaterThan(n.z),spot.z,spot.x),spot.y)
    const on=select(n.y.greaterThan(.7),spot.xz,flat).div(LEAF).toVar(),far=smoothstep(.25,.9,length(fwidth(on))).toVar()
    // Leaves deeper in, each a little darker or lighter than the next. Two colours here would look like a camouflage net.
    const row=(shift:number)=>{
      const p=on.add(shift).toVar(),lot=(texture(grit) as TextureNode).sample(floor(p).add(shift*20+.5).div(256)).level(float(0)).toVar()
      const f=fract(p).sub(.5).add(lot.zw.sub(.5).mul(.3)).toVar(),turn=lot.x.mul(6.283),c=cos(turn),s=sin(turn)
      const along=f.x.mul(c).add(f.y.mul(s)),aside=f.y.mul(c).sub(f.x.mul(s))
      // One half of a folded leaf is darker.
      return vec2(smoothstep(.55,.42,length(vec2(along,aside.mul(2)))),lot.y.mul(.5).add(.42).mul(step(0,aside).mul(.3).add(.8)))
    }
    const upper=row(0).toVar(),lower=row(.5).toVar(),shade=mix(mix(.16,lower.y.mul(.6),lower.x),upper.y,upper.x)
    const leaf=mix(vec3(.05,.038,.028),mix(byKind(SUMMER,inner.z),byKind(AUTUMN,inner.z),u.autumn),leafy)
    return vec4(leaf.mul(mix(shade,.45,far)).mul(inner.y.mul(.6).add(.4)),1)
  })()
  body.roughness=1
  steady(body)

  /** Everything low in one cell, or nothing if none grows there. */
  function* plant(tile:Ground,i:number,k:number,near:readonly number[],taken:(x:number,z:number)=>boolean):Work<Low|undefined>{
    const thicket=yield* thicketSteps(tile,i,k,near,taken),group=new Group(),own:[mesh:Mesh<InstancedBufferGeometry>,n:number,weed:boolean][]=[]
    const middle=new Sphere(),leave:(()=>void)[]=[]
    middle.center.set(i*12+6,0,k*12+6)
    function add(shape:InstancedBufferGeometry,material:Material,{n,root,way,sort}:Shoots,small:boolean){
      if(!n)return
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
      own.push([mesh,n,small])
      leave.push(()=>{
        // Every patch in the city shares this shape. Disposing of it here would take it from the others too.
        for(const name of Object.keys(shape.attributes))g.deleteAttribute(name)
        g.dispose()
      })
    }
    add(twig,shoots,thicket.shoots,false)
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
      leave.push(()=>g.dispose())
    }
    if(!leave.length)return
    group.name='Low plants'
    return {group,
      update(eye){
        const away=Math.hypot(Math.max(0,Math.abs(eye.x-middle.center.x)-6),Math.max(0,Math.abs(eye.z-middle.center.z)-6))
        for(const [mesh,n,small] of own){
          mesh.visible=away<(small?WEEDS:REACH)
          // In eighths, as every change makes the renderer record this part of the city again.
          mesh.geometry.instanceCount=Math.ceil(n*Math.min(1,Math.ceil(thin(away)*1.18*8)/8))
        }
      },
      dispose(){
        group.removeFromParent()
        for(const go of leave)go()
      }}
  }
  return {plant,
    /** Whether shrubs near the eye are grown, so that their pictures stay down there. */
    show(on:boolean){u.low.value=on?1:0},
    dispose(){for(const thing of [twig,...plants,shoots,weeds,body])thing.dispose()}}
}
export type LowPlants=ReturnType<typeof createLow>
