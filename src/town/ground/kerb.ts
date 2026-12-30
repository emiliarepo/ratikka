import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,bool,cameraPosition,dot,float,floor,fract,ivec2,max,min,mix,normalize,select,smoothstep,step,vec2,vec3,vec4} from 'three/tsl'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Metres that a pavement stands above the street, and that its stone is wide. */
const HEIGHT=.11,STONE=.17
/** Metres to either side of a kerb within which the edge map knows how far it is. */
const KNOWN=.48
/** Metres of a stone, between two lines of the grid of the world. Along a slanting street it is longer. */
const LENGTH=.94
/** Metres from the eye at which a kerb is as thin as a pixel. */
const FAR=160

/** Metres from the kerb, less than zero on the street, and which way they grow. It ends at `KNOWN`. */
function distanceTo(land:TextureNode,edges:TextureNode,uv:V2,factor:F){
  const grid=uv.add(.5).toVar(),at=ivec2(floor(grid)).toVar(),f=fract(grid).toVar()
  const four=(map:TextureNode,channel:'r'|'a')=>{
    const one=(x:number,y:number)=>(map.load(at.add(ivec2(x,y))) as unknown as V4)[channel]
    return vec4(one(0,0),one(1,0),one(1,1),one(0,1)).mul(255)
  }
  const ids=floor(four(land,'r').add(.5)).toVar(),is=(id:number)=>step(abs(ids.sub(id)),vec4(.5))
  const side=vec4(1).sub(is(7).add(is(22)).add(is(25)).mul(2)),near=four(edges,'a').toVar()
  const away=side.mul(vec4(1).sub(near.div(128))).mul(KNOWN).toVar()
  const top=mix(away.x,away.y,f.x),bottom=mix(away.w,away.z,f.x)
  return {away:mix(top,bottom,f.y).toVar(),near:max(max(near.x,near.y),max(near.z,near.w)).greaterThan(0),
    grows:vec2(mix(away.y.sub(away.x),away.z.sub(away.w),f.y),bottom.sub(top)).mul(factor).toVar()}
}

export interface Kerb {
  /** Metres from the kerb, less than zero on the street. */
  away:F
  /** The share of the pixel that is stone, and the share that is the upright face of it. */
  stone:F;face:F
  /** The share of the sun that the stone keeps from the street beside it. */
  shade:F
  colour:V3
  /** Which way the face looks. */
  lean:V2
}
/** The stones between street and pavement, 11 cm high. The ground is flat there, and everybody walks on it as it is. So this asks where the line
 * from the eye would meet the top of the stone or its face, and paints that. Seen from the pavement a kerb shows only its top. */
