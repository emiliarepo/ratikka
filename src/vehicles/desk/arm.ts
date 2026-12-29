import {CatmullRomCurve3,DynamicDrawUsage,Mesh,Vector3,type BufferAttribute,type BufferGeometry} from 'three'
import type {CabMaterial} from './light.js'
import {initialLevel} from '../../render/levels.js'
import {CLOTH,SKIN,SMOOTH,cabKit,type CabKit,type Control,type Point} from './kit.js'

type P=[x:number,y:number,z:number]
const v=new Vector3(),from=new Vector3(),around=new Vector3()
/** Where the arm goes from the grip: to the right, ahead and up. */
const WRIST:Point=[.004,-.1,.018],ELBOW:Point=[.12,-.326,-.002],SHOULDER:Point=[.23,-.516,.224],UP=new Vector3(0,0,1)
/** A round bone from one joint to the next, thicker at one end. */
type Bone=readonly [a:P,b:P,ra:number,rb:number,blend:number]
const away=([ax,ay,az]:P,[bx,by,bz]:P,x:number,y:number,z:number,ra:number,rb:number)=>{
  const ux=bx-ax,uy=by-ay,uz=bz-az,t=Math.min(1,Math.max(0,((x-ax)*ux+(y-ay)*uy+(z-az)*uz)/(ux*ux+uy*uy+uz*uz)))
  return Math.hypot(x-ax-ux*t,y-ay-uy*t,z-az-uz*t)-ra-(rb-ra)*t
}
// A left hand that lies on a round grip, palm down: x to the right, y ahead and z up from the middle of the grip.
// Each finger has the place of its knuckle and of its two joints and its tip, seen from the side, and its thickness.
const fingers=[
  [.0295,[.0045,.0325],[.0355,.0185],[.0345,-.0065],[.0185,-.0225],1],
  [.0095,[.0085,.0345],[.041,.0185],[.0385,-.0095],[.0205,-.0255],1.04],
  [-.011,[.005,.0325],[.036,.0165],[.034,-.0095],[.017,-.0245],.98],
  [-.0305,[-.0035,.0275],[.0235,.0145],[.0245,-.0065],[.009,-.0205],.84]
] as const
const joints=fingers.map(([x,...rest])=>rest.slice(0,4).map(at=>{
  const [y,z]=at as readonly [number,number]
  return [x*(1-.12*Math.max(0,.03-z)/.05),y,z] as P
}))
const thumb:P[]=[[.02,-.062,.0125],[.0415,-.0295,.0095],[.0505,.0005,-.0005],[.0475,.0255,-.0075]]
const bones:Bone[]=[
  ...fingers.flatMap(([x,,,,,k],i)=>{
    const [knuckle,first,second,tip]=joints[i]
    return [
      [[x*.6,-.07,.0205],knuckle,.0135,.0112*k,.011],
      [knuckle,first,.0104*k,.0093*k,.004],[first,second,.0092*k,.0084*k,.002],[second,tip,.0084*k,.0074*k,.002]
    ] as Bone[]
  }),
  [thumb[0],thumb[1],.0175,.0128,.013],[thumb[1],thumb[2],.0118,.0102,.004],[thumb[2],thumb[3],.0101,.0083,.0025],
  // The heel of the hand, and the wrist.
  [[-.022,-.055,.012],[-.026,-.012,.013],.0165,.0135,.012],
  [[-.011,-.075,.0185],[-.0115,-.135,.0165],.0185,.0195,.012],[[.012,-.075,.019],[.0125,-.135,.0165],.0185,.0195,.012]
]
/** Metres from the skin, negative inside. */
function skin(x:number,y:number,z:number,close=bones){
  let d=1
  for(const [a,b,ra,rb,k] of close){
    const e=away(a,b,x,y,z,ra,rb),h=Math.max(0,k-Math.abs(d-e))/k
    d=Math.min(d,e)-h*h*k*.25
  }
  return d
}
const near=(at:P,x:number,y:number,z:number,r:number)=>Math.exp(-((at[0]-x)**2+(at[1]-y)**2+(at[2]-z)**2)/(r*r))

