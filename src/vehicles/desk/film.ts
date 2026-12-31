import {AddEquation,BufferGeometry,CustomBlending,Float32BufferAttribute,Mesh,OneFactor,Vector3,ZeroFactor,type Matrix4} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,attribute,cos,float,floor,fract,fwidth,length,max,mix,normalize,positionGeometry,reflect,sin,smoothstep,step,uv,varying,vec2,vec3} from 'three/tsl'
import {openSky} from '../../render/gpu/lit.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {initialLevel} from '../../render/levels.js'
import {drawLater} from '../../render/optics/later.js'
import {steady} from '../../render/gpu/nodes.js'
import {streetSun,tones,windowSun} from '../../render/rainlight/shaders.js'
import {CabMaterial,aged,beam,daylight,eye,held,lamp,leaves,lampLight,place as p,skyLight,streetShade,sun,sunLight,type Opening} from './light.js'
import {clearOf,shadeEdition} from './shade.js'

/** The glass over a screen or a dial: its size, and the frame in which it lies. */
export interface Pane {w:number;h:number;frame:Matrix4;/** The glass of a dial. */round?:boolean}
const one=float(1),facing=varying(attribute<'vec3'>('normal','vec3')),light=varying(daylight(positionGeometry,attribute<'vec3'>('normal','vec3')))

/** Marks of fingertips, some of them close together, at a place in metres. Their ridges run in arcs half a millimetre apart. */
export const touched=Fn(([at]:[Node<'vec2'>])=>{
  const cell=floor(at.div(.021)).toVar(),a=speck(cell).mul(6.28).toVar(),off=vec2(speck(cell.add(7.3)),speck(cell.add(3.1))).sub(.5).mul(.006)
  const q=fract(at.div(.021)).sub(.5).mul(.021).sub(off).toVar(),r=vec2(q.x.mul(cos(a)).sub(q.y.mul(sin(a))),q.x.mul(sin(a)).add(q.y.mul(cos(a)))).toVar()
  const round=length(r.div(vec2(.0052,.0074))).toVar(),arc=length(r.add(vec2(grain(at.mul(420)).sub(.5).mul(.0011),.0045))).toVar()
  const fine=smoothstep(.16,.5,fwidth(arc).div(.0005)).oneMinus(),ridges=mix(float(.55),smoothstep(-.35,.5,sin(arc.mul(12566))),fine)
  return smoothstep(1.02,.62,round).mul(ridges).mul(step(mix(.98,.62,smoothstep(.45,.75,grain(cell.mul(.37)))),speck(cell.add(11.7)))).mul(grain(at.mul(310)).mul(.7).add(.45))
})

/** What the glass of a screen mirrors: the pale ceiling of the cab with its lamp, the head and the shoulders of the driver dark before it, and the side windows.
 * It is a dull coat that spreads all of this a little, so nothing in it has an edge and the picture below stays easy to read. */
