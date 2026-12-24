import type {MeshLambertMaterial} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,abs,cos,dot,float,floor,fract,fwidth,materialEmissive,max,mix,positionLocal,pow,property,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {dress,ink,painted} from '../../../render/dress.js'
import {number,steady} from '../../../render/gpu/nodes.js'

const one=float(1),dusk=number(),local=positionLocal,glow=property('vec3','hallGlow')

// Light falling down the walls from the under-eave fittings, with separate
// pools for the entrance piers. Keep the rig local to the building.
const wall=(plain:boolean)=>Fn(()=>{
  const p=abs(local).toVar(),y=p.y,colour=painted.toVar()
  const endWall=smoothstep(42.15,42.57,p.z).toVar(),transept=one.sub(smoothstep(5.52,5.75,p.z)).toVar(),street=smoothstep(7.7,8,p.x).toVar()
  const doorway=max(transept.mul(street),endWall),pier=abs(mix(p.z,p.x,endWall).sub(2.03)).toVar()
  const spots=one.div(pier.mul(pier).mul(.91).add(pow(abs(y.sub(6.64)).mul(.57),2)).add(1))
  const flood=spots.mul(.92).add(float(.45).div(pow(abs(y.sub(11.35)),2).add(1))).add(.25)
  const eaves=cos(p.z.sub(7.11).mul(1.02)).mul(.23).add(.47),falloff=one.sub(smoothstep(0,4.45,abs(y.sub(6.23))))
  const wash=mix(street.mul(eaves).mul(falloff),flood,doorway)
  if(plain){
    // Carry the brick coursing over the returns and the red arch stones.
    const red=step(colour.g.mul(2.9),colour.r).mul(step(.083,colour.r))
    const uv=vec2(local.x.add(local.z).mul(4.85),y.mul(12.98)).toVar()
    uv.x.addAssign(floor(uv.y).mul(.5))
    const aa=max(vec2(.001),fwidth(uv)).toVar(),grout=one.sub(smoothstep(vec2(0),aa.add(.081),abs(fract(uv.add(.5)).sub(.5)))).toVar()
    const block=sin(dot(floor(uv),vec2(4.21,.86)))
    colour.mulAssign(red.mul(one.sub(smoothstep(.26,.64,aa.y))).mul(max(grout.x,grout.y).mul(.145).add(block.mul(.066))).add(1))
  }
  // Darker courses below the drip line, under the eaves and by the piers.
  const grime=sin(p.z.mul(1.81)).mul(.3).add(sin(p.z.mul(4.5).sub(y.mul(.81))).mul(.2)).add(.5).toVar()
  colour.mulAssign(mix(grime.mul(.2).add(.54),1,smoothstep(2.21,grime.mul(.96).add(3.54),y)))
  const side=street.mul(one.sub(max(endWall,transept)))
  const cornice=one.sub(smoothstep(0,.38,abs(y.sub(6.73)))),reveal=one.sub(smoothstep(0,.31,abs(p.z.sub(5.67))))
  colour.mulAssign(one.sub(side.mul(cornice.mul(.35).add(reveal.mul(.25)))))
  glow.assign(colour.mul(vec3(1,.817,.57)).mul(dusk.mul(wash).add(.036)))
  return colour
})()
const plain=wall(true),bonded=wall(false)
const u=local.x.add(local.z)
const pane=Fn(()=>{
  const post=smoothstep(.013,.099,abs(fract(u.mul(.31)).sub(.47)))
  const vault=smoothstep(.01,.12,abs(fract(local.y.add(u.mul(.13)).mul(.33)).sub(.41))).mul(.38).add(.62)
  const sky=smoothstep(.09,.83,sin(u.mul(1.1).add(local.y.mul(.44))).mul(.48).add(.5)).toVar()
  const shade=post.mul(.44).add(.56).toVar(),counter=one.sub(smoothstep(3.21,3.98,local.y))
  const lit=ink.g.mul(1.6).add(sin(u.mul(1.1)).mul(.23)).add(.34)
  glow.assign(materialEmissive.mul(shade).mul(lit).mul(vault).mul(one.sub(counter.mul(.6))).add(vec3(.039,.065,.09).mul(sky).mul(shade)))
  return painted.mul(shade).mul(sky.mul(.87).add(.69))
})()

export function lighting(walls:MeshLambertMaterial[],glass:MeshLambertMaterial){
  const emissiveNode:Node<'vec3'>=materialEmissive.add(glow)
  for(const material of walls)steady(dress(material,{colorNode:material.map?bonded:plain,emissiveNode}))
  steady(dress(glass,{colorNode:pane,emissiveNode:glow}),dusk)
  return (night:number)=>{
    dusk.value=night
    glass.emissive.setHex(0xffcb8a).multiplyScalar(.016+.89*night)
  }
}