interface Net {points:(readonly [x:number,y:number,z:number,shade:number])[];faces:(readonly [number,number,number])[]}
let net:Net|undefined
/** The hand as a net over its shape: one point for each cell of a grid that the skin passes through. */
function weave():Net{
  const step=initialLevel.compact?.0045:.0032,from:P=[-.064,-.118,-.044],n=[.13,.17,.1].map(w=>Math.ceil(w/step/4)*4+1)
  const field=new Float32Array(n[0]*n[1]*n[2]),at=(i:number,j:number,k:number)=>(k*n[1]+j)*n[0]+i
  // Blocks of the grid that the skin does not come near need one look, and the others only the bones around them.
  for(let k=0;k<n[2];k+=4)for(let j=0;j<n[1];j+=4)for(let i=0;i<n[0];i+=4){
    const x=from[0]+(i+1.5)*step,y=from[1]+(j+1.5)*step,z=from[2]+(k+1.5)*step,middle=skin(x,y,z)
    const close=Math.abs(middle)<step*4?bones.filter(([p,q,ra,rb])=>away(p,q,x,y,z,ra,rb)<middle+.016+step*6):undefined
    for(let c=k;c<Math.min(k+4,n[2]);c++)for(let b=j;b<Math.min(j+4,n[1]);b++)for(let a=i;a<Math.min(i+4,n[0]);a++)
      field[at(a,b,c)]=close?skin(from[0]+a*step,from[1]+b*step,from[2]+c*step,close):middle
  }
  const cell=new Int32Array(field.length).fill(-1),points:Net['points']=[],faces:Net['faces']=[]
  for(let k=0;k<n[2]-1;k++)for(let j=0;j<n[1]-1;j++)for(let i=0;i<n[0]-1;i++){
    let x=0,y=0,z=0,crossed=0
    for(let a=0;a<8;a++)for(const bit of [1,2,4]){
      if(a&bit)continue
      const b=a|bit,u=field[at(i+(a&1),j+(a>>1&1),k+(a>>2))],v=field[at(i+(b&1),j+(b>>1&1),k+(b>>2))]
      if(u<0===v<0)continue
      const t=u/(u-v)
      x+=(a&1)+(bit===1?t:0)
      y+=(a>>1&1)+(bit===2?t:0)
      z+=(a>>2)+(bit===4?t:0)
      crossed++
    }
    if(!crossed)continue
    const px=from[0]+(i+x/crossed)*step,py=from[1]+(j+y/crossed)*step,pz=from[2]+(k+z/crossed)*step
    // Blood shows at the knuckles and light skin over the joints. It is dark where fingers meet and under the palm.
    let shade=1
    for(const [knuckle,first,second] of joints)shade+=.1*near(knuckle,px,py,pz-.008,.009)+.08*near(first,px,py+.002,pz-.006,.007)-.1*near(second,px,py,pz,.006)
    for(let f=1;f<4;f++)for(const [q,deep,ahead,wide] of [[0,.2,.012,.008],[1,.34,0,.0072],[2,.34,0,.0072]]){
      const [a,b]=[joints[f-1][q],joints[f][q]]
      shade-=deep*near([(a[0]+b[0])/2,(a[1]+b[1])/2+ahead,(a[2]+b[2])/2],px,py,pz,wide)
    }
    cell[at(i,j,k)]=points.push([px,py,pz,shade*(.55+.45*Math.min(1,Math.max(0,(pz+.03)/.045)))])-1
  }
  // Four cells share an edge that the skin crosses.
  for(let k=1;k<n[2]-1;k++)for(let j=1;j<n[1]-1;j++)for(let i=1;i<n[0]-1;i++)for(let axis=0;axis<3;axis++){
    const ahead=[i,j,k],inside=field[at(i,j,k)]<0
    ahead[axis]++
    if(inside===field[at(ahead[0],ahead[1],ahead[2])]<0)continue
    const back=(a:number,b:number)=>{
      const q=[i,j,k]
      q[(axis+1)%3]-=a
      q[(axis+2)%3]-=b
      return cell[at(q[0],q[1],q[2])]
    }
    const quad=[back(1,1),back(0,1),back(0,0),back(1,0)]
    if(!inside)quad.reverse()
    faces.push([quad[0],quad[1],quad[2]],[quad[0],quad[2],quad[3]])
  }
  return {points,faces}
}
function hand(kit:CabKit){
  const {points,faces}=net??=weave()
  kit.use(0xb07a60,SKIN,.25)
  const first=points.map(at=>kit.vertex(at))[0]
  for(const [a,b,c] of faces)kit.face(first+a,first+b,first+c)
}
/** The nail of the thumb, the only one in sight. */
function nail(kit:CabKit){
  kit.use(0xc99680,SMOOTH,.3)
  const [a,b]=[thumb[2],thumb[3]],at:P=[b[0]+.0012,b[1]-.0015,b[2]+.0062]
  kit.on(at,Math.atan2(b[2]-a[2],b[1]-a[1]),()=>kit.sheet(5,5,(i,j)=>{
    const x=(i-2)*.0029,y=(j-2)*.0034
    return [x,y,.0026-x*x*62-y*y*22,i===0||i===4||j===0?.72:1]
  }),0)
}
/** The sleeve of the uniform, from the wrist over the elbow to the shoulder, and the shirt cuff under it. */
function sleeve(kit:CabKit){
  const path=new CatmullRomCurve3([[-.008,-.02,.022],WRIST,ELBOW,SHOULDER].map(at=>new Vector3(...at as Point))),n=initialLevel.compact?18:30
  const start=.1,at=new Vector3()
  const tube=(rows:readonly (readonly [t:number,r:number,shade?:number])[],folds:number)=>{
    const rings=rows.map(([t])=>{
      const u=Math.min(1,start+t*(1-start)),way=path.getTangentAt(u),side=new Vector3().crossVectors(UP,way).normalize()
      return {middle:path.getPointAt(u),side,top:way.cross(side)}
    })
    kit.sheet(n,rows.length,(i,j)=>{
      const [t,r,shade=1]=rows[j],{middle,side,top}=rings[j],a=i*2*Math.PI/n
      const fold=folds*Math.min(1,t*12)*(Math.sin(t*66+Math.sin(a*2+t*11)*1.7+a)*.6+Math.sin(t*37-a*2)*.4),far=r*(1+fold)
      // It is flatter over the wrist.
      at.copy(middle).addScaledVector(side,-far*Math.cos(a)*(1+.17*Math.max(0,1-t*5))).addScaledVector(top,far*Math.sin(a))
      return [at.x,at.y,at.z,shade*(1+fold*2.2)]
    },true)
  }
  kit.use(0xc9ccce,CLOTH)
  tube([[-.045,.0315,.6],[-.046,.0335,.9],[-.043,.0345],[.02,.036,.5]],0)
  kit.use(0x1b2433,CLOTH)
  const rows:(readonly [number,number,number?])[]=[[.004,.036,.3],[-.009,.0372,.6],[-.014,.0392],[-.01,.0408,1.1],[.007,.0412],[.03,.041,.92],[.034,.0402,.7],[.038,.0412]]
  for(let i=1;i<=40;i++)rows.push([.038+i/40*.962,.0412+Math.min(1,i/24)*.019])
  tube([...rows,[1,.03,.6],[1,.0004,.5]],.05)
}
/** An arm of the driver with the hand on a grip, which it follows when the grip moves. */
export class Arm extends Mesh<BufferGeometry,CabMaterial> {
  private readonly rest:Float32Array
  private readonly turned:Float32Array
  /** How far each point goes along: the hand all the way, the elbow hardly at all. */
  private readonly loose:Float32Array
  private angle=0
  constructor(material:CabMaterial,private readonly lever:Control,grip:Point){
    const kit=cabKit()
    kit.on(grip,0,()=>{
      const draw=()=>kit.on([0,.004,0],-Math.PI/2+.32,()=>{
        hand(kit)
        nail(kit)
        sleeve(kit)
      },.12)
      if(grip[0]>material.aside.x)kit.mirror(draw)
      else draw()
    })
    super(kit.build(),material)
    this.name='Arm'
    this.renderOrder=-3
    const {position,normal}=this.geometry.attributes as Record<string,BufferAttribute>
    this.rest=Float32Array.from(position.array)
    this.turned=Float32Array.from(normal.array)
    this.loose=Float32Array.from({length:position.count},(_,i)=>1-.85*Math.min(1,Math.max(0,(position.getZ(i)-grip[2]-.09)/.26)))
    position.setUsage(DynamicDrawUsage)
    normal.setUsage(DynamicDrawUsage)
    material.hand.set(grip[0],grip[1]+.02,grip[2])
    material.elbow.copy(material.hand).add(v.set(grip[0]>material.aside.x?-.16:.16,-.1,.31))
    material.addEventListener('dispose',()=>this.geometry.dispose())
  }
  follow(value:number){
    const {pivot=[0,0,0],axis=[1,0,0],swing=0}=this.lever,angle=value*swing
    if(angle===this.angle)return
    this.angle=angle
    const {position,normal}=this.geometry.attributes as Record<string,BufferAttribute>
    from.fromArray(pivot)
    around.fromArray(axis)
    for(let i=0;i<position.count;i++){
      const part=angle*this.loose[i]
      v.fromArray(this.rest,i*3).sub(from).applyAxisAngle(around,part).add(from).toArray(position.array,i*3)
      v.fromArray(this.turned,i*3).applyAxisAngle(around,part).toArray(normal.array,i*3)
    }
    position.needsUpdate=normal.needsUpdate=true
  }
}
