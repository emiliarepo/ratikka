import {AddEquation,BufferGeometry,CustomBlending,Float32BufferAttribute,Mesh,OneFactor,Vector3,ZeroFactor,type Matrix4} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,attribute,cos,float,floor,fract,fwidth,length,mix,normalize,positionGeometry,sin,smoothstep,step,uv,varying,vec2,vec3} from 'three/tsl'
import {openSky} from '../../render/gpu/lit.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {steady} from '../../render/gpu/nodes.js'
import {streetSun,windowSun} from '../../render/rainlight/shaders.js'
import {CabMaterial,beam,daylight,lamp,lampLight,place as p,streetShade,sun,sunLight,type Opening} from './light.js'
import {clearOf,shadeEdition} from './shade.js'

/** The glass over a screen: its size, and the frame in which it lies. */
export interface Pane {w:number;h:number;frame:Matrix4}
const one=float(1),facing=varying(attribute<'vec3'>('normal','vec3')),light=varying(daylight(positionGeometry,attribute<'vec3'>('normal','vec3')))

/** Marks of fingertips, some of them close together, at a place in metres. Their ridges run in arcs half a millimetre apart. */
const touched=Fn(([at]:[Node<'vec2'>])=>{
  const cell=floor(at.div(.021)).toVar(),a=speck(cell).mul(6.28).toVar(),off=vec2(speck(cell.add(7.3)),speck(cell.add(3.1))).sub(.5).mul(.006)
  const q=fract(at.div(.021)).sub(.5).mul(.021).sub(off).toVar(),r=vec2(q.x.mul(cos(a)).sub(q.y.mul(sin(a))),q.x.mul(sin(a)).add(q.y.mul(cos(a)))).toVar()
  const round=length(r.div(vec2(.0052,.0074))).toVar(),arc=length(r.add(vec2(grain(at.mul(420)).sub(.5).mul(.0011),.0045))).toVar()
  const fine=smoothstep(.16,.5,fwidth(arc).div(.0005)).oneMinus(),ridges=mix(float(.55),smoothstep(-.35,.5,sin(arc.mul(12566))),fine)
  return smoothstep(1.02,.62,round).mul(ridges).mul(step(mix(.98,.62,smoothstep(.45,.75,grain(cell.mul(.37)))),speck(cell.add(11.7)))).mul(grain(at.mul(310)).mul(.7).add(.45))
})

/** What light shows on the glass of the screens: a veil of dust, the marks of fingers, the trace of a cloth, and the shadow of all that stands before them. */
const film=Fn(()=>{
  const at=uv(),n=normalize(facing).toVar(),got=light.toVar()
  const direct=beam(p,n,sun,true).mul(windowSun).toVar(),passed=beam(p,n,lamp,true).toVar(),clear=vec2(1).toVar()
  If(direct.add(passed).greaterThan(.001),()=>{clear.assign(clearOf(p,n))})
  direct.mulAssign(clear.x)
  If(direct.greaterThan(.001),()=>{got.addAssign(sunLight().mul(direct).mul(streetShade(p)))})
  got.addAssign(lampLight().mul(passed).mul(clear.y))
  // Whoever cleaned them last wiped from side to side.
  const wiped=vec2(at.x.add(at.y.mul(.35)),at.y.sub(at.x.mul(.12))),cloth=smoothstep(.5,.95,grain(wiped.mul(vec2(7,560)))).mul(smoothstep(.3,.8,grain(at.mul(19))))
  const near=smoothstep(.0004,.0011,length(fwidth(at))).oneMinus(),grit=floor(at.mul(1900)).toVar(),dust=step(.988,speck(grit)).mul(speck(grit.add(5.1))).mul(near)
  return got.mul(touched(at).mul(.011).add(cloth.mul(.0035)).add(grain(at.mul(47)).mul(.0022)).add(dust.mul(.02)).add(.0022)).mul(mix(one,vec3(.93,.98,1.06),openSky))
})

/** All that lies on the glass of the screens, as one mesh. It adds its light to theirs. */
export function screenFilm(opening:Opening,panes:readonly Pane[]){
  const corners:number[]=[],normals:number[]=[],places:number[]=[],index:number[]=[],v=new Vector3(),n=6
  for(const [k,{w,h,frame}] of panes.entries())for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=(i/n-.5)*w,y=(j/n-.5)*h,own=corners.length/3
    corners.push(...v.set(x,y,.0036).applyMatrix4(frame).toArray())
    normals.push(...v.set(0,0,1).transformDirection(frame).toArray())
    // No two screens have the same marks.
    places.push(x+k*.777+5,y+k*.31+5)
    if(i&&j)index.push(own-n-2,own-n-1,own-1,own-1,own-n-1,own)
  }
  const geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(corners,3)).setAttribute('normal',new Float32BufferAttribute(normals,3))
    .setAttribute('uv',new Float32BufferAttribute(places,2)).setIndex(index),material=new CabMaterial(opening)
  material.colorNode=film()
  Object.assign(material,{transparent:true,depthWrite:false,fog:false,toneMapped:false,blending:CustomBlending,blendEquation:AddEquation,
    blendSrc:OneFactor,blendDst:OneFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor})
  const mesh=new Mesh(geometry,steady(material,streetSun.edition,shadeEdition))
  mesh.name='Screen film'
  mesh.renderOrder=9480
  return mesh
}
