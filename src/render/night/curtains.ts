import {AdditiveBlending,BufferAttribute,BufferGeometry,Color,DataTexture,DoubleSide,LinearFilter,LinearMipmapLinearFilter,Mesh,RedFormat,RepeatWrapping,Scene,UnsignedByteType} from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,abs,attribute,cos,cross,dot,exp,float,fwidth,max,mix,normalize,positionGeometry,sin,smoothstep,texture,varying,vec2,vec3,vec4} from 'three/tsl'
import {random} from '../../core/random.js'
import {number} from '../gpu/nodes.js'

type F=Node<'float'>;type V3=Node<'vec3'>
/** The round picture goes a little below the horizon, so that its edge never shows. */
export const EDGE=1.06
/* Northern lights. Each curtain is a sheet of light that hangs along the magnetic field from 95 to 340 km up. It is thin, so it is bright where the
 * eye looks along it: at each fold. All lengths are kilometres from the eye. */

/** Half of the length of a curtain from west to east. */
const HALF=1500
const ALONG=1000,UP=10
/** The magnetic field over Helsinki comes down at 73 degrees and leans to the south on its way up. */
const FIELD=vec3(0,Math.sin(73*Math.PI/180),Math.cos(73*Math.PI/180))
const LOW=93,HIGH=345,EARTH=6371
/** Kilometres to the north of each curtain on a usual night and on a great one, its light, how deep it folds, and how far it breaks up into rays.
 * One in three hardly does. */
const SHEETS=[[430,-95,1,1.15,1],[560,75,1,.95,.12],[730,220,.75,1.3,.9],[375,-330,.3,.7,.8],[930,400,.7,1,.15]] as const
/** The curtain is not quite thin: some sheets beside each other, in kilometres, and the share of the light of each. */
const LEAVES=[[0,.34],[1.3,.27],[-1.5,.24],[3,.15]] as const

