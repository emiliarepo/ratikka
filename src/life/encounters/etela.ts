import {Matrix4, Quaternion, Vector3 as V} from 'three'
import {mod,smooth} from '../../core/route.js'
import type {Ground} from '../../town/ground/spatial.js'
import {adultScale,type Instance,type Part} from './sattuma.js'

interface Actor {
  role:string
  i:number
  x:number
  y:number
  z:number
  yaw:number
}

// Follow the pavement just behind H0435. The city streams its height grid after
// stage construction, so only sample here, when the stop is in sight.
export function procession(a:Actor,ground:Pick<Ground,'surface'>,time:number){
  const cycle=mod(time-.17*a.i,10), direction=cycle<5?1:-1
  const u=Math.min(1,cycle%5/3.85), turn=smooth((cycle%5-3.85)/1.15)
  const distance=3.96*smooth(u), along=direction*(distance-1.98)
  const x=a.x+1.5*Math.sin(a.yaw)+along*Math.cos(a.yaw)
  const z=a.z+1.5*Math.cos(a.yaw)-along*Math.sin(a.yaw)
  const hit=ground.surface(x,z,a.y)
  if(hit.blocked||hit.kind!=='pavement'||!Number.isFinite(hit.y)||Math.abs(hit.y-a.y)>.45)return
  // Brake in sequence, stand the cases upright, then follow the new leader.
  const yaw=a.yaw+direction*Math.PI*(turn-.5), stride=4*u*(1-u)
  const tilt=.462*stride, scale=adultScale(a.i)
  const handle=new Matrix4().makeRotationX(-tilt).setPosition(-.43,0,.216+.55*stride)
  // The leading pair of casters takes the weight on the sloping pavement.
  const axle=new V(0,.055,-.103).applyMatrix4(handle)
  const wx=x+scale*(axle.x*Math.cos(yaw)+axle.z*Math.sin(yaw))
  const wz=z+scale*(axle.z*Math.cos(yaw)-axle.x*Math.sin(yaw))
  const wheel=ground.surface(wx,wz,hit.y)
  if(wheel.blocked||wheel.kind!=='pavement'||!Number.isFinite(wheel.y)||Math.abs(wheel.y-hit.y)>.06)return
  handle.elements[13]=.055-axle.y+(wheel.y-hit.y)/scale
  return {...a,x,y:hit.y,z,yaw,stride,gait:distance*5.15+a.i*2.7,handle}
}

const ink=0x202739, brass=0xc68636, gold=0xffc14c, white=0xffffff
const down=new V(0,-1,0)
const cases=[0xffb016,0xe63954,0x1bbac3]

// Solve two equal segments in the plane selected by the elbow or knee.
// Keeps palms on the handles and the supporting foot on the ground.
function joint(a:V,b:V,pole:V,length:number){
  const axis=b.clone().sub(a)
  pole.addScaledVector(axis,-pole.dot(axis)/axis.lengthSq()).normalize()
  return a.clone().lerp(b,.5).addScaledVector(pole,Math.sqrt(Math.max(0,length**2-axis.lengthSq()/4)))
}
function segment(base:Matrix4,a:V,b:V){
  const q=new Quaternion().setFromUnitVectors(down,b.clone().sub(a).normalize())
  return new Matrix4().makeRotationFromQuaternion(q).setPosition(a).premultiply(base)
}
export function reachFor(base:Matrix4,side:number,palm:V){
  const shoulder=new V(.201*side,1.24,0)
  const elbow=joint(shoulder,palm,new V(side,-1,.3),.295)
  return [segment(base,shoulder,elbow),segment(base,elbow,palm)]
}

