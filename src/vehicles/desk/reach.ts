import {Matrix4,Quaternion,Vector3} from 'three'
import {BONES,FINGERS,FOREARM,HIGHER,INTO,LOWER,PALM,THUMB,TRUNK,UPPER,bones,digits,fingers,lean,thick,thumb,thumbs,wrist} from './arm.js'

/** How a hand is held: for each finger the bends at the knuckle, in the middle and near the tip, and how far it leans to the thumb, all in radians. Then the
 * ways of the three bones of the thumb. */
export type Grasp=readonly number[]
const grasp=(bends:readonly (readonly [number,number,number,number])[],...ways:readonly (readonly [number,number,number])[]):Grasp=>
  [...bends.flat().map(degrees=>degrees*Math.PI/180),...ways.flatMap(way=>new Vector3(...way).normalize().toArray())]
export const grasps={
  /** Around a thin rim or rail. */
  rim:grasp([[58,88,52,0],[60,90,52,0],[62,88,52,0],[60,84,54,0]],[.017,.034,-.012],[-.001,.029,-.017],[-.013,.022,-.01]),
  ease:grasp([[38,66,38,3],[44,72,40,1],[48,74,42,-2],[48,70,44,-5]],[.02,.033,-.008],[.004,.03,-.012],[-.007,.024,-.007]),
  /** On the desk. */
  rest:grasp([[14,24,14,6],[13,28,16,1],[14,30,18,-4],[13,28,18,-11]],[.027,.028,-.007],[.017,.029,-.004],[.01,.025,-.002]),
  /** One finger out to press, the others under the palm. */
  point:grasp([[12,26,16,2],[58,86,50,0],[64,88,52,0],[64,82,54,-2]],[.015,.031,-.015],[-.006,.028,-.016],[-.022,.014,-.004]),
  /** A knob between the thumb and two fingers. */
  pinch:grasp([[54,40,20,-3],[58,44,22,1],[64,62,40,-2],[64,64,44,-5]],[.01,.03,-.026],[-.004,.024,-.024],[-.004,.02,-.018]),
  /** The whole hand, to hit something. */
  palm:grasp([[-4,14,10,7],[-3,14,10,1],[-2,16,12,-5],[-2,18,14,-13]],[.029,.026,-.003],[.02,.029,0],[.014,.026,.003])
}
/** How far a joint of a finger bends, in degrees: at the knuckle, in the middle and near the tip. */
const MOST=[88,105,68] as const
/** A hand closed around a handle that lies across it and is `girth` thick from its middle: the grasp, and where the middle of the handle is in the hand. The palm lies on
 * the handle. Each bone of a finger bends towards the palm until it touches, so the fingers go over the far side and end below. The thumb comes round from the near side. */
export function around(girth:number):{hold:Grasp;middle:Vector3}{
  const y0=-.004,z0=.0215-girth,bends:[number,number,number,number][]=[],ways:Vector3[]=[]
  for(const [[knuckle,k,long],aside] of fingers.map((finger,f)=>[finger,[1,0,-1,-3][f]] as const)){
    let [,y,z]=knuckle,down=0
    // The flesh below the first bones gives way most.
    const own=long.map((length,i)=>{
      const clear=girth+(thick[i][0]+thick[i][1])/2*k-(i?.0008:.0045)
      let bend=0
      for(;bend<MOST[i];bend++){
        const a=(down+bend+1)*Math.PI/180,dy=Math.cos(a),dz=-Math.sin(a),along=Math.min(length,Math.max(0,(y0-y)*dy+(z0-z)*dz))
        if(Math.hypot(y+dy*along-y0,z+dz*along-z0)<clear)break
      }
      down+=bend
      y+=length*Math.cos(down*Math.PI/180)
      z-=length*Math.sin(down*Math.PI/180)
      return bend
    })
    bends.push([own[0],own[1],own[2],aside])
  }
  const at=new Vector3(...thumb[0]),to=new Vector3(),best=new Vector3()
  let turned=Math.PI*.75
  for(const [i,{length}] of digits[4].entries()){
    const clear=girth+thumbs[i][1]-.0006
    let least=Infinity,where=turned
    for(let a=turned;a<Math.PI*1.72;a+=.02){
      to.set([.037,.041,.036][i],y0+clear*Math.cos(a),z0+clear*Math.sin(a))
      const off=Math.abs(to.distanceTo(at)-length)
      if(off>=least)continue
      least=off
      where=a
      best.copy(to)
    }
    turned=where
    ways.push(best.clone().sub(at))
    at.addScaledVector(best.sub(at).normalize(),length)
  }
  return {hold:grasp(bends,...ways.map(way=>way.toArray())),middle:new Vector3(0,y0,z0)}
}
const PLACE=0,TURN=3,HAND=7,SIZE=32
const X=new Vector3(1,0,0),v=new Vector3(),w=new Vector3(),q=new Quaternion(),r=new Quaternion(),m=new Matrix4(),undo=new Matrix4()
const heads=digits.map(three=>three.map(({head,way})=>({head,undo:new Quaternion().copy(way).invert(),along:new Vector3()})))
for(const [d,three] of digits.entries())for(const [i,{head,tip}] of three.entries())heads[d][i].along.copy(tip).sub(head)
const thumbWays=digits[4].map(({head,tip})=>tip.clone().sub(head).normalize()),WRIST=new Vector3(...wrist),BACK=new Vector3(0,-1,0)
const smooth=(t:number)=>t*t*t*(10+t*(6*t-15))