const room=Fn(([n]:[Node<'vec3'>])=>{
  const view=normalize(eye.sub(p)).toVar(),ray=reflect(view.negate(),n).toVar(),face=n.dot(view).clamp(0,1),glass=face.oneMinus().pow(5).mul(.96).add(.04).toVar()
  const up=float(2.6).sub(p.y).div(ray.y.max(.05)).toVar(),above=p.add(ray.mul(up)).toVar()
  const lining=smoothstep(3.4,1,above.z).mul(.55).add(.3).mul(smoothstep(.02,.3,ray.y)),panel=smoothstep(.24,.14,above.x.abs()).mul(smoothstep(.14,.05,above.z.sub(1.15).abs()))
  // How far the ray passes from the head, and from the shoulders below it.
  const to=eye.sub(p).add(vec3(0,.02,.09)).toVar(),along=to.dot(ray).max(0).toVar(),off=ray.mul(along).sub(to).toVar()
  const head=smoothstep(.075,.15,length(off.div(vec3(.85,1.15,1)))),low=smoothstep(.1,.26,length(off.add(vec3(0,.33,0)).div(vec3(1.9,1,1))))
  const out=leaves(p,ray,float(.07)),day=vec3(tones.horizon).mul(.34).add(vec3(.16,.13,.09).mul(windowSun)).mul(openSky).mul(held)
  // Behind the driver the door to the saloon has a pane, and its light falls on the screens around the dark shape of whoever sits there.
  const back=float(2.12).sub(p.z).div(ray.z.max(.05)).toVar(),door=p.add(ray.mul(back)).toVar()
  const pale=smoothstep(.62,.5,door.x.sub(.12).abs()).mul(smoothstep(1.28,1.42,door.y)).mul(smoothstep(2.32,2.16,door.y)).mul(smoothstep(.005,.05,door.x.sub(.12).abs())).mul(door.y.sub(1.3).mul(.5).add(.55))
  const inside=day.mul(.8).add(vec3(.02,.017,.013)).mul(lining).mul(panel.mul(.5).add(1)).add(day.mul(2.1).mul(pale)).mul(head.mul(.8).add(.2)).mul(low.mul(.75).add(.25))
  // By day the sky comes in from everywhere above and lies softly on the glass, more towards its top.
  return inside.add(day.mul(2.6).mul(max(out.x,out.y)).mul(head)).add(day.mul(.6).mul(skyLight).mul(smoothstep(0,.6,ray.y)).mul(head)).mul(glass).mul(mix(1,2,skyLight.mul(openSky)))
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
  // The sun on the coat is a broad pale patch around the place where a mirror would show it.
  const view=normalize(eye.sub(p)).toVar(),spread=(ray:Node<'vec3'>)=>{
    const k=normalize(view.add(ray)).dot(n).max(0).toVar()
    return float(.05).div(k.mul(k).mul(-.95).add(1).pow2()).mul(.011)
  }
  const patch=sunLight().mul(direct).mul(spread(sun)).add(lampLight().mul(passed).mul(clear.y).mul(spread(lamp)))
  // An old desk has clear glass and not that coat, and its display must stay readable in the sun.
  return room(n).mul(aged.mul(-.35).add(1)).add(patch.mul(aged.mul(-.8).add(1))).add(got.mul(touched(at).mul(.026).add(cloth.mul(.008)).add(grain(at.mul(47)).mul(.0045)).add(dust.mul(.05)).add(.004)).mul(mix(one,vec3(.93,.98,1.06),openSky)))
})

/** All that lies on the glass of the screens, as one mesh. It adds its light to theirs. */
export function screenFilm(opening:Opening,panes:readonly Pane[]){
  const corners:number[]=[],normals:number[]=[],places:number[]=[],index:number[]=[],v=new Vector3(),n=6
  for(const [k,{w,h,frame,round}] of panes.entries())for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const a=i/n*2-1,b=j/n*2-1,own=corners.length/3,x=a*w/2*(round?Math.sqrt(1-b*b/2):1),y=b*h/2*(round?Math.sqrt(1-a*a/2):1)
    corners.push(...v.set(x,y,.0036).applyMatrix4(frame).toArray())
    normals.push(...v.set(0,0,1).transformDirection(frame).toArray())
    // No two screens have the same marks.
    places.push(x+k*.777+5,y+k*.31+5)
    if(i&&j)index.push(own-n-2,own-n-1,own-1,own-1,own-n-1,own)
  }
  const geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(corners,3)).setAttribute('normal',new Float32BufferAttribute(normals,3))
    .setAttribute('uv',new Float32BufferAttribute(places,2)).setIndex(index),shown=(light:Node<'vec3'>)=>{
    const material=new CabMaterial(opening)
    material.colorNode=light
    return steady(Object.assign(material,{transparent:true,depthWrite:false,fog:false,toneMapped:false,blending:CustomBlending,blendEquation:AddEquation,
      blendSrc:OneFactor,blendDst:OneFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor}),streetSun.edition,shadeEdition)
  }
  const mesh=new Mesh(geometry,shown(film()))
  mesh.name='Screen film'
  mesh.renderOrder=9480
  return initialLevel.passes===3?drawLater(mesh,({open,gain})=>shown(film().mul(gain).mul(open)),true):mesh
}
