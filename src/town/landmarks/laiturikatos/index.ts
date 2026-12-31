import {complete} from '../../../core/works.js'
import * as T from 'three'
import {abs,dot,float,materialEmissive,max,min,mod,positionLocal,vec3} from 'three/tsl'
import {dress} from '../../../render/dress.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import { batch, type Point3 } from './frame.js'
import { glazing } from './glass.js'
import { glassRoof } from './extent.js'

const iron=0x345765, petrol=0x286073, zinc=0x97b1b8, silver=0xd4dedb
const dark=0x223946, copper=0xbe9058, lead=0x516a78
const south=-53.3, cross=-65, {north}=glassRoof
const axes=[-79.6,-63.6,-47.6,-31.6,-15.6]
const ends=[cross,-81,-97,-113,-129,-145,-161,-177,-193,-209,north]
const sides=[-1,1]

export function createLaiturikatos(){return complete(laiturikatosSteps())}

export function* laiturikatosSteps() {
  const group=new T.Group(), columns: [x: number,z: number,radius: number][]=[]
  group.name='Päärautatieaseman laiturikatos'
  group.position.set(-200,0,-100)
  group.rotation.y=.052
  const dusk=number()
  const enamel=new T.MeshPhongMaterial({vertexColors:true,shininess:27,specular:0x354244})
  // Warm reflected light on the soffit above each suspended fixture.
  const {x,y,z}=positionLocal,dx=abs(mod(x.add(87.6),16).sub(8)),dz=min(abs(mod(z.add(81),16).sub(8)),abs(z.add(213.65)))
  const delta=vec3(dx.sub(1.52).mul(.69),y.sub(11.82).mul(.56),max(0,dz.sub(1.52)).mul(.57)),wash=float(1).div(dot(delta,delta).add(1))
  steady(dress(enamel,{emissiveNode:materialEmissive.add(vec3(.69,.46,.214).mul(dusk.mul(wash).mul(wash)))}))
  const opal=new T.MeshBasicMaterial()
  const frame=batch(group,enamel), lights=batch(group,opal), glass=batch(group,glazing(dusk))
  // Only substantial silhouettes enter the sun's shadow map.
  const primary=batch(group,enamel)
  const {box,tube}=frame

  function pillar(x: number,z: number) {
    columns.push([x,z,.46])
    function drum(a: number,b: number,w: number,color: number,end=w) {
      primary.tube([x,a,z],[x,b,z],w,color,12,end)
    }
    drum(4.09,4.27,.82,dark,.75)
    drum(4.27,4.96,.75,lead,.61)
    drum(4.96,5.04,.61,copper)
    drum(5.04,11.38,.61,petrol,.48)
    drum(11.38,11.65,.48,iron,.78)
    const top=z===cross?16.84:13.33
    drum(11.65,top,.51,iron)
    for (const y of [5.12,10.65,11.7]) drum(y,y+.09,.66,zinc)
    // Downpipe held in two straps on the yard side of the mast.
    tube([x,4.1,z-.36],[x,13.4,z-.36],.125,lead,6)
    for (const s of sides) {
      tube([x,11.53,z],[x+s*2.08,13.39,z],.18,zinc,6)
      if (z!==cross || s<0) tube([x,10.69,z],[x,12.19,z+s*2.6],.14,iron,6)
    }
    box(x,13.31,z,4.49,.22,.38,iron)
  }

  function* spine(x: number) {
    const length=cross-north, mid=(cross+north)/2
    primary.box(x,13.59,mid,4.48,.25,length,lead)
    box(x,12.23,mid,.33,.23,length,iron)
    for (const s of sides) {
      const edge=x+s*2.13
      box(edge,13.39,mid,.29,.45,length,dark)
      box(edge,13.69,mid,.28,.14,length,silver)
      box(edge,12.25,mid,.17,.17,length,zinc)
      box(x+s*.87,13.75,mid,.1,.11,length,zinc)
      tube([x+s*.43,12.5,cross],[x+s*.43,12.5,north],.13,copper,6)
      for (let i=0;i<ends.length-1;i++) {
        yield
        const a=ends[i], step=(ends[i+1]-a)/(i===9?4:8)
        for (let j=0;j<(i===9?4:8);j++) {
          const z=a+step*j
          tube([edge,j%2?13.36:12.25,z],[edge,j%2?12.25:13.36,z+step],.089,zinc)
          tube([edge,13.34,z],[x,12.23,z+step*(j%2?-1:1)],.108,iron)
        }
        const z=(ends[i+1]+a)/2, lamp=x+s*1.52
        for (const d of sides) tube([lamp,13.49,z+d*1.4],[lamp,11.87,z+d*1.4],.055,iron)
        box(lamp,11.84,z,.48,.18,3.54,dark)
        lights.box(lamp,11.72,z,.36,.09,3.36)
      }
    }
    for (const z of ends.slice(0,-1)) {
      if (x!==axes[2] || z!==cross) pillar(x,z)
    }
    for (const z of [cross,north]) {
      const dir=z===north?-1:1
      box(x,12.83,z,4.45,1.3,.14,dark)
      for (let j=0;j<5;j++) box(x,12.47+j*.19,z+dir*.1,4.14,.074,.1,zinc)
      box(x,12.23,z+dir*.09,4.47,.11,.14,copper)
      for (const s of sides) box(x+s*1.86,12.85,z+dir*.16,.115,1.2,.09,iron)
    }
  }

  function* vault(x: number) {
    // Circular segment. The lower chord curves more gently than the glass.
    const point=(i: number,z: number,drop=0): Point3=>{
      const dx=(i-6)*.96
      return [x+dx,7.44+Math.sqrt(70.56-dx*dx)-drop,z]
    }
    for (let i=0;i<12;i++) {
      const a=i/2,b=a+.5
      glass.quad(point(i,cross),point(i+1,cross),point(i+1,north),point(i,north),
        null,[a,0,b,0,b,76,a,76])
      if (i%2===0 && i) primary.tube(point(i,cross,.09),point(i,north,.09),.095,zinc)
    }
    for (const z of ends) {
      yield
      const end=z===cross||z===north
      for (let i=0;i<12;i++) {
        const a=point(i,z,.18), b=point(i+1,z,.18)
        const c=point(i,z,1.22), d=point(i+1,z,1.22)
        primary.tube(a,b,.17,iron)
        tube(c,d,.126,silver)
        tube(i%2?a:c,i%2?d:b,.083,zinc)
        if (i%2===0) tube(a,c,.065,iron)
        if (end) {
          const u=point(i,z),v=point(i+1,z)
          glass.quad(u,v,[v[0],12.2,z],[u[0],12.2,z],null,
            [i,u[1]-12.2,i+1,v[1]-12.2,i+1,0,i,0])
          tube([u[0],12.2,z],a,.09,iron)
        }
      }
      tube([x-5.86,12.19,z],[x+5.86,12.19,z],.15,zinc,6)
      for (const s of sides) {
        tube([x,12.19,z],point(6+s*3,z,1.22),.062,iron)
        tube([x+2.88*s,12.19,z],point(6+3*s,z,1.22),.063,zinc)
      }
    }
    for (let j=1;j<ends.length;j++) {
      const z=(ends[j]+ends[j-1])/2
      for (let i=0;i<12;i++) primary.tube(point(i,z,.09),point(i+1,z,.09),.102,iron)
      for (const s of sides) {
        tube(point(6,ends[j-1],.2),point(6+s*6,z,.18),.064,zinc)
        tube(point(6,ends[j],.2),point(6+s*6,z,.18),.064,zinc)
      }
    }
  }

  for (const x of axes) yield* spine(x)
  for (const x of axes.slice(0,4)) yield* vault(x+8)

  // High transverse light over the departure concourse.
  const {west,east}=glassRoof
  for (let i=0;i<8;i++) {
    const z=south+(cross-south)*i/8, next=z+(cross-south)/8
    const h=(t: number)=>15.14+.145*(south-t)+.54*Math.sin(Math.PI*(t-south)/(cross-south))
    glass.quad([west,h(z),z],[east,h(z),z],[east,h(next),next],[west,h(next),next],
      null,[0,i,36,i,36,i+1,0,i+1])
    primary.tube([west,h(z)-.12,z],[east,h(z)-.12,z],.135,iron)
    for (let k=0;k<=18;k++) {
      const x=west+(east-west)*k/18
      primary.tube([x,h(z)-.1,z],[x,h(next)-.1,next],.135,zinc)
    }
  }
  // Carry the central valley over the unobstructed main entrance.
  tube([axes[1],13.97,cross],[axes[3],13.97,cross],.29,iron,8)
  for (const s of sides) {
    const x=axes[2]+s*1.66
    tube([x,13.43,cross],[x,16.7,cross],.21,zinc,8)
    tube([axes[2],13.97,cross],[axes[2]+s*16,16.71,cross],.16,silver,6)
    for (let i=1;i<=7;i++) {
      const p=axes[2]+s*2*i
      tube([p,13.97,cross],[p,16.71,cross],.104,iron)
    }
  }
  for (let i=0;i<4;i++) {
    const x=axes[i]
    tube([x,16.71,cross],[x+16,16.71,cross],.31,iron,8)
    for (let j=0;j<8;j++) {
      const p=x+j*2
      const y=(t: number)=>15.46+.019*(t-x-8)**2
      tube([p,y(p),cross],[p+2,y(p+2),cross],.092,zinc)
      tube([p,16.71,cross],[p,y(p),cross],.064,iron)
      if (j===0||j===4) lights.box(p+1,16.51,cross,1.85,.115,.26)
    }
  }
  (yield* primary.finishing()).castShadow=true
  yield* frame.finishing()
  yield* lights.finishing()
  // Glass casts no shadow, but it keeps the rain off.
  ;(yield* glass.finishing()).userData.roof=true
  function update({night=0}: {night?: number}={}) {
    dusk.value=night
    opal.color.setRGB(1+night*1.5,.89+night,.68+night*.49)
    enamel.emissive.setRGB(.026*night,.047*night,.057*night)
  }
  function dispose() {
    group.removeFromParent()
    const meshes=group.children.filter(child=>child instanceof T.Mesh)
    for (const mesh of meshes) mesh.geometry.dispose()
    for (const mat of new Set(meshes.map(m=>m.material))) {
      if (mat instanceof T.Material) mat.dispose()
    }
  }
  update()
  return {group,columns,update,dispose}
}