/** Uneven light along a line, from coarse to fine. Its small pictures keep rays that are finer than a pixel from flickering. */
function rayMap(){
  const wide=1024,roll=random(71),data=new Uint8Array(wide)
  for(let i=0;i<wide;i++)data[i]=Math.round(255*roll())
  const map=new DataTexture(data,wide,1,RedFormat,UnsignedByteType)
  map.wrapS=RepeatWrapping
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
/** `fine` keeps the smallest folds and rays, for which only the large picture has the pixels. */
export function createCurtains(leaves:number,fine:boolean){
  const age=number(),near=number(),lights=number(),seed=number(),rays=rayMap()
  const at=(s:F|Node<'float'>)=>texture(rays,vec2(s.div(1024),.5)).x as unknown as F
  const places:number[]=[],kinds:number[]=[],index:number[]=[]
  const some=LEAVES.slice(0,leaves),whole=some.reduce((sum,[,part])=>sum+part,0)
  for(const [which,[,,light,fold,rayed]] of SHEETS.entries())for(const [aside,share] of some){
    const from=places.length/3
    for(let i=0;i<=ALONG;i++)for(let j=0;j<=UP;j++){
      // More of the steps are low, where the light is bright and ends sharply.
      places.push(2*i/ALONG-1,(j/UP)**1.7,aside)
      kinds.push(which,light*share/whole,fold,rayed)
      if(i<ALONG&&j<UP){const a=from+i*(UP+1)+j,b=a+UP+1;index.push(a,b,a+1,a+1,b,b+1)}
    }
  }
  const shape=new BufferGeometry()
  shape.setAttribute('position',new BufferAttribute(new Float32Array(places),3))
  shape.setAttribute('kind',new BufferAttribute(new Float32Array(kinds),4))
  shape.setIndex(index)
  const kind=attribute<'vec4'>('kind','vec4'),which=kind.x
  const from=SHEETS.map(([usual,great],i)=>which.sub(i).abs().lessThan(.5).select(mix(usual,great,near),0) as unknown as F).reduce((sum,part)=>sum.add(part) as unknown as F)
  const own=which.mul(2.399).add(seed.mul(1.713))
  /** Where the foot of a sheet stands. Three folds of different length pass through each other, and the deep ones overlap. */
  const foot=(s:F)=>{
    const small=fine?1:.2,calm=smoothstep(-.5,.6,sin(s.div(150).add(own.mul(3)).add(age.mul(.007)))).mul(.8).add(.2).mul(kind.z).toVar()
    const a=s.div(74).add(own).add(age.mul(.017)).add(sin(s.div(171).add(own)).mul(1.1)).toVar()
    const b=s.div(21).sub(age.mul(.034)).add(own.mul(2)).add(sin(s.div(47).add(age.mul(.011))).mul(1.4)).toVar()
    const c=s.div(6.7).add(age.mul(.06)).add(own.mul(5)).add(sin(s.div(17)).mul(1.2)).toVar()
    const x=s.add(cos(a).mul(44).mul(calm)).add(cos(b).mul(17).mul(calm)).add(cos(c).mul(3.4*small).mul(calm))
    const z=from.negate().sub(sin(s.div(390).add(own).add(age.mul(.004))).mul(mix(38,95,near))).add(s.mul(s).mul(.00011)).add(sin(a).mul(52).mul(calm)).add(sin(b).mul(19).mul(calm)).add(sin(c).mul(3.6*small).mul(calm))
    return vec3(x,0,z)
  }
  const s=positionGeometry.x.mul(HALF),rise=positionGeometry.y
  const place=Fn(()=>{
    const p=foot(s).toVar(),next=foot(s.add(.6)).sub(p).toVar(),side=normalize(vec3(next.z.negate(),0,next.x))
    const h=mix(LOW,HIGH,rise),leaning=p.add(side.mul(positionGeometry.z)).add(FIELD.mul(h.sub(100).div(FIELD.y)))
    return vec3(leaning.x,h,leaning.z)
  })().toVarying('vCurtain') as unknown as V3
  const face=Fn(()=>normalize(cross(foot(s.add(.6)).sub(foot(s)),FIELD)))().toVarying('vCurtainFace') as unknown as V3
  const long=varying(s),height=varying(mix(LOW,HIGH,rise)),part=varying(kind),phase=varying(own)
  /** The ground falls away below a far curtain. */
  const seen=(p:V3)=>{const flat=dot(p.xz,p.xz);return vec3(p.x,p.y.sub(flat.div(2*EARTH)),p.z)}
  const material=new NodeMaterial()
  material.name='Northern lights'
  material.side=DoubleSide
  material.blending=AdditiveBlending
  material.transparent=true
  material.depthTest=material.depthWrite=false
  material.fog=false
  material.vertexNode=Fn(()=>{
    const d=normalize(seen(place)),flat=d.xz.div(max(.12,d.y.add(1))).div(EDGE)
    return vec4(flat.x,flat.y,0,1)
  })()
  material.fragmentNode=Fn(()=>{
    const p=seen(place).toVar(),d=normalize(p),n=normalize(face)
    // Where a fold turns away it fades over some pixels, or its edge would break up into beads.
    const facing=abs(dot(n,d)).toVar(),edge=fine?smoothstep(.4,5,facing.div(max(fwidth(facing),1e-5))):smoothstep(.03,.38,facing)
    const along=float(1).div(max(facing,.13)).mul(.34).mul(smoothstep(.01,.12,facing)).mul(edge).toVar()
    const l=long.toVar(),own=phase.mul(37)
    // Bright stretches wander slowly along the curtain.
    const surge=smoothstep(.28,.78,at(l.div(95).add(own).add(age.mul(.012)))).toVar()
    // Rays crowd in some places and stand far apart in others, and between their bundles lies calm light.
    const gather=l.add(at(l.div(27).add(own.mul(3)).add(age.mul(.008))).mul(34)).add(at(l.div(7.3).add(own.mul(7))).mul(9)).toVar()
    const bundle=smoothstep(.36,.7,at(l.div(31).add(own.mul(5)).sub(age.mul(.015))).mul(.65).add(at(l.div(11).add(own.mul(11))).mul(.35))).toVar()
    const broad=at(l.div(9).add(own).sub(age.mul(.035))),narrow=at(gather.div(3.1).add(own).add(age.mul(.05))),thin=!fine?float(.5):at(gather.div(.8).add(own).sub(age.mul(.04)))
    const ray=broad.mul(.36).add(narrow.mul(.44)).add(thin.mul(.2)).toVar(),torn=bundle.mul(part.w).toVar(),streaks=smoothstep(.3,.74,ray).mul(torn).toVar()
    // A strong ray reaches further up.
    const tall=mix(1,mix(.55,1.9,at(gather.div(6).add(own.mul(2)).sub(age.mul(.02)))),torn.mul(.8).add(.2)).mul(mix(.75,1.15,lights)).toVar(),h=height.toVar()
    const above=max(0,h.sub(107)).div(tall)
    const green=smoothstep(95,106,h).mul(exp(above.div(-27))).mul(mix(at(l.div(38).add(own.mul(9))).mul(.6).add(.5),streaks.mul(streaks).mul(1.9).add(.28),torn))
    const red=smoothstep(135,235,h).mul(exp(max(0,h.sub(225)).div(-60))).mul(mix(.55,1.1,broad)).mul(.21)
    const violet=smoothstep(93,96,h).mul(smoothstep(106,99,h)).mul(streaks).mul(surge).mul(.36)
    const light=vec3(.24,1,.27).mul(green).add(vec3(1,.09,.2).mul(red)).add(vec3(.85,.16,.75).mul(violet))
    const ends=smoothstep(1,.72,abs(l).div(HALF)),up=d.y
    // Low down the air takes the blue and then the green away.
    const clear=exp(vec3(.05,.085,.15).negate().div(max(up,.02).add(.02))).mul(smoothstep(-.005,.05,up))
    return vec4(light.mul(along).mul(mix(.14,1,surge)).mul(ends).mul(part.y).mul(lights).mul(clear),1)
  })()
  const mesh=new Mesh(shape,material),scene=new Scene()
  mesh.frustumCulled=false
  scene.background=new Color(0)
  scene.add(mesh)
  return {scene,age,near,lights,seed,dispose(){shape.dispose();material.dispose();rays.dispose()}}
}