export function kerbStones({land,edges,uv,origin,p,height,across,down,dry,reach,sun,speck,patina,fines,chance}:{land:TextureNode;edges:TextureNode;uv:V2;origin:V3;p:V2;height:F
  across:V2;down:V2;dry:F;reach:F;sun:V3;speck:F;patina:F;fines:V3;chance:(cell:V2)=>F}):Kerb{
  const away=float(-KNOWN).toVar(),stone=float(0).toVar(),face=float(0).toVar(),shade=float(0).toVar(),colour=vec3(0).toVar(),lean=vec2(0).toVar()
  // As far above the ground, the line from the eye is this much closer.
  const shift=p.sub(cameraPosition.xz).mul(HEIGHT).div(cameraPosition.y.sub(height).max(HEIGHT*3)).toVar()
  const near=bool(false).toVar(),grows=vec2(0).toVar(),k0=float(-KNOWN).toVar(),k1=float(-KNOWN).toVar()
  If(dry.greaterThan(0).and(reach.lessThan(FAR)),()=>{
    const seen=(part:number)=>distanceTo(land,edges,uv.sub(shift.mul(origin.z).mul(part)).max(vec2(0)),origin.z)
    const low=seen(0),high=seen(1)
    near.assign(low.near.or(high.near))
    grows.assign(select(low.near,low.grows,high.grows))
    k0.assign(low.away)
    k1.assign(high.away)
    // Far off it is a long way from the one to the other, and the kerb may lie between them.
    If(near.not().and(k0.mul(k1).lessThan(0)),()=>{
      const middle=seen(.5)
      near.assign(middle.near)
      grows.assign(middle.grows)
    })
    away.assign(k0)
  })
  If(near,()=>{
    const way=normalize(grows.add(vec2(1e-5,0))).toVar()
    // One coordinate of the world counts the stones, so that no small turn of the kerb moves them.
    const along=select(abs(way.x).greaterThan(abs(way.y)),p.y,p.x).div(LENGTH).toVar(),own=floor(along).toVar(),lot=chance(vec2(own,floor(p.x.add(p.y).div(64)))).toVar()
    const ahead=max(abs(select(abs(way.x).greaterThan(abs(way.y)),across.y,across.x)),abs(select(abs(way.x).greaterThan(abs(way.y)),down.y,down.x))).div(LENGTH).toVar()
    const end=float(.5).sub(abs(fract(along).sub(.5))).toVar()
    // No two stones were set in quite the same line, and ploughs break pieces off their edges and ends.
    const chip=smoothstep(.64,.8,speck.add(smoothstep(.12,.01,end).mul(.2))).mul(.026)
    const off=lot.sub(.5).mul(.016).sub(chip).toVar()
    const pixel=max(abs(dot(way,across)).add(abs(dot(way,down))),.002).toVar(),share=(d:F)=>d.div(pixel).add(.5).clamp(0,1)
    k0.addAssign(off)
    k1.assign(min(k0,k1.add(off)))
    const top=share(k1).sub(share(k1.sub(STONE))).toVar()
    face.assign(share(k0).sub(share(k1)).max(0))
    stone.assign(top.add(face).min(1))
    // Granite, each stone a little different, with a dark joint after it.
    const joint=smoothstep(.006,.016,end).oneMinus().max(0).mul(smoothstep(.02,.12,ahead).oneMinus())
    const granite=mix(vec3(.31,.285,.262),vec3(.37,.325,.285),lot).mul(lot.mul(7.3).fract().mul(.34).add(.8)).mul(fines.r.sub(.5).mul(.7).add(speck.sub(.5).mul(.28)).add(1))
    // Up the face: water and dirt splash on its foot, and tyres rub black on it.
    const up=k0.div(k0.sub(k1).max(.001)).clamp(0,1),splash=smoothstep(.1,.75,up.add(speck.sub(.5).mul(.5))).oneMinus()
    const rubbed=smoothstep(.5,.72,patina).mul(smoothstep(.3,.7,up)).mul(smoothstep(.35,.7,speck))
    const wall=mix(granite.mul(.86),vec3(.085,.074,.062),splash.mul(.72).max(rubbed.mul(.62)))
    colour.assign(mix(granite,wall,face.div(stone.max(.001))).mul(joint.mul(-.72).add(1)))
    lean.assign(way.mul(-7))
    // The sun has to come over the stone to reach the street beside it.
    const reached=away.add(dot(way,sun.xz).mul(HEIGHT).div(max(sun.y,.06)))
    shade.assign(share(reached).mul(share(away).oneMinus()))
  })
  return {away,stone,face,shade,colour,lean}
}

/** What lies at the foot of a kerb: sand of the winter in tongues of its own width, damp dirt right at the stone, and weeds in some joints. */
export function gutterDirt(albedo:V3,{away,patina,scatter,speck,fines,dry}:{away:F;patina:F;scatter:F;speck:F;fines:V3;dry:F}){
  const wide=patina.mul(.34).add(scatter.mul(.22)).sub(.1).max(.03).toVar(),here=smoothstep(-KNOWN+.01,-.4,away).toVar()
  const sand=smoothstep(wide.negate(),wide.mul(-.25),away.add(speck.sub(.5).mul(.13))).mul(here).mul(smoothstep(.3,.62,fines.g.mul(.5).add(speck.mul(.5)))).toVar()
  const dirt=smoothstep(-.1,-.012,away.add(speck.sub(.5).mul(.05)))
  const weed=smoothstep(-.075,-.02,away).mul(smoothstep(.62,.7,patina.mul(.5).add(speck.mul(.5)))).mul(smoothstep(.4,.6,fines.b))
  const pale=vec3(.215,.186,.146).mul(fines.r.mul(.7).add(.65))
  const covered=mix(mix(albedo,pale.mul(mix(.5,1,dry)),sand.mul(.72)),vec3(.045,.039,.032),dirt.mul(.78))
  return mix(covered,vec3(.07,.105,.03).mul(fines.g.add(.6)),weed)
}
