import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,abs,attribute,clamp,dot,float,floor,fract,length,materialColor,max,mix,positionGeometry,sin,smoothstep,step,texture,varying,vec2,vec3,vec4} from 'three/tsl'
import {dress} from '../../render/dress.js'
import {matrix,number,pair} from '../../render/gpu/nodes.js'

type V2=Node<'vec2'>
const speck=Fn(([p]:[V2])=>{
  const q=fract(p.mul(vec2(123.34,456.21))).toVar()
  q.addAssign(dot(q,q.add(45.32)))
  return fract(q.x.mul(q.y))
}) as unknown as (p:V2)=>Node<'float'>
const cloud=Fn(([p]:[V2])=>{
  const i=floor(p).toVar(),f=fract(p).toVar(),u=f.mul(f).mul(float(3).sub(f.mul(2))).toVar()
  return mix(mix(speck(i),speck(i.add(vec2(1,0))),u.x),mix(speck(i.add(vec2(0,1))),speck(i.add(1)),u.x),u.y)
}) as unknown as (p:V2)=>Node<'float'>

/** Steam on the inside of windows. A pane keeps its own shape and takes this instead of glass. */
export function createFog(){
  const shared={fogged:number(),clock:number(),shine:number(1)},made:T.Material[]=[]
  const {fogged,clock,shine}=shared,one=float(1)
  const steamed=(front?:T.Matrix4,wipe:readonly [number,number]=[0,-99])=>Fn(()=>{
    const point=varying(positionGeometry),along=point.z.add(point.x.mul(.83)).toVar(),high=point.y,at=vec2(along,high).toVar()
    // The glass steams up from the bottom and the edges, in patches.
    const patches=cloud(at.mul(vec2(2.1,1.7)).add(7)).mul(.45).add(clamp(high.sub(1.2).div(1.4),0,1).mul(.35)).add(cloud(at.mul(9)).mul(.2))
    const mist=clamp(fogged.mul(1.75).sub(patches.mul(.75)),0,1)
    // Beads that grow, run down and leave a clear track.
    const lane=floor(along.mul(19)).toVar(),dice=speck(vec2(lane,3)).toVar()
    const side=abs(fract(along.mul(19)).sub(.5).add(sin(high.mul(13).add(dice.mul(40))).mul(.18))).toVar()
    const fall=fract(high.mul(.31).add(clock.mul(dice.mul(.035).add(.018))).add(dice.mul(7))).toVar()
    const track=step(.66,dice).mul(one.sub(smoothstep(.1,.24,side))).mul(smoothstep(0,.03,fall)).mul(one.sub(smoothstep(.3,.62,fall)))
    const bead=step(.66,dice).mul(one.sub(smoothstep(0,.3,length(vec2(side,fall.mul(9).sub(.12))))))
    // Somebody has drawn a face here and there.
    const face=vec2(fract(along.div(3.7)).sub(.5).mul(3.7).add(sin(high.mul(31)).mul(.03)),high.sub(1.72)).toVar()
    const line=cloud(at.mul(60)).mul(.004).add(.013).toVar(),stroke=(d:Node<'float'>)=>one.sub(smoothstep(line,line.add(.012),d))
    const eyes=stroke(length(vec2(max(0,abs(face.y.sub(.045)).sub(.022)),abs(face.x).sub(.055))))
    const mouth=step(face.y,-.02).mul(stroke(abs(length(face.sub(vec2(0,.02))).sub(.095))))
    const drawn=max(stroke(abs(length(face).sub(.155))),eyes,mouth).mul(step(.42,speck(vec2(floor(along.div(3.7)),9))))
    let cleared:Node<'float'>=max(track.mul(.75),drawn.mul(fogged).mul(.72))
    if(front){
      // The driver wipes with a sleeve, in arcs.
      const cab=varying(matrix(front).mul(vec4(positionGeometry,1)).xyz),from=cab.xy.sub(pair(...wipe)).toVar()
      const arc=length(from.div(vec2(.74,.41)).add(vec2(cloud(at.mul(5)),cloud(at.mul(5).add(3))).mul(.07)).sub(.035)).toVar()
      const smear=sin(length(from.add(vec2(0,.9))).mul(95)).mul(.5).add(.5).mul(smoothstep(.45,.9,arc)).mul(.09)
      cleared=max(cleared,step(cab.z,3.5).mul(one.sub(smoothstep(.86,1.06,arc))).mul(one.sub(smear)))
    }
    const colour=vec3(.70,.735,.75).mul(shine).mul(cloud(at.mul(3)).mul(.1).add(.93)).add(bead.mul(.12))
    const thick=cloud(at.mul(vec2(1.3,.9)).add(3)).mul(.26).add(.44).add(speck(floor(at.mul(210))).mul(.05))
    return vec4(colour,mist.mul(one.sub(cleared)).mul(thick))
  })()
  const plain=steamed()
  /** `front` turns a point of the pane into metres right, up and behind the nose. Only the leading car has a driver
   * who wipes, over an ellipse around the eye. `wipe` is its middle, right and up. */
  function pane(front?:T.Matrix4,wipe?:readonly [number,number]){
    const material=dress(new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),
      {colorNode:front?steamed(front,wipe):plain})
    material.forceSinglePass=true
    made.push(material)
    return material
  }
  return {shared,pane,dispose(){for(const m of made)m.dispose();made.length=0}}
}

/** Loose steam as soft quads that face the camera. */
export function createSteam(count:number){
  const size=128,canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')
  if(c)for(let i=0;i<34;i++){
    const a=i*2.39996,far=size*.27*Math.sqrt(i/34),x=size/2+far*Math.cos(a),y=size/2+far*Math.sin(a),r=size*(.1+.1*((i*37%17)/17))
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,'rgba(255,255,255,.17)');g.addColorStop(1,'rgba(255,255,255,0)')
    c.fillStyle=g;c.fillRect(0,0,size,size)
  }
  const map=new T.CanvasTexture(canvas),geometry=new T.PlaneGeometry(1,1),alpha=new T.InstancedBufferAttribute(new Float32Array(count),1)
  geometry.setAttribute('puff',alpha)
  const strength=texture(map).a.mul(varying(attribute<'float'>('puff','float')))
  const material=dress(new T.MeshBasicMaterial({transparent:true,depthWrite:false}),{colorNode:vec4(materialColor,strength)})
  const mesh=new T.InstancedMesh(geometry,material,count)
  mesh.name='Löyly';mesh.frustumCulled=false;mesh.renderOrder=6
  const matrix=new T.Matrix4(),spin=new T.Quaternion(),turn=new T.Quaternion(),scale=new T.Vector3(),z=new T.Vector3(0,0,1)
  let used=0
  return {
    mesh,material,
    begin(){used=0},
    puff(at:T.Vector3,wide:number,strength:number,roll:number,camera:T.Camera){
      if(used>=count||strength<.004)return
      turn.copy(camera.quaternion).multiply(spin.setFromAxisAngle(z,roll))
      mesh.setMatrixAt(used,matrix.compose(at,turn,scale.setScalar(wide)))
      alpha.setX(used++,strength)
    },
    end(){mesh.count=used;mesh.instanceMatrix.needsUpdate=alpha.needsUpdate=true},
    dispose(){geometry.dispose();material.dispose();map.dispose();mesh.dispose();mesh.removeFromParent()},
  }
}