/** One arm of the driver. Both are worked out as left arms. For the right one, places go in and bones come out as in a mirror. */
export class Limb{
  /** The hand by its place, its turn and its grasp, as it is, as it was a moment ago and where it goes. */
  readonly now=new Float64Array(SIZE)
  readonly goal=new Float64Array(SIZE)
  private readonly from=new Float64Array(SIZE)
  private readonly speed=new Float64Array(HAND)
  private readonly rate=new Float64Array(HAND)
  private age=1
  private time=1
  private rise=0
  private opening=true
  readonly shoulder=new Vector3()
  readonly elbow=new Vector3()
  private readonly mirror:number
  constructor(readonly right:boolean){this.mirror=right?-1:1}
  /** Aim at a place in the cab, with the hand turned and held like this. */
  aim(place:Vector3,turn:Quaternion,hold:Grasp,to=this.goal){
    const s=this.mirror
    to[0]=place.x*s;to[1]=place.y;to[2]=place.z
    to[3]=turn.x;to[4]=turn.y*s;to[5]=turn.z*s;to[6]=turn.w
    to.set(hold,HAND)
  }
  /** Set off for the goal and arrive in `time` seconds, at speeds that begin where they are now, over the desk by `rise`. Fingers open first and close last. */
  go(time:number,rise:number,opening:boolean){
    this.from.set(this.now)
    this.rate.set(this.speed)
    Object.assign(this,{time,rise,opening,age:0})
  }
  get arrived(){return this.age>=this.time}
  jump(){
    this.now.set(this.goal)
    this.speed.fill(0)
    this.age=this.time
  }
  step(dt:number){
    const {now,goal,from,speed,rate,time,rise}=this,left=dt>0?1/dt:0
    this.age=Math.min(time,this.age+dt)
    const u=this.age/time,far=1-smooth(u),run=u*(1-u)**3*(1+3*u)*time
    const fingers=smooth(Math.min(1,Math.max(0,this.opening?u*1.45:(u-.35)/.65)))
    let near=0
    for(let i=TURN;i<HAND;i++)near+=goal[i]*from[i]
    const sign=near<0?-1:1
    for(let i=0;i<SIZE;i++){
      const before=now[i],to=i>=TURN&&i<HAND?goal[i]*sign:goal[i]
      if(i>=HAND){
        now[i]=from[i]+(to-from[i])*fingers
        continue
      }
      now[i]=u<1?to+(from[i]-to)*far+rate[i]*run:goal[i]
      if(i<3&&u<1)now[i]+=[0,.93,.36][i]*rise*16*(u*(1-u))**2
      speed[i]=u<1?(now[i]-before)*left:0
    }
  }
  /** Where the goal has a point of the hand. */
  private solve(hold:ArrayLike<number>,out:(bone:number,local:Matrix4)=>void){
    for(const [d,three] of heads.entries()){
      const at=w.copy(three[0].head)
      let down=0
      for(const [i,{head,undo:back,along}] of three.entries()){
        if(d<4)lean(q,down+=hold[HAND+d*4+i],hold[HAND+d*4+3])
        else q.setFromUnitVectors(thumbWays[i],v.fromArray(hold,HAND+16+i*3).normalize())
        if(d<4)q.multiply(back)
        out((d<4?FINGERS+d*3:THUMB)+i,m.makeRotationFromQuaternion(q).setPosition(v.copy(head).applyQuaternion(q).negate().add(at)))
        at.add(v.copy(along).applyQuaternion(q))
      }
    }
  }
  /** Bend the elbow so that the arm reaches from the shoulder to the hand, and tell the picture where every bone is. */
  pose(){
    const {now,mirror:s,elbow,shoulder}=this,first=this.right?BONES:0
    const turn=r.set(now[3],now[4],now[5],now[6]).normalize(),at=w0.fromArray(now)
    const palm=bones[first+PALM].makeRotationFromQuaternion(turn).setPosition(at)
    this.solve(now,(bone,local)=>bones[first+bone].multiplyMatrices(palm,local))
    const joint=hand.copy(WRIST).applyMatrix4(palm)
    // The body leans to whatever is too far away.
    const body=start.copy(shoulder),way=reach.copy(body).sub(joint),far=way.length(),full=(LOWER+HIGHER)*.985
    way.divideScalar(far)
    if(far>full)body.copy(joint).addScaledVector(way,full)
    const span=Math.max(.12,Math.min(far,full)),along=(LOWER**2-HIGHER**2+span**2)/(2*span)
    // Elbows hang down and a little out.
    out.set(-.42,-1,.12)
    out.addScaledVector(way,-out.dot(way)).normalize()
    elbow.copy(joint).addScaledVector(way,along).addScaledVector(out,Math.sqrt(Math.max(0,LOWER**2-along**2)))
    // No bone twists against the next, so the cloth does not wring.
    const lower=spare.copy(elbow).sub(joint).normalize(),bend=q.setFromUnitVectors(v.copy(BACK).applyQuaternion(turn),lower).multiply(turn)
    bones[first+FOREARM].makeRotationFromQuaternion(bend).setPosition(v.copy(WRIST).applyQuaternion(bend).negate().add(joint))
    const higher=other.copy(body).sub(elbow).normalize(),rest=v.set(wrist[0],wrist[1]-LOWER,wrist[2])
    bend.premultiply(q2.setFromUnitVectors(lower,higher))
    bones[first+UPPER].makeRotationFromQuaternion(bend).setPosition(rest.applyQuaternion(bend).negate().add(elbow))
    // The sleeve goes on into the jacket, under the head and behind it.
    const jacket=v.copy(shoulder).add(TORSO).sub(body),long=jacket.length()
    bend.premultiply(q2.setFromUnitVectors(higher,jacket.divideScalar(long)))
    bones[first+TRUNK].makeRotationFromQuaternion(bend).scale(w.set(1,long/INTO,1)).setPosition(v.set(wrist[0],(wrist[1]-LOWER-HIGHER)*long/INTO,wrist[2]).applyQuaternion(bend).negate().add(body))
    if(s<0){
      for(let i=first;i<first+BONES;i++){
        const e=bones[i].elements
        e[1]*=-1;e[2]*=-1;e[4]*=-1;e[8]*=-1;e[12]*=-1
      }
      elbow.x*=-1
    }
  }
}
/** From the left shoulder to where its sleeve ends. */
const TORSO=new Vector3(.09,.04,.29)
const w0=new Vector3(),hand=new Vector3(),start=new Vector3(),reach=new Vector3(),out=new Vector3(),spare=new Vector3(),other=new Vector3(),q2=new Quaternion()

/** Where in a hand held like this a finger or the thumb ends. */
export function tipOf(hold:Grasp,d:number){
  const at=new Vector3().copy(heads[d][0].head)
  let down=0
  for(const [i,{along}] of heads[d].entries()){
    if(d<4)at.add(new Vector3(0,along.length(),0).applyQuaternion(lean(q,down+=hold[d*4+i],hold[d*4+3])))
    else at.addScaledVector(v.fromArray(hold as number[],16+i*3).normalize(),along.length())
  }
  return at
}
