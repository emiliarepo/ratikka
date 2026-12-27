import {Matrix4,Vector3} from 'three'
import type {StreetPerson} from '../index.js'
import type {Shoe} from '../../../core/gait.js'
import {transform} from '../kit.js'
import {reachArm} from '../arms.js'
import {seed} from '../kit.js'
import {footRise} from '../../walkers/pose.js'
import {boneCount,bones,drape,ease,lerp,limb} from './clay.js'
import {ANKLE,FORE,SHOULDER,SPREAD,THIGH,UPPER,hip,shoulderOf} from './figure.js'
import {HANDLE,RIM} from '../aid.js'
import {headPivot} from './head.js'
import type {Look} from './look.js'
import {tailBones,tailHalf,tailRoot} from './suit.js'

const HIP=hip[1],KNUCKLE=.08,LEG=.88
const sides=[-1,1]
/** Where the palms go in metres, seen from the person: right, up and back. */
type Goal=readonly [number,number,number]

/** Matrices of the last person that was posed, for things they wear or hold. */
export interface Stance {
  base:Matrix4;pelvis:Matrix4;torso:Matrix4;head:Matrix4;fore:readonly [Matrix4,Matrix4];foot:readonly [Matrix4,Matrix4]
  /** Set when there is a phone in the right hand. */
  phone:Matrix4|null
  /** Tip and handle of a walking stick in metres in the person's frame. */
  stick:readonly [Goal,Goal]|null
  /** Pedal angle of a cyclist. */
  gait:number
}

const pair=()=>[new Matrix4(),new Matrix4()] as const
const scaleOnly=new Matrix4(),pelvis=new Matrix4(),torso=new Matrix4(),head=new Matrix4(),neck=new Matrix4()
const thigh=pair(),shin=pair(),foot=pair(),upper=pair(),fore=pair(),hand=pair(),fingers=pair(),tail=pair(),relaxed=pair()
const world=pair(),worldFoot=pair(),phoneAt=new Matrix4(),baseRaw=new Matrix4(),baseScaled=new Matrix4(),worldTorso=new Matrix4(),worldPelvis=new Matrix4(),worldHead=new Matrix4()
let poseGen=0,baseGen=-1,pelvisGen=-1,torsoGen=-1,headGen=-1,foreGen=-1,footGen=-1
let poseX=0,poseY=0,poseZ=0,poseYaw=0,rawGen=-1
const ensureRaw=()=>{
  if(rawGen!==poseGen){
    rawGen=poseGen
    transform(null,poseX,poseY,poseZ,0,poseYaw,0,1,1,1,baseRaw)
  }
  return baseRaw
}
const stance:Stance={
  get base(){
    if(baseGen!==poseGen){baseGen=poseGen;baseScaled.multiplyMatrices(ensureRaw(),scaleOnly)}
    return baseScaled
  },
  get pelvis(){
    if(pelvisGen!==poseGen){pelvisGen=poseGen;worldPelvis.multiplyMatrices(ensureRaw(),pelvis)}
    return worldPelvis
  },
  get torso(){
    if(torsoGen!==poseGen){torsoGen=poseGen;worldTorso.multiplyMatrices(ensureRaw(),torso)}
    return worldTorso
  },
  get head(){
    if(headGen!==poseGen){headGen=poseGen;worldHead.multiplyMatrices(ensureRaw(),head)}
    return worldHead
  },
  get fore(){
    if(foreGen!==poseGen){
      foreGen=poseGen
      const b=ensureRaw()
      world[0].multiplyMatrices(b,fore[0])
      world[1].multiplyMatrices(b,fore[1])
    }
    return world
  },
  get foot(){
    if(footGen!==poseGen){
      footGen=poseGen
      const b=ensureRaw()
      worldFoot[0].multiplyMatrices(b,foot[0])
      worldFoot[1].multiplyMatrices(b,foot[1])
    }
    return worldFoot
  },
  phone:null,stick:null,gait:0,
}