export function cargo(part:Part,bag:Instance){
  const leg=part(12,({rod,ball})=>{
    rod(0x32405a,new V(),new V(0,-.415,0),.084,.072)
    ball(0x32405a,0,0,0,.082,.08,.08)
  })
  const shoe=part(6,({ball})=>{
    ball(ink,0,0,-.04,.087,.072,.149)
    ball(0xc9c7bc,0,-.055,-.045,.091,.031,.153)
  })
  const strap=part(3,({box})=>{
    box(0xffefd0,0,.41,0,.454,.058,.306)
    for(const s of [-1,1]){
      box(ink,.229*s,.41,0,.008,.075,.09)
      box(white,.224*s,.564,.015,.008,.097,.118,.24)
    }
  })
  const lamp=part(1,({rod,loft,ball})=>{
    rod(brass,new V(0,-.88,0),new V(0,1.38,0),.032)
    loft(0x6e3c2b,[[-.9,.215,.215],[-.86,.22,.22],[-.8,.087,.087]],16)
    for(const y of [-.79,.65,1.38])ball(gold,0,y,0,.062,.083,.062)
    // Wide fabric skirt, contrasting binding and alternating long tassels.
    loft(0xff620b,[[.9,.556,.556],[.98,.52,.52],[1.33,.293,.293]],24)
    loft(gold,[[.88,.563,.563],[.92,.557,.557]],24)
    loft(0xe74406,[[1.31,.312,.312],[1.35,.303,.303]],24)
    for(let i=0;i<36;i++){
      const a=i*Math.PI/18,x=Math.sin(a),z=Math.cos(a)
      const hem=new V(.545*x,.9,.545*z)
      rod(i%2?gold:0xed4e0a,hem,new V(.56*x,.682+(i%3)*.035,.56*z),.014,.028,5)
      if(i%3===0)rod(0xff9827,new V(.56*x,.91,.56*z),new V(.294*x,1.33,.294*z),.013,.01,5)
    }
  })
  const tube=part(2,({rod})=>{
    const band=(y:number,h:number,r:number,c:number)=>rod(c,new V(0,y-h/2,0),new V(0,y+h/2,0),r,r,12)
    band(0,1.74,.096,0xffe6bc)
    for(const s of [-1,1]){
      band(.85*s,.112,.111,0x1944ae)
      band(.69*s,.076,.1,0xff5e23)
      band(.59*s,.044,.1,0x1944ae)
    }
  })
  const pass=part(2,({box,rod})=>{
    for(const s of [-1,1])rod(0x1944ae,new V(.11*s,1.32,-.09),new V(.025*s,1.09,-.17),.014)
    box(white,0,1.045,-.174,.135,.108,.015)
    box(0xff5e23,0,1.077,-.184,.134,.034,.01)
  })

  return (actor:Actor|NonNullable<ReturnType<typeof procession>>,base:Matrix4,time:number)=>{
    const {role,i}=actor
    if('handle' in actor){
      const {stride,gait,handle}=actor
      for(const s of [-1,1]){
        const x=s*.105
        const ankle=new V(x,.086+.098*stride*Math.max(0,-s*Math.cos(gait)),s*.26*stride*Math.sin(gait))
        const hip=new V(x,.846,0)
        const knee=joint(hip,ankle,new V(0,0,-1),.409)
        leg(segment(base,hip,knee))
        leg(segment(base,knee,ankle))
        shoe(base,white,x,ankle.y,ankle.z)
      }
      const wheels=new Matrix4().multiplyMatrices(base,handle)
      bag(wheels,cases[i])
      strap(wheels)
      return {left:new V(0,.996,0).applyMatrix4(handle)}
    }
    if(role==='lamp'){
      // A slow lean, then a smaller overshoot as the buyer catches the pole.
      const beat=time*2.05, roll=.276*Math.sin(beat)+.1*Math.sin(beat*2)
      const pole=new Matrix4().makeRotationZ(roll).setPosition(0,1.13,-.39)
      lamp(new Matrix4().multiplyMatrices(base,pole))
      return {left:new V(0,-.17,0).applyMatrix4(pole),right:new V(0,.18,0).applyMatrix4(pole),
        pitch:.39+.12*Math.cos(beat),turn:roll*.9}
    }
    if(role==='poster'){
      const side=i?1:-1, hand=new V(.35*side,.99,-.31)
      const swing=.18+.24*Math.sin(time*1.82-i*.94)
      tube(base,white,hand.x,hand.y,hand.z,0,0,-side*swing)
      pass(base)
      return i?{right:hand}:{left:hand}
    }
  }
}
