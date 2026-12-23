// A continuous reflection across the public faces. The differences between
// the panes come from the room and blind behind each one, in local space.
import * as T from 'three'
import {If,abs,atan,cameraPosition,clamp,dot,float,floor,fract,fwidth,min,mix,normalWorld,normalize,positionWorld,pow,reflect,sin,smoothstep,step,uv,vec3} from 'three/tsl'
import {dress} from '../../../render/dress.js'
import {seen} from '../../../render/gpu/lit.js'
import {number,steady} from '../../../render/gpu/nodes.js'

const one=float(1)
export function glazing(evening:ReturnType<typeof number>){
  const mat=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,
    specular:0x263031,shininess:47})
  return steady(dress(mat,{},seen(sum=>{
    const world=positionWorld,place=uv(),toEye=normalize(cameraPosition.sub(world)).toVar(),n=normalWorld
    const ray=reflect(toEye.negate(),n).toVar(),rise=ray.y,rim=pow(one.sub(clamp(dot(n,toEye),0,1)),3)
    const phi=atan(ray.z,ray.x).toVar(),blocks=floor(phi.mul(9))
    const top=fract(sin(blocks.mul(5.4)).mul(917.51)).mul(.16).add(.09).sub(world.y.mul(.003)).toVar()
    const sky=smoothstep(top.sub(.019),top.add(.011),rise).toVar(),horizon=one.sub(smoothstep(0,.54,abs(rise)))
    const mullion=fract(phi.mul(31.3)),band=fract(rise.mul(5).sub(world.y.mul(.038))).toVar()
    const grid=smoothstep(.04,.08,min(mullion,band)).mul(one.sub(smoothstep(.72,.79,band))).toVar()
    const mirror=mix(vec3(.020,.050,.064),vec3(.155,.285,.37).add(vec3(.17,.14,.12).mul(horizon)),sky)
      .add(mix(vec3(.033,.030,.023),vec3(.19,.109,.04),evening).mul(one.sub(sky)).mul(grid)).toVar()
    const variant=floor(place.x.mul(.5)).toVar(),pane=fract(place.x.mul(.5)).mul(2).toVar(),y=place.y
    const hash=fract(sin(variant.mul(84.2)).mul(4242.8)).toVar()
    const blind=one.sub(smoothstep(hash.mul(.27).add(.63),hash.mul(.26).add(.69),y)),interior=mix(.65,1,blind).mul(hash.mul(.36).add(.64))
    const cut=smoothstep(.03,.11,min(min(pane,one.sub(pane)),min(y,one.sub(y)))).toVar(),lit=step(.51,hash).toVar()
    const curtain=abs(n.z).greaterThan(.85).and(world.z.greaterThan(-281.5)).and(world.y.greaterThan(11.4))
    const sideDepth=clamp(dot(toEye,vec3(.998,0,-.052)).mul(.065),-.076,.076).toVar()
    const rib=pane.add(sideDepth).mul(19).toVar(),phase=one.sub(smoothstep(.1,.75,fwidth(rib)))
    const room=vec3(.52,.265,.092).mul(lit).mul(evening).mul(smoothstep(.03,.3,y).mul(.5).add(.5))
    const glow=rim.mul(.30).add(.22).add(smoothstep(.02,.4,rise).mul(.11))
    sum.assign(sum.mul(interior).add(room).mul(cut.mul(.31).add(.69)).add(mirror.mul(glow).mul(one.sub(evening.mul(.91)))))
    If(curtain,()=>{
      const fabric=sin(rib.mul(6.283)).mul(.071).add(sin(rib.mul(12.566).add(.42)).mul(.042)).mul(phase).add(1)
      const open=step(.81,hash).mul(.21).add(smoothstep(.73,.97,hash).mul(.053)).toVar()
      const drape=smoothstep(open,open.add(.021),abs(pane.sub(.46).add(sideDepth.mul(.5))))
      const rail=smoothstep(.22,.235,y).mul(one.sub(smoothstep(.784,.81,y)))
      const day=clamp(dot(n,normalize(vec3(.26,.65,.6))),0,1).mul(.44).add(.56)
      const fold=vec3(.39,.54,.48).mul(step(.23,hash).mul(.23).add(.77)).mul(fabric).mul(mix(1,.33,evening))
        .add(vec3(.53,.302,.128).mul(lit).mul(evening))
      const reveal=mix(vec3(.007,.026,.043),fold,drape)
      sum.assign(mix(sum.mul(.66),reveal.mul(day).mul(cut),rail.mul(.68)))
      sum.addAssign(mirror.mul(vec3(.07,.135,.21)).mul(grid.mul(.25).add(.75)))
    }).ElseIf(world.y.lessThan(10.88),()=>{
      const p=pane.add(sideDepth.mul(.77)).add(sin(variant.mul(5.3)).mul(.12)).toVar()
      const mull=step(.087,abs(p.sub(.38))),sale=step(.37,hash)
      const shelves=step(.71,y).mul(step(.17,abs(p.sub(.72))).mul(.27).add(.73))
      const bulbs=one.sub(smoothstep(.015,.081,abs(y.sub(.795)))).mul(one.sub(smoothstep(.006,.129,abs(p.sub(.44)))))
      sum.assign(sum.mul(.71).add(vec3(.086,.042,.016).mul(mull.add(lit)).mul(shelves.mul(.6).add(step(y,.305).mul(sale).mul(.33))))
        .add(vec3(.74,.50,.246).mul(bulbs).mul(lit)))
      sum.addAssign(vec3(.07,.074,.059).mul(grid).mul(one.sub(evening)).mul(.4))
    })
  })))
}

export function signage(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=256
  const p=canvas.getContext('2d')
  if(!p)throw new TypeError('Canvas 2D context unavailable')
  p.fillStyle='#fffcf1'
  p.textBaseline='middle'
  p.textAlign='left'
  p.save()
  p.font='bold 112px Arial,sans-serif'
  const first=p.measureText('ELIELIN').width
  p.font='112px Arial,sans-serif'
  p.scale(1000/(first+p.measureText('AUKIO 5').width),1)
  p.fillText('AUKIO 5',10+first,68)
  p.font='bold 112px Arial,sans-serif'
  p.fillText('ELIELIN',10,68)
  p.restore()
  p.font='bold 88px Arial,sans-serif'
  p.textAlign='center'
  p.fillText('CAFÉ',135,188)
  p.font='54px Arial,sans-serif'
  p.fillText('Elielinaukio 5 B',525,189)
  p.font='bold 84px Arial,sans-serif'
  p.fillText('5',956,190)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide,map,alphaTest:.32,toneMapped:false})
  return mat
}