/** Write `pose` times a shift by minus the joint, as three rows. */
function put(out:Float32Array,at:number,bone:number,{elements:e}:Matrix4,x:number,y:number,z:number){
  const o=at+bone*12
  for(let r=0;r<3;r++){
    out[o+r*4]=e[r];out[o+r*4+1]=e[4+r];out[o+r*4+2]=e[8+r]
    out[o+r*4+3]=e[12+r]-e[r]*x-e[4+r]*y-e[8+r]*z
  }
}
/** The same for an arm, which was modelled SPREAD away from the body. */
function putArm(out:Float32Array,at:number,bone:number,{elements:e}:Matrix4,side:number,joint:number,down:number){
  const c=Math.cos(SPREAD),s=side*Math.sin(SPREAD),x=side*joint+s*down,y=HIP+SHOULDER-c*down,o=at+bone*12
  for(let r=0;r<3;r++){
    const u=e[r]*c-e[4+r]*s,v=e[r]*s+e[4+r]*c
    out[o+r*4]=u;out[o+r*4+1]=v;out[o+r*4+2]=e[8+r]
    out[o+r*4+3]=e[12+r]-u*x-v*y
  }
}
/** Half the turn from one bone to the next. The joint between them stays where it is. */
function halve(out:Float32Array,at:number,to:number,a:number,b:number,size:number,x:number,y:number,z:number){
  const o=at+to*12,p=at+a*12,q=at+b*12
  for(let k=0;k<3;k++){
    let l=0
    for(let r=0;r<3;r++){
      const v=out[o+r*4+k]=out[p+r*4+k]+out[q+r*4+k]
      l+=v*v
    }
    l=size/(Math.sqrt(l)||1)
    for(let r=0;r<3;r++)out[o+r*4+k]*=l
  }
  for(let r=0;r<3;r++){
    const i=p+r*4,j=o+r*4
    out[j+3]=out[i]*x+out[i+1]*y+out[i+2]*z+out[i+3]-out[j]*x-out[j+1]*y-out[j+2]*z
  }
}

const L_THIGH=limb(-1,'thigh')*12,R_THIGH=limb(1,'thigh')*12,L_SHIN=limb(-1,'shin')*12,R_SHIN=limb(1,'shin')*12
/** Copy the thigh or shin that is furthest forward or back at a height below the hips. */
function hang(out:Float32Array,at:number,to:number,lOff:number,rOff:number,down:number,way:number){
  const y=HIP-down,l=at+lOff,r=at+rOff
  const from=((out[l+9]*y+out[l+11])-(out[r+9]*y+out[r+11]))*way>0?l:r
  out.copyWithin(at+to*12,from,from+12)
}

export const poseSize=boneCount*12
const bar=new Vector3(),pramAt=new Matrix4()
/** The pram of somebody in their own frame, in metres. */
export const pramFrame=({hold,climb=0}:StreetPerson,out:Matrix4)=>transform(null,hold?.x??0,hold?.y??0,hold?.z??0,climb,hold?.yaw??0,0,1,1,1,out)

