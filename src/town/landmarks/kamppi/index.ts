import {BufferAttribute,DoubleSide,MeshBasicMaterial} from 'three'
import {Fn,abs,cameraPosition,dot,float,floor,fract,fwidth,max,min,mix,modelWorldMatrixInverse,normalLocal,normalize,positionLocal,reflect,select,smoothstep,step,vec2,vec4,vec3} from 'three/tsl'
import {dress,ink,onMains,painted} from '../../../render/dress.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import {group,paint} from '../../../render/mesh.js'
import {packSurface} from '../../../render/packed.js'
import {Site} from './facade.js'
import {narinkka} from './narinkka.js'
import {urho} from './urho.js'

export const replacedIds=['b739782'] as const

// Opaque glazing, with a reflected skyline and light behind the glass.
// Both shift with the eye. No environment capture or transparency pass.
const dusk=number()
const view=Fn(()=>{
  const one=float(1),p=positionLocal,n=normalize(normalLocal).toVar()
  const e=normalize(modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz.sub(p)).toVar(),ray=reflect(e.negate(),n).toVar()
  const along=vec2(n.z,n.x.negate()).toVar(),incidence=abs(dot(n,e)).toVar(),a=dot(p.xz,along).toVar()
  const az=dot(ray.xz,along).mul(16).add(a.mul(.076)),tower=fract(floor(az).mul(.318)).toVar(),sky=smoothstep(.07,.1,ray.y.sub(tower.mul(.19)))
  const bay=vec2(a,p.y).sub(vec2(dot(e.xz,along),e.y).mul(2.6).div(max(.32,incidence))).div(vec2(4.1,3.8)).toVar()
  const band=fract(bay.y).toVar(),trim=abs(fract(bay.x).sub(.5)).toVar(),lit=step(.51,fract(dot(floor(bay),vec2(.367,.543)))).toVar()
  const shop=one.sub(step(select(p.x.greaterThan(-67.2).and(p.z.lessThan(79.5)),17.8,25.14),p.y)).toVar()
  const warm=mix(lit.mul(.48).add(.065),.58,shop).mul(smoothstep(.01,.12,trim))
  const lamp=step(.86,band).mul(step(band,.915)).mul(step(.15,trim)).mul(max(lit,shop))
  const city=painted.mul(tower.mul(.47).add(sky.mul(.79)).add(.28)).add(vec3(.09,.13,.16).mul(one.sub(incidence))).toVar()
  const room=vec3(1,.61,.3).mul(warm.mul(incidence.mul(.65).add(.18)).add(lamp.mul(.48))).toVar()
  return mix(city.add(room.mul(.16)),city.mul(.096).add(room),dusk)
})()
const glazing=()=>steady(dress(new MeshBasicMaterial({side:DoubleSide,vertexColors:true}),{colorNode:view}))

// Running bond on the red piers along Urho Kekkosen katu. Filter the
// horizontal beds and the short vertical joints separately at oblique angles.
const masonry=Fn(()=>{
  const p=positionLocal,uv=vec2(p.x.add(p.z).div(.285),p.y.div(.085)).toVar()
  const pixel=max(fwidth(uv),vec2(.0001)).toVar()
  uv.x.addAssign(floor(uv.y).mul(.5))
  const d=abs(fract(uv.add(.5)).sub(.5)),joint=vec2(.038,.125)
  const cover=min(joint.div(pixel),joint.add(pixel).mul(.5).sub(d).div(pixel).clamp(0,1))
  const lines=mix(cover,joint,smoothstep(vec2(.4),vec2(1),pixel))
  const tone=fract(dot(floor(uv),vec2(.387,.691))).sub(.5).mul(float(1).sub(smoothstep(.22,.91,max(pixel.x,pixel.y))))
  const clay=painted.mul(tone.mul(.55).add(.91))
  const brick=ink.r.greaterThan(ink.g.mul(2.4)).and(ink.g.greaterThan(.08))
  return select(brick,mix(clay,vec3(.39,.32,.26),max(lines.x,lines.y)),painted)
})()

export function createKamppi(quality=1,metroD=false){
  const root=group('Kampin keskus')
  // EPSG:3879 E 25496317.73, N 6673002.10. Local +u points towards
  // Narinkkatori and +v towards Urho Kekkosen katu. Heights are N2000.
  root.position.set(-682.27,0,-2.1)
  root.rotation.y=Math.atan2(44.48,65.88)
  const b=new Site(quality>0),hands=narinkka(b,metroD)
  urho(b,metroD)
  const body=dress(paint(),{colorNode:masonry}),glass=glazing()
  const light=onMains(new MeshBasicMaterial({side:DoubleSide,vertexColors:true}))
  const shell=b.shell.add(root,body,'Kamppi · tiili ja teräs',true)
  const panes=b.glass.add(root,glass,'Kamppi · lasi')
  const signs=b.lights.add(root,light,'Kamppi · opasteet ja kello')
  if(!shell||!panes||!signs)throw Error('Missing Kamppi geometry')
  for(const mesh of [shell,panes,signs])packSurface(mesh.geometry)
  signs.geometry.deleteAttribute('normal')
  const position=signs.geometry.getAttribute('position')
  if(!(position instanceof BufferAttribute))throw Error('Missing clock positions')
  const update=(n:number,seconds=0)=>{
    const t=Number.isFinite(n)?Math.min(1,Math.max(0,n)):0
    dusk.value=t
    body.emissive.setHex(0x7796b9).multiplyScalar(.042*t)
    light.color.setScalar(.91+.48*t)
    hands(position,seconds)
  }
  update(0)
  return {group:root,update,dispose(){
    root.removeFromParent()
    root.userData.dispose()
    body.dispose();glass.dispose();light.dispose()
  }}
}
