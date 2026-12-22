import * as T from 'three'
import {mix,smooth} from '../../core/route.js'
import {underRoof} from './cast.js'

const {sin,cos,PI,abs,max,min}=Math
const V=T.Vector3
type Tint=(along:number,around:number)=>number
/** One ring of a body part: its middle, half its width and height, and how far it leans. */
type Ring=readonly [x:number,y:number,z:number,w:number,h:number,tilt?:number]

/** A smooth skin over rings that follow the Z axis, closed at both ends. */
function skin(rings:readonly Ring[],around:number,tint:Tint){
  const at:number[]=[],ink:number[]=[],index:number[]=[],colour=new T.Color()
  rings.forEach(([x,y,z,w,h,tilt=0],r)=>{
    for(let k=0;k<=around;k++){
      const a=k/around*2*PI,up=h*cos(a)
      at.push(x+w*sin(a),y+up*cos(tilt),z+up*sin(tilt))
      colour.set(tint(r/(rings.length-1),a)).toArray(ink,ink.length)
      if(r&&k){
        const i=r*(around+1)+k,j=i-around-1
        index.push(j-1,i-1,j,j,i-1,i)
      }
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(at,3))
  g.setAttribute('color',new T.Float32BufferAttribute(ink,3))
  g.setIndex(index)
  g.computeVertexNormals()
  // The first and last point of a ring are the same place.
  const n=g.getAttribute('normal')
  for(let r=0;r<rings.length;r++){
    const i=r*(around+1),j=i+around,sum=new V().fromBufferAttribute(n,i).add(new V().fromBufferAttribute(n,j)).normalize()
    n.setXYZ(i,sum.x,sum.y,sum.z);n.setXYZ(j,sum.x,sum.y,sum.z)
  }
  return g
}
/** Rings through a few given ones, so that the outline is a curve. */
function through(keys:readonly Ring[],count:number):Ring[]{
  const curve=new T.CatmullRomCurve3(keys.map(([x,y,z])=>new V(x,y,z))),size=new T.CatmullRomCurve3(keys.map(k=>new V(k[3],k[4],k[5]??0)))
  return Array.from({length:count},(_,i)=>{
    const t=i/(count-1),p=curve.getPoint(t),s=size.getPoint(t)
    return [p.x,p.y,p.z,max(.001,s.x),max(.001,s.y),s.z]
  })
}

const WHITE=0xf6f5f0,CREAM=0xe9e7df,GREY=0x98a3ab,DARK=0x8c979f,BLACK=0x17181a,YELLOW=0xf2bd2e,PINK=0xdc9a92
const NECK=22,AROUND=18

/** A herring gull of about 1.9 metres, in metres, standing at the origin and facing -Z. */
export function createSeagull(size:number){
  const root=new T.Group(),torso=new T.Group(),head=new T.Group(),jaw=new T.Group(),lids=new T.Group(),wings=[new T.Group(),new T.Group()]
  const spare:{dispose():void}[]=[]
  const feathers=underRoof(new T.MeshPhongMaterial({vertexColors:true,shininess:9,specular:0x22262a,side:T.DoubleSide}))
  const horn=underRoof(new T.MeshPhongMaterial({vertexColors:true,shininess:70,specular:0x777777,side:T.DoubleSide}))
  spare.push(feathers,horn)
  root.name='Harmaalokki'
  root.scale.setScalar(size)
  root.add(torso,head)
  function put(to:T.Object3D,g:T.BufferGeometry,material:T.Material=feathers){
    const mesh=new T.Mesh(g,material)
    mesh.castShadow=true
    spare.push(g)
    to.add(mesh)
    return mesh
  }
  const ball=(x:number,y:number,z:number,w:number,h:number,d:number,colour:number,n=16)=>{
    const g=new T.SphereGeometry(1,n,n-4).scale(w,h,d).translate(x,y,z),ink:number[]=[],c=new T.Color(colour)
    for(let i=0;i<g.getAttribute('position').count;i++)c.toArray(ink,i*3)
    return g.setAttribute('color',new T.Float32BufferAttribute(ink,3))
  }
  // The body from the breast to the tail, high in front.
  put(torso,skin(through([[0,1.06,-.62,.03,.04],[0,1.03,-.56,.2,.24],[0,.97,-.36,.33,.37],[0,.92,-.05,.36,.38],[0,.93,.28,.31,.32],[0,.97,.58,.19,.2],[0,.99,.78,.13,.09],[0,.98,1.02,.17,.035],[0,.97,1.16,.18,.012]],26),24,
    (t,a)=>cos(a)>.35&&t>.2&&t<.72?GREY:t>.62&&cos(a)<-.3?CREAM:WHITE))
  // A folded wing: grey feathers in rows, and black tips with white spots that cross over the tail.
  const folded=[-1,1].map(s=>put(torso,skin(through([[s*.27,1.13,-.42,.02,.03],[s*.33,1.08,-.3,.055,.2],[s*.355,1.03,0,.06,.27],[s*.31,1.05,.34,.055,.22],[s*.2,1.08,.68,.045,.13],[s*.08,1.09,1,.035,.065],[-s*.03,1.09,1.3,.02,.03],[-s*.07,1.085,1.42,.005,.008]],40),14,(t,a)=>
    t>.9?BLACK:t>.7?abs(t*40%4-2)<.55&&cos(a)<.6?WHITE:BLACK:t>.62&&cos(a)<.2?WHITE:cos(a)<-.72?CREAM:(t*40|0)%5===4?DARK:GREY)))
  // The same wings spread out, for landing and for keeping its balance.
  wings.forEach((wing,i)=>{
    const s=i?1:-1,rows=[0,.12,.26,.42,.58,.74,.88,1],at:number[]=[],ink:number[]=[],index:number[]=[],c=new T.Color()
    for(const [r,u] of rows.entries()){
      const x=s*u*2.05,front=-.36-.3*sin(u*2.5)+.62*u*u,chord=mix(.62,.1,u**1.6),rise=.26*sin(u*PI*.9)
      for(let k=0;k<=5;k++){
        const v=k/5
        at.push(x,rise+.055*sin(v*PI)-.03*v,front+chord*v)
        c.set(u>.72?u>.9&&k>2&&k<5?WHITE:BLACK:k===5?WHITE:GREY).toArray(ink,ink.length)
        if(r&&k){const n=r*6+k;index.push(n-7,n-1,n-6,n-6,n-1,n)}
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(at,3))
    g.setAttribute('color',new T.Float32BufferAttribute(ink,3))
    g.setIndex(index);g.computeVertexNormals()
    put(wing,g)
    wing.position.set(s*.24,1.16,0)
    torso.add(wing)
  })
  const legs=new T.Group()
  root.add(legs)
  for(const s of [-1,1]){
    const leg=new T.CylinderGeometry(.026,.03,.62,8).translate(s*.17,.31,.02).toNonIndexed(),foot=new T.BufferGeometry()
    foot.setAttribute('position',new T.Float32BufferAttribute([s*.17,.045,.08, s*.17-.15,.012,-.2, s*.17,.016,-.27, s*.17,.045,.08, s*.17,.016,-.27, s*.17+.15,.012,-.2],3))
    foot.computeVertexNormals()
    for(const g of [leg,foot]){
      const ink:number[]=[],c=new T.Color(PINK)
      for(let i=0;i<g.getAttribute('position').count;i++)c.toArray(ink,i*3)
      put(legs,g.setAttribute('color',new T.Float32BufferAttribute(ink,3)),horn)
    }
  }
  // The head, around the point the neck joins behind it. A flat brow gives it the look of somebody waiting for service.
  put(head,skin(through([[0,-.01,.17,.03,.03],[0,0,.13,.125,.13],[0,.02,0,.158,.165],[0,.02,-.12,.135,.138],[0,-.002,-.22,.085,.09],[0,-.012,-.27,.05,.058]],18),AROUND,(t,a)=>cos(a)>.2&&(t*18|0)%3===1&&abs(sin(a*7))>.75?0xe3e1da:WHITE))
  const spot=0xd8402b
  put(head,skin(through([[0,-.002,-.235,.056,.052],[0,.002,-.34,.046,.05],[0,0,-.46,.036,.046],[0,-.024,-.55,.024,.04],[0,-.072,-.595,.008,.018]],16),12,t=>t>.93?0xf6dd8a:YELLOW),horn)
  put(jaw,skin(through([[0,-.03,0,.046,.022],[0,-.032,-.12,.037,.024],[0,-.036,-.22,.028,.027],[0,-.03,-.3,.006,.006]],14),12,(t,a)=>t>.55&&t<.88&&cos(a)<.55?spot:YELLOW),horn)
  jaw.position.z=-.24
  head.add(jaw,lids)
  for(const s of [-1,1]){
    put(head,ball(s*.118,.055,-.095,.031,.05,.05,0xd9662d),horn)
    put(head,ball(s*.126,.055,-.096,.029,.042,.042,0xf6e07a),horn)
    put(head,ball(s*.1455,.055,-.099,.0125,.02,.02,0x08080a),horn)
    put(head,ball(s*.1545,.0645,-.106,.004,.0065,.0065,0xffffff,8),horn)
    put(lids,ball(s*.124,.056,-.095,.037,.054,.054,0xe9e4d8))
    const brow=put(head,ball(s*.12,.103,-.1,.036,.014,.075,WHITE))
    brow.rotation.x=.14
  }
  // The neck changes shape in every frame.
  const count=(NECK+1)*(AROUND+1),place=new Float32Array(count*3),paint=new Float32Array(count*3).fill(1),order:number[]=[]
  for(let r=1;r<=NECK;r++)for(let k=1;k<=AROUND;k++){
    const i=r*(AROUND+1)+k,j=i-AROUND-1
    order.push(j-1,j,i-1,j,i,i-1)
  }
  const c=new T.Color()
  for(let i=0;i<count;i++)c.set((i/(AROUND+1)|0)%4===1&&(i%5===0)?0xe6e4dd:WHITE).toArray(paint,i*3)
  const neck=new T.BufferGeometry()
  neck.setAttribute('position',new T.BufferAttribute(place,3).setUsage(T.DynamicDrawUsage))
  neck.setAttribute('normal',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage))
  neck.setAttribute('color',new T.BufferAttribute(paint,3))
  neck.setIndex(order)
  put(root,neck).frustumCulled=false

  const from=new V(),out=new V(),to=new V(),back=new V(),p=new V(),along=new V(),side=new V(),up=new V(),q=new T.Quaternion()
  const curve=new T.CubicBezierCurve3(from,out,back,to)
  /** Lay the neck from the breast to the back of the head. To reach the platform it goes out `over` metres
   * and only then down, as far as `arch` says. `gulp` is where something goes down, from the head at 0. */
  function bend(slack:number,gulp:number,over:number,arch:number){
    from.set(0,1.1,-.36).applyMatrix4(torso.matrix)
    out.set(0,.72,-.6).transformDirection(torso.matrix)
    to.set(0,-.035,.1).applyMatrix4(head.matrix)
    back.set(0,-.62,.5).transformDirection(head.matrix)
    const d=from.distanceTo(to)
    out.multiplyScalar(max(.16,d*.42)+slack).add(from)
    back.multiplyScalar(max(.12,d*.36)+slack).add(to)
    if(arch){
      out.lerp(p.set(from.x+over,from.y+.8,from.z),arch)
      back.lerp(p.set(to.x+.14*over,to.y+1.35,to.z),arch)
    }
    side.set(1,0,0)
    const {array}=neck.getAttribute('position'),normals=neck.getAttribute('normal').array
    for(let r=0;r<=NECK;r++){
      const t=r/NECK
      curve.getPoint(t,p);curve.getTangent(t,along)
      up.crossVectors(side,along).normalize()
      side.crossVectors(along,up).normalize()
      const lump=gulp<0?0:.085*Math.exp(-(((1-t-gulp)/.075)**2)),long=1-.14*smooth((d-1)/1.6)
      const w=(mix(.27,.118,min(1,t*1.55)**.72)*long+lump)
      for(let k=0;k<=AROUND;k++){
        const a=k/AROUND*2*PI,i=(r*(AROUND+1)+k)*3,s=sin(a),u=cos(a)
        for(const [n,axis] of (['x','y','z'] as const).entries()){
          normals[i+n]=side[axis]*s+up[axis]*u
          array[i+n]=p[axis]+normals[i+n]*w*(n===1?1.03:1)
        }
      }
    }
    neck.getAttribute('position').needsUpdate=neck.getAttribute('normal').needsUpdate=true
  }
  return {
    root,torso,head,
    /** Pose the whole bird. Heights and lengths are its own, before it is scaled. */
    pose({at,turn,pitch=0,yaw=0,crouch=0,spread=0,flap=0,open=0,blink=0,slack=0,gulp=-1,over=0,arch=0}:{
      /** The head, and which way it faces. */
      at:T.Vector3;turn:T.Quaternion;pitch?:number;yaw?:number;crouch?:number;spread?:number;flap?:number;open?:number;blink?:number;slack?:number;gulp?:number;over?:number;arch?:number}){
      torso.position.set(0,-.56*crouch,0)
      torso.rotation.set(pitch,yaw,0,'YXZ')
      legs.rotation.y=yaw
      torso.updateMatrix()
      legs.scale.y=max(.06,1-.92*crouch)
      head.position.copy(at)
      head.quaternion.copy(turn)
      head.updateMatrix()
      jaw.rotation.x=.42*open
      lids.visible=blink>.05
      lids.scale.set(1,max(.05,blink),1)
      for(const [i,wing] of wings.entries()){
        const s=i?1:-1
        wing.visible=spread>.02
        wing.scale.set(max(.05,spread),1,1)
        wing.rotation.z=s*(.32+flap)
        folded[i].visible=spread<.6
      }
      bend(slack,gulp,over,arch)
    },
    /** The turn that looks along a direction, rolled about it. */
    towards(dir:T.Vector3,roll=0,result=new T.Quaternion()){
      const yaw=Math.atan2(-dir.x,-dir.z),flat=Math.hypot(dir.x,dir.z)
      result.setFromEuler(new T.Euler(Math.atan2(dir.y,flat),yaw,0,'YXZ'))
      return result.multiply(q.setFromAxisAngle(new V(0,0,1),roll))
    },
    dispose(){for(const s of spare)s.dispose();root.removeFromParent()},
  }
}