/** Pose one person in their own frame, in metres, facing negative z. */
export function strike(actor:StreetPerson,look:Look,time:number,distance:number,out:Float32Array,at:number):Stance{
  const {id,yaw,speed,pose,hand:rail=0,grip=0,sill,footing,officer,checking,robe,hands,reach=1,look:gaze,bow=0,lean:aside=0,rise:up=0,aid,seat=aid==='chair'?.49:.45}=actor
  const a=seed(id+117),b=seed(id+533),beat=a%71
  const cycling=pose==='cycle',sitting=pose==='sit',walking=pose==='walk'
  const costume=!!look.suit
  const h=cycling?1:look.height,old=Math.max(0,look.age-66)/24
  transform(null,0,0,0,0,0,-(actor.bank??0),h,h,h,scaleOnly)
  const gait=footing?.phase??(distance*(cycling?-2.1:4.48/h)+beat)
  const run=footing?.run??0
  const stride=footing?.effort??(walking?Math.min(1,Math.abs(speed)):0)
  const bias=a%2?1:-1
  const sway=Math.sin(time*(1.14+.09*(a%6))+beat),swing=Math.sin(gait)*stride
  const rest=!cycling&&!sitting&&!walking,climbing=footing?.rise,shoes=footing?.feet
  // Somebody who slows down settles into the way they stand.
  const idle=rest?1:walking&&!climbing&&!shoes?1-ease(stride*2):0
  const shift=lerp(.017*stride*Math.cos(gait),bias*(.032+.006*(b%3)+.005*sway),idle)+aside/h
  // Keep both ankles within reach when one shoe is on the lower tread.
  const target=(side:number)=>{
    const lift=stride*Math.max(0,-side*Math.cos(gait))
    const z=Math.asin(.965*side*swing)/(4.48-1.17*run)*(1+.32*lift)
    const y=ANKLE+lift*(.116+.115*run)+(climbing?.(h*side*.092,h*z)??0)/h
    return {y,z,reach:y+Math.sqrt(LEG**2-z*z)}
  }
  // Shoes that stand somewhere in the world, seen from the body.
  const planted=(shoe:Shoe)=>{
    const dx=(shoe.x-actor.x)/h,dz=(shoe.z-actor.z)/h,c=Math.cos(yaw),s=Math.sin(yaw)
    const x=c*dx-s*dz,z=s*dx+c*dz,y=ANKLE+(shoe.y-actor.y)/h
    return {x,y,z,yaw:shoe.yaw-yaw,pitch:shoe.pitch}
  }
  const stands=shoes&&[planted(shoes[0]),planted(shoes[1])],feet=climbing&&!stands?[target(-1),target(1)]:null
  const bounce=.013*stride*(1+.75*run)*Math.cos(2*gait)
  const hipY=cycling?.959:sitting?seat/h+.108:
    stands?.961+up/h:Math.min(.961-.052*swing*swing+bounce+up/h,feet?Math.min(feet[0].reach,feet[1].reach):1)
  const hipZ=cycling?.17:0
  transform(scaleOnly,shift,hipY,hipZ,0,(walking?-.09*swing:0),0,1,1,1,pelvis)
  // One push on the rims for each metre or so, and the hands come back in the air.
  const round=(distance*.85+beat)%1,rolling=aid==='chair'&&Math.abs(speed)>.04,push=rolling?round<.45?ease(round/.45):1-ease((round-.45)/.55):.35
  const stroke=rolling?push:0
  const lean=(cycling?-.42:aid==='chair'?-.02-.12*stroke:sitting?-.11-.05*(b%3):-.04-.045*stride-.15*run+.017*sway)-.13*old-bow
  transform(scaleOnly,shift,hipY,hipZ,lean,.135*swing+.11*bias*idle,.014*sway-shift*1.2,1,1,1,torso)
  const calm=sitting?1:idle
  const still=!hands&&!gaze&&!grip&&calm>0
  const texting=still&&!aid&&(officer?!!checking:!costume&&b%3===1)
  const rider=sitting&&actor.windowSide!==undefined&&!costume&&!actor.towel
  const lap=rider&&look.bag!=='none'
  const glance=Math.tanh(2.2*Math.sin(time*(.39+.05*(b%5))+beat))
  const free=.05*Math.cos(time+beat)+.1*old,around=lerp(.16,.41,idle)*glance
  const window=rider&&still&&b%3===0?-(actor.windowSide??0)*(.74+.12*glance):0
  const nod=gaze?gaze[1]:cycling?.32:texting?lerp(free,(look.hat==='cap'?-.33:-.5)+.022*sway,calm):free,turn=gaze?gaze[0]:texting?lerp(around,-.1,calm):window||around
  transform(torso,0,headPivot[1]-HIP,headPivot[2],nod,turn,.043*sway,1,1,1,head)
  transform(torso,0,.505,-.01,nod*.5,turn*.5,.02*sway,1,1,1,neck)
  put(out,at,bones.pelvis,pelvis,0,HIP,0)
  put(out,at,bones.torso,torso,0,HIP,0)
  put(out,at,bones.head,head,headPivot[0],headPivot[1],headPivot[2])
  put(out,at,bones.neck,neck,0,HIP+.505,-.01)
  halve(out,at,bones.waist,bones.pelvis,bones.torso,h,0,HIP,0)

  const joint=shoulderOf(look),outer=look.top!=='tee'&&look.top!=='dress'
  stance.phone=stance.stick=null
  for(const s of sides){
    const i=s<0?0:1,step=s*swing
    const lift=stride*Math.max(0,-s*Math.cos(gait))
    // Flatten the planted arc and round off the change of direction at toe-off.
    const travel=(stands??feet)?.[i].z??(Math.asin(.965*step)/4.48*(1+.32*lift))
    let footZ=cycling?.11+s*.165*Math.cos(gait):aid==='chair'?-.5:sitting?-.5+.035*(b%4)*(s===bias?1:-.6):
      lerp(travel,s*bias*(.039+.012*(b%5)),idle)
    const spread=sitting?look.form>.5||look.top==='dress'?.004:.03+.012*(a%4):0
    let footX=stands?.[i].x??s*(.092+spread+(.003+.006*(b%6))*idle)
    let footY=(stands??feet)?.[i].y??ANKLE+(cycling?.314-s*.165*Math.sin(gait):lift*.116)+(sill?footRise(sill,h,footX,footZ):0)
    if(aid==='chair')footY+=.084/h
    if(sitting){
      // The feet of a small child hang.
      footZ*=Math.min(1,.4+.6*h**2+.15)
      footY=Math.max(footY,hipY-Math.sqrt(Math.max(.1,(LEG-.012)**2-footZ*footZ)))
    }
    if(stands){
      // A shoe that a sudden stop or turn has left too far away comes along.
      const x=footX-s*.092-shift,y=footY-hipY,z=footZ-hipZ,near=Math.min(1,LEG*.999/Math.hypot(x,y,z))
      footX+=x*(near-1);footY+=y*(near-1);footZ+=z*(near-1)
    }
    const dy=hipY-footY,dz=hipZ-footZ
    const off=footX-s*.092-shift,across=stands?Math.atan2(off,Math.hypot(dy,dz)):off/dy
    const bend=Math.acos(Math.min(1,Math.hypot(dy,dz,stands?off:0)/LEG)),angle=Math.atan2(dz,dy)
    transform(scaleOnly,s*.092+shift,hipY,hipZ,angle+bend,0,across,1,1,1,thigh[i])
    transform(thigh[i],0,-THIGH,0,-2*bend,0,0,1,1,1,shin[i])
    if(stands)transform(scaleOnly,footX,footY,footZ,stands[i].pitch,stands[i].yaw-s*.086,0,1,1,1,foot[i])
    else transform(scaleOnly,footX,footY,footZ,-.24*lift+.1*step*stride,-s*lerp(.086+spread,.14+.064*Number(s===bias),idle),0,1,1,1,foot[i])
    put(out,at,limb(s,'thigh'),thigh[i],s*hip[0],HIP,0)
    put(out,at,limb(s,'shin'),shin[i],s*hip[0],HIP-THIGH,0)
    put(out,at,limb(s,'foot'),foot[i],s*hip[0],ANKLE,0)
    halve(out,at,limb(s,'hip'),bones.pelvis,limb(s,'thigh'),h,s*hip[0],HIP,0)
    halve(out,at,limb(s,'knee'),limb(s,'thigh'),limb(s,'shin'),h,s*hip[0],HIP-THIGH,0)

    // Arms hang, swing, hold on or reach for a point.
    const swinging=.27+.15*stride+.72*run+.14*stride*Math.max(0,step)+.045*sway+.056*s*bias
    transform(torso,s*joint,SHOULDER,0,-.14-lean*.7+(.39+.28*run)*step+.048*sway+.058*s*bias,0,s*(.1+(outer?.05:0)+look.belly*.1),1,1,1,upper[i])
    transform(upper[i],0,-UPPER,0,swinging,0,-s*.1,1,1,1,fore[i])
    let goal:Goal|undefined=s<0?hands?.left:hands?.right,palm=.25,curl=.25,share=1,elbowOut=sitting?.22:.45
    if(goal){curl=.35;share=reach}
    else if(aid==='pram'){
      bar.set(s*HANDLE[0],HANDLE[1]+.02,HANDLE[2]+.02).applyMatrix4(pramFrame(actor,pramAt))
      goal=[bar.x,bar.y,bar.z]
      // Beside the pram only the nearer hand stays on the handle.
      const turned=Math.abs(actor.hold?.yaw??0)
      if(turned>.5&&s*(actor.hold?.yaw??0)>0)share=Math.max(0,1-(turned-.5)/.4)
      curl=1.25;palm=1.3;elbowOut=.3
    }
    else if(aid==='chair'){
      const turn=lerp(-.35,.75,push),r=RIM[3]+(rolling&&round>.45?.05*Math.sin((round-.45)/.55*Math.PI):0)
      goal=[s*(RIM[0]+.01),RIM[1]+r*Math.cos(turn)+.02,RIM[2]-r*Math.sin(turn)];curl=1.1;palm=.1;elbowOut=.35
    }else if(aid==='stick'&&s===1&&!grip){
      // The stick goes with the other foot.
      const other=Math.asin(.965*-swing)/4.48,up=stride*Math.max(0,Math.cos(gait)),z=lerp(other*(1+.32*up),-.02,idle)*h
      const x=.27*look.girth**.5*h,y=(climbing?.(x,z-.16)??0)+up*.07
      goal=[x-.01,(hipY-.075)*h+up*.03,z*.45-.17*h];curl=1.35;palm=.1;elbowOut=.3
      stance.stick=[[x+.035,y,z-.2*h],goal]
    }
    else if(cycling){goal=[s*.268,1.055,-.287];curl=1.15;palm=1.2}
    else if(s===rail&&grip){
      // The grab pole stands .3 m in front of the shoulder line.
      goal=[s*.21,(hipY+SHOULDER-.19)*h,-.303];curl=1.2;palm=0;share=grip
    }else if(texting&&s===1){goal=[.075*h,(hipY+(lap?.31:sitting?.27:.31))*h,-(rider?.34:sitting?.27:.25)*h];palm=-1.05;curl=.74;share=calm}
    else if(lap){
      const top=look.bag==='crossbody'?.173:.215
      goal=[s*(s===bias?.096:.064)*h,(hipY+top+.023)*h,-(.259+.029*s*bias)*h]
      palm=1.28;curl=.42;elbowOut=.16
    }else if(sitting){
      const way=b%5,knee=hipY*h+.105*h
      if(way===2){goal=[s*.028,knee+.012,-.27*h];palm=.9;curl=.6}
      else{goal=[s*(.1+spread*.7)*h,knee+.004*(a%3),-(.285+.02*((a>>3)%4)+(s===bias?.05:0))*h];palm=1.35;curl=.22}
    }else if(idle&&!robe&&!officer&&!costume){
      share=idle
      const way=b%7
      if((way===2||way===5&&s===bias)&&outer){goal=[s*.158*look.girth*h,(hipY-.045)*h,-.1*h];palm=.2;curl=.4;elbowOut=.05}
      else if(way===3&&s===bias&&(look.bag==='backpack'||look.bag==='school')){goal=[s*.115*h,(hipY+.3)*h,-.165*h];palm=.2;curl=1.5}
    }
    if(goal){
      if(share<1){
        const e=fore[i].elements
        const fx=-e[4]*.318+e[12],fy=-e[5]*.318+e[13],fz=-e[6]*.318+e[14]
        goal=[fx+(goal[0]-fx)*share,fy+(goal[1]-fy)*share,fz+(goal[2]-fz)*share]
      }
      reachArm(scaleOnly,torso,s,goal,h,.189/joint,relaxed[0],relaxed[1],elbowOut)
      upper[i].copy(relaxed[0]);fore[i].copy(relaxed[1])
    }
    transform(fore[i],0,-FORE,0,0,s*palm,0,1,1,1,hand[i])
    transform(hand[i],0,-KNUCKLE,0,0,0,-s*(curl-.2),1,1,1,fingers[i])
    putArm(out,at,limb(s,'upper'),upper[i],s,joint,0)
    putArm(out,at,limb(s,'fore'),fore[i],s,joint,UPPER)
    putArm(out,at,limb(s,'hand'),hand[i],s,joint,UPPER+FORE)
    putArm(out,at,limb(s,'fingers'),fingers[i],s,joint,UPPER+FORE+KNUCKLE)
    const c=Math.cos(SPREAD),q=s*Math.sin(SPREAD)
    halve(out,at,limb(s,'shoulder'),bones.torso,limb(s,'upper'),h,s*joint,HIP+SHOULDER,0)
    halve(out,at,limb(s,'elbow'),limb(s,'upper'),limb(s,'fore'),h,s*joint+q*UPPER,HIP+SHOULDER-c*UPPER,0)
    if(texting&&s===1&&goal&&share>.6){
      transform(null,goal[0],goal[1]+.034,goal[2]+.004,-.86,.05,0,1,1,1,phoneAt)
      stance.phone=phoneAt
    }
  }
  hang(out,at,drape.front,L_THIGH,R_THIGH,.4,-1)
  hang(out,at,drape.frontLow,L_SHIN,R_SHIN,.7,-1)
  hang(out,at,drape.back,L_THIGH,R_THIGH,.4,1)
  hang(out,at,drape.backLow,L_SHIN,R_SHIN,.7,1)
  if(look.suit){
    // A tail swings against the hips. Of somebody who sits it lies beside them on the seat.
    const half=tailHalf(look.suit),long=half>.1,tight=actor.aboard||sill||grip,[x,y,z]=tailRoot
    const wag=.2*stride*Math.sin(gait)+(walking?.05:.1)*Math.sin(time*(1.3+.2*(a%4))+beat)
    if(sitting&&long)transform(pelvis,bias*.17,-.052,.03,1.62,0,bias*.16,1,1,1,tail[0])
    else transform(pelvis,x,y-HIP,z-(sitting?.03:0),-(tight?.12:long?.42:.7)-.1*stride,0,wag,1,1,1,tail[0])
    transform(tail[0],0,-half,0,sitting?.05:tight?.1:long?-.5-.12*stride:0,0,sitting?bias*-.3:wag*1.5,1,1,1,tail[1])
    put(out,at,tailBones[0],tail[0],x,y,z)
    put(out,at,tailBones[1],tail[1],x,y-half,z)
  }
  // Where things that are drawn on their own belong, in the world (computed lazily on access).
  poseGen++
  poseX=actor.x;poseY=actor.y;poseZ=actor.z;poseYaw=yaw
  if(stance.phone)phoneAt.premultiply(ensureRaw())
  stance.gait=gait
  return stance
}
