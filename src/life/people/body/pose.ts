import {Matrix4,Vector3} from 'three'
import type {StreetPerson} from '../index.js'
import type {Shoe} from '../../../core/gait.js'
import {transform} from '../kit.js'
import {reachArm,restElbow} from '../arms.js'
import {seed} from '../kit.js'
import {angle} from '../../../core/route.js'
import {initialLevel} from '../../../render/levels.js'
import {HOOP} from '../../../vehicles/saloon/layout.js'
import {standX,shoulder,footRise} from '../../walkers/pose.js'
import {BALL,boneCount,bones,drape,ease,gazing,lerp,limb,smile,type Fit} from './clay.js'
import {ANKLE,FORE,KNUCKLE,SHOULDER,SPREAD,THIGH,THUMB,TIPS,UPPER,lapBag,handSize,hip,shoulderOf} from './figure.js'
import {HANDLE,RIM} from '../aid.js'
import {EYES,headPivot} from './head.js'
import type {Look} from './look.js'
import {tailBones,tailHalf,tailRoot} from './suit.js'

/** Height of the joint of the toes above the ground, and how far it is ahead of the ankle. */
const HIP=hip[1],LEG=.88,TOE=.02
const sides=[-1,1]
/** What a closed hand holds, out of the palm and down from the wrist, and where `reachArm` brings to a goal. */
const FIST=[.025,.083] as const,REACHED=.051
/** Where the palms go in metres, seen from the person: right, up and back. */
type Goal=readonly [number,number,number]

/** Matrices of the last person that was posed, for things they wear or hold. */
/** The weather as one person feels it, each from 0 to 1: cold, rain on the head, and how far an umbrella is open. */
export interface Air {cold:number;wet:number;umbrella:number;stop?:'folded'|'raised'}
const mild:Air={cold:0,wet:0,umbrella:0}

type Palm=[right:number,up:number,back:number]
export interface Stance {
  base:Matrix4;pelvis:Matrix4;torso:Matrix4;head:Matrix4;fore:readonly [Matrix4,Matrix4];foot:readonly [Matrix4,Matrix4]
  /** The handset in either hand, in the person’s frame. */
  phone:Matrix4|null
  /** Tip and handle of a walking stick in metres in the person's frame. */
  stick:readonly [Goal,Goal]|null
  /** The hand that holds an umbrella, in the person's frame. */
  umbrella:Goal|null
  /** Pedal angle of a cyclist. */
  gait:number
  /** Where the palms grip a bag, lead or controller, in metres in their own frame. */
  palms:readonly [Palm,Palm]
}

const frameCup=new Matrix4().makeRotationX(Math.PI/2)
const pair=()=>[new Matrix4(),new Matrix4()] as const
const scaleOnly=new Matrix4(),pelvis=new Matrix4(),torso=new Matrix4(),head=new Matrix4(),neck=new Matrix4(),eyes=new Matrix4()
const thigh=pair(),shin=pair(),foot=pair(),upper=pair(),fore=pair(),hand=pair(),fingers=pair(),tips=pair(),thumb=pair(),toe=pair(),tail=pair(),relaxed=pair()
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
  phone:null,stick:null,umbrella:null,gait:0,palms:[[0,0,0],[0,0,0]],
}

/** Write `pose` times a shift by minus the joint, as three rows. */
export function put(out:Float32Array,at:number,bone:number,{elements:e}:Matrix4,x:number,y:number,z:number){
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

const limbs=sides.map(s=>({thigh:limb(s,'thigh'),shin:limb(s,'shin'),foot:limb(s,'foot'),hip:limb(s,'hip'),knee:limb(s,'knee'),upper:limb(s,'upper'),
  fore:limb(s,'fore'),hand:limb(s,'hand'),shoulder:limb(s,'shoulder'),elbow:limb(s,'elbow'),fingers:limb(s,'fingers'),toe:limb(s,'toe'),tips:limb(s,'tips'),thumb:limb(s,'thumb')}))
const L_THIGH=limb(-1,'thigh')*12,R_THIGH=limb(1,'thigh')*12,L_SHIN=limb(-1,'shin')*12,R_SHIN=limb(1,'shin')*12
/** Copy the thigh or shin that is furthest forward or back at a height below the hips. Shins are compared just below the knee, where a bent leg comes out furthest. */
function hang(out:Float32Array,at:number,to:number,lOff:number,rOff:number,down:number,way:number){
  const y=HIP-down,l=at+lOff,r=at+rOff
  const from=((out[l+9]*y+out[l+11])-(out[r+9]*y+out[r+11]))*way>0?l:r
  out.copyWithin(at+to*12,from,from+12)
}

export const poseSize=boneCount*12
const bar=new Vector3(),face=new Vector3(),high=new Vector3(),level3=new Vector3(),pramAt=new Matrix4()
/** The pram of somebody in their own frame, in metres. */
export const pramFrame=({hold,climb=0}:StreetPerson,out:Matrix4)=>transform(null,hold?.x??0,hold?.y??0,hold?.z??0,climb,hold?.yaw??0,0,1,1,1,out)

/** Pose one person in their own frame, in metres, facing negative z. */
export function strike(actor:StreetPerson,look:Look,time:number,distance:number,out:Float32Array,at:number,footing=actor.footing,air=mild,fit?:Fit):Stance{
  const {id,yaw,speed,pose,hand:rail=0,grip=0,sill,officer,checking,robe,hands,talks=0,reach=1,look:gaze,bow=0,lean:aside=0,rise:up=0,aid,seat=aid==='chair'?.49:.45}=actor
  const a=seed(id+117),b=seed(id+533),beat=a%71,own=(b>>>9)%16/15,other=(a>>>9)%16/15
  const lowering=actor.settle??0
  const cycling=pose==='cycle',sitting=pose==='sit',walking=pose==='walk'
  const book=actor.routine==='book',costume=!!look.suit,laden=actor.routine==='shopping'
  const h=cycling?1:look.height,old=Math.max(0,look.age-66)/24
  // The cushion extends under the sill. Sit far enough inboard for
  // a winter sleeve and lean into turns only as far as the panel allows.
  const side=actor.windowSide??0,gap=actor.windowGap??Infinity
  const byWall=sitting&&side!==0&&gap<.4
  // On a double seat leave the next passenger room too. The inside
  // seat of a pair is at least half a metre from the wall.
  const room=byWall?Math.max(.269,h*(.265+.14*(look.girth-1))):gap>=.5?.7:0
  const inset=-side*Math.max(0,room-gap)
  transform(null,inset,0,0,0,0,-(actor.bank??0),h,h,h,scaleOnly)
  const gait=footing?.phase??(distance*(cycling?-2.1:4.48/h)+beat)
  const run=footing?.run??0
  const stride=footing?.effort??(walking?Math.min(1,Math.abs(speed)):0)
  const bias=a%2?1:-1
  const {arms,elbows,stoop,nod:chin,toes,track,sway:rock,limp,hands:keep}=look.manner
  // Whoever is late bends the elbows and leans into it.
  const hurry=cycling||sitting?0:ease((Math.abs(speed)-1.4)/.5)*(1-run)
  const sway=Math.sin(time*(1.14+.09*(a%6))+beat),swing=Math.sin(gait)*stride
  const rest=!cycling&&!sitting&&!walking,climbing=footing?.rise,shoes=footing?.feet
  // Somebody who slows down settles into the way they stand.
  const idle=(rest||walking&&!climbing)&&!sitting?1-ease(stride*2):0,moving=cycling||sitting?0:stride
  const rider=sitting&&actor.windowSide!==undefined&&!costume&&!actor.towel
  const seated=rider&&look.legs!==undefined
  // Some read their phone on the way.
  const calm=sitting?1:walking&&!run&&a%11===3?1:idle
  const still=!book&&!hands&&!gaze&&!grip&&calm>0
  const companion=fit&&seated&&still&&!actor.reads&&!actor.drowsy?actor.beside:undefined
  const pair=companion?seed(Math.min(id,companion.id)+317):0
  const chat=companion&&pair%3===0?companion:undefined
  // About half the habitual readers keep their phone away while waiting.
  // Choose the hand before the close-up rig takes over at five metres.
  const atStop=look.legs!==undefined&&actor.watch&&!sitting&&!cycling&&!actor.aboard&&!officer
  const checksPhone=actor.settle===undefined&&!sitting&&b%3===1&&!actor.mate&&(!atStop||!!((a>>>16)&1))
  const readingSide=atStop?-bias:1,phoneLift=atStop?.15*(other-.5):0
  const texting=still&&!chat&&!aid&&!air.umbrella&&(officer?!!checking:!costume&&(actor.reads||checksPhone))
  // One in a dozen of those who are alone is on the phone.
  const calls=!hands&&!gaze&&!grip&&!sitting&&!cycling&&!aid&&!air.umbrella&&!texting&&!costume&&!officer&&!robe&&!actor.mate&&!actor.aboard&&!actor.dog&&!run&&(b>>>13)%12===0
  // Some passengers go on reading or talking as the tram arrives.
  // The phone follows the ear. A passing tram can draw the gaze even
  // before the one they are waiting for comes into view.
  const busy=calls&&!!actor.watch||actor.shoulders!==undefined&&(talks>0||texting&&a%2===0)
  const heed=busy?undefined:actor.heed
  // The eyes can follow a burst mid-stride. Wait for the trailing foot
  // to land before lifting the chest and sharing the weight equally.
  const watching=actor.sky&&heed&&rest&&!shoes?.[0].swinging&&!shoes?.[1].swinging?
    ease((time-actor.sky.from-.6)/.6)*ease((actor.sky.until-time)/.75)*ease(heed[1]/.45)*idle:0
  // Now and then the weight goes to the other leg, and mostly it is on the same one.
  const waiting=atStop&&rest&&!aid&&!grip&&!busy
  const backStep=waiting?actor.stepBack??0:0
  const brace=ease(backStep)
  const leading=backStep&&actor.watch?Math.sign((actor.watch.x-actor.x)*Math.cos(yaw)-(actor.watch.z-actor.z)*Math.sin(yaw)):0
  // The feet keep their place. Let one hip settle over the supporting
  // shoe, with the shoulders and finally the eyes turning farther.
  const settled=atStop&&rest&&!aid&&!grip&&!hands&&!gaze&&!calls&&!actor.sky?idle*(1-brace):0
  const to=actor.mate??actor.watch
  const direction=settled&&to?angle(yaw,Math.atan2(actor.x-to.x,actor.z-to.z)):0
  const company=settled&&actor.mate?Math.max(-1.5,Math.min(1.5,direction)):0
  const along=settled&&!actor.mate&&!texting?
    Math.max(-1.22,Math.min(1.22,direction))*ease(1.65*Math.sin(time*(.31+.12*own)+beat)-.48)*(1-(heed?.[2]??0)):0
  const stanceTurn=settled*(company?.4*company*(1-(heed?.[2]??0)):.35*(other-.5)+.28*along)
  // A passenger can rest a shoulder against the shelter until the
  // tram comes. The boots stay where they were planted.
  const support=settled&&actor.shelter&&!texting&&!actor.mate&&!air.umbrella&&h>.89?
    settled*(1-(heed?.[2]??0)):0
  const panel=support?(actor.shelter??0)/h:0
  // Settle over one leg before tapping the other boot twice in the cold.
  const frost=settled&&air.cold>.5&&!panel&&!air.umbrella&&!backStep&&!texting&&!actor.mate&&b%3===0?
    (time+beat)%(21+b%11):Infinity
  const planting=frost<2?ease(frost/.45)*ease((2-frost)/.45):0
  const tap=frost>.45&&frost<1.55?(frost-.45)%.55:0
  const stamp=tap&&.063*ease(tap/.31)*ease((.48-tap)/.17)
  const resting=idle&&bias*(1-watching)*Math.tanh(3*Math.sin(time*(.13+.013*(b%5))+beat)+.9)
  const weight=backStep?lerp(resting,-bias*.78*Math.sin(2*Math.PI*backStep),ease(5*backStep)*ease(5*(1-backStep))):lerp(resting,bias,planting)
  // Over the foot that stands. On that side the hip is higher, and the shoulder lower.
  const swayRoom=byWall?Math.max(0,gap-room)*.6:Infinity
  const swayAtSeat=aid==='chair'&&actor.aboard?Math.max(-.01,Math.min(.01,aside)):
    byWall&&aside*side>swayRoom?side*swayRoom:aside
  const turned=(footing?.lean??0)+swayAtSeat/h
  let shift=-(.009+.23*track)*rock*moving*Math.sin(gait-1.88)+weight*((fit?.062:.044)+settled*(.012+.012*own)+.007*(b%3)+.004*sway)+turned
  if(panel)shift=lerp(shift,Math.sign(panel)*.124,support)
  const tilt=-lerp(.05,.085,look.form)*rock**.6*moving*(1-.4*run)*Math.sin(gait-.94)+weight*.095
  const twist=.44*stanceTurn-(.06+.03*look.form)*swing*Number(!cycling&&!sitting)
  // Keep both ankles within reach when one shoe is on the lower tread.
  const length=look.legs??1,leg=LEG*length,standingHip=HIP+(leg-LEG)
  const target=(side:number)=>{
    const lift=stride*Math.max(0,-side*Math.cos(gait))
    const z=Math.asin(.965*side*swing)/(4.48-1.17*run)*(1+.32*lift)
    const y=ANKLE+lift*(.116+.115*run)+(climbing?.(h*side*.092,h*z)??0)/h
    return {y,z,reach:y+Math.sqrt(leg**2-z*z)}
  }
  // Shoes that stand somewhere in the world, seen from the body.
  const planted=(shoe:Shoe)=>{
    const dx=(shoe.x-actor.x)/h,dz=(shoe.z-actor.z)/h,c=Math.cos(yaw),s=Math.sin(yaw)
    const x=c*dx-s*dz,z=s*dx+c*dz,y=ANKLE+(shoe.y-actor.y)/h
    return {x,y,z,yaw:shoe.yaw-yaw,pitch:shoe.pitch,bend:shoe.bend}
  }
  const stands=shoes&&[planted(shoes[0]),planted(shoes[1])],feet=climbing&&!stands?[target(-1),target(1)]:null
  const bounce=.013*stride*(1+.75*run)*Math.cos(2*gait)
  let hipY=cycling?.959:sitting?seat/h+.108:
    // The leg that carries the weight is straight, and the other one is bent.
    stands?standingHip+.005*idle-.0075*Math.abs(weight)+(up+(footing?.hips??0))/h:Math.min(standingHip-.052*swing*swing+bounce+up/h,feet?Math.min(feet[0].reach,feet[1].reach):standingHip+.039)
  // At the end of a stride the shorter leg can run out of reach
  // before the heel rises. Let the hips give way above a planted boot.
  if(stands&&shoes&&walking&&look.legs&&moving){
    const low=hipY-.045*moving
    for(let i=0;i<2;i++)if(!shoes[i].swinging){
      const shoe=stands[i],dx=shoe.x-sides[i]*.092-shift
      const reach=(leg*.999)**2-dx*dx-shoe.z*shoe.z
      if(reach>0)hipY=Math.max(low,Math.min(hipY,shoe.y+Math.sqrt(reach)))
    }
  }
  if(watching){
    // Leave the ankles where they landed. Rise just short of locking
    // both knees, with the pelvis over the middle of the stance.
    shift=lerp(shift,stands?(stands[0].x+stands[1].x)/2:0,watching)
    const ankle=stands?Math.min(stands[0].y,stands[1].y):ANKLE
    hipY=lerp(hipY,ankle+leg-.003,watching)
  }
  if(lowering)hipY=lerp(hipY,seat/h+.108,lowering)
  const hipZ=cycling?.17:.16*brace
  transform(scaleOnly,shift,hipY,hipZ,0,twist,tilt,1,1,1,pelvis)
  // One push on the rims for each metre or so, and the hands come back in the air.
  const round=(distance*.85+beat)%1,rolling=aid==='chair'&&Math.abs(speed)>.04,push=rolling?round<.45?ease(round/.45):1-ease((round-.45)/.55):.35
  const stroke=rolling?push:0
  // Some passengers sit forward to read. Others lean back and watch
  // through the window. Keep shoulders and heads on different rhythms.
  const back=seated?.065-.26*other:-.11-.05*(b%3)
  const forward=stoop*(look.legs?.73+.27*stride:.45+.55*stride)
  const forwardLean=(cycling?-.42:aid==='chair'?-.02-.12*stroke:sitting?back:-.03-forward-.045*stride-.05*hurry-.15*run+.012*sway-.016*moving*Math.cos(2*gait))-.13*old-bow-
    (footing?.bow??0)
  // The driver leans towards the left wing of the desk. Keep the
  // gaze on the track while the left shoulder comes forward.
  const pitch=lowering?lerp(forwardLean,.04,lowering)-.34*Math.sin(Math.PI*lowering):actor.driving?-.27:actor.sky?lerp(Math.min(0,forwardLean),.056+.012*own,watching):forwardLean
  // Whoever stands in the frost shivers for a moment now and then.
  const shake=air.cold*idle&&.011*air.cold*idle*Math.sin(time*43+beat)*ease(6*Math.sin(time*(.31+.02*(b%4))+beat)-4.6)
  // The shoulders turn against the hips, a moment later, and to what the eyes have found.
  const follow=busy||sitting?0:actor.shoulders??(heed?.24*heed[0]*heed[2]:0)
  const wring=actor.driving?-.22:(.05+.07*arms+.08*run)*moving*Math.sin(gait-.35)+.07*weight+shake+follow+stanceTurn,slant=actor.driving?.18:.01*sway*idle-tilt*lerp(fit&&rest?.78:.45,.91,settled)-turned*1.2-(look.bag==='tote'&&!sitting?.03:0)
    // A heavy walker rolls over the foot that stands, a sore leg makes the body dip, and one bag pulls the other shoulder up.
    +.05*(rock-1)*moving*Math.sin(gait-1.88)-.09*limp*moving*Math.max(0,Math.sign(limp)*Math.cos(gait))+(laden?.05*(Number(!!hands?.right)-Number(!!hands?.left)):0)
  // The neck bends to follow the screen, with the shoulders over the hips.
  const lean=fit&&texting?lerp(pitch,-.016-bow-(footing?.bow??0),calm):pitch
  // The sleeve extends roughly 5 cm past the shoulder joint. Reach the
  // rest of the way from the hip, keeping the head nearly upright.
  const joint=shoulderOf(look)
  const reachWall=panel?Math.min(.36,Math.max(0,Math.abs(panel)-.124-joint-.048)/SHOULDER):0
  const roll=panel?lerp(slant,-Math.sign(panel)*reachWall,support):slant
  transform(scaleOnly,shift,hipY,hipZ,lean,wring,roll,1,1,1,torso)
  // The reader lowers the phone as the tram catches their eye. Between
  // glances the thumb moves in short strokes with a pause to read.
  const reading=fit&&texting?calm*(1-(heed?.[2]??0)):0
  const scroll=reading?reading*ease(3*Math.sin(time*(2.5+.35*own)+beat)-1.9):0
  const lap=rider&&look.bag!=='none'
  const glance=Math.tanh(2.2*Math.sin(time*(.39+.05*(b%5))+beat))
  // The head stays level and looks ahead while the body under it turns and leans.
  const free=rider?.085*(own-.5)+.035*sway-lean:
    .05*Math.cos(time+beat)-.05+chin-(sitting||cycling?0:lean*.7)-.13*air.wet-.04*air.cold
  const around=lerp(seated?.31:.16,fit?.22:.41,idle)*glance
  const quiet=fit&&rider&&still&&!texting&&!chat
  const doze=quiet&&actor.drowsy?ease(2.4*Math.sin(time*(.19+.047*own)+beat)-1.2):0
  const outside=quiet?ease(1.7*Math.sin(time*(.31+.085*other)+beat)+.34)*(1-doze):Number(b%3===0&&!chat)
  const window=rider&&still&&actor.windowSide?lerp(around,-actor.windowSide*((quiet?.8:.74)+.12*glance),outside):around
  // A look is a direction in the street. Counter the lean of the
  // shoulders so that even a stooping passenger can see down the road.
  const levelLook=actor.driving||(fit||look.legs!==undefined)&&rest&&!bow
  const steady=levelLook?.018+.032*Math.cos(time+beat)+.28*chin-lean-.13*air.wet-.04*air.cold:free
  let nod=gaze?gaze[1]-(levelLook?lean:0):cycling?.32:texting?lerp(steady,(look.hat==='cap'?-.33:-.5)+.022*sway+2*phoneLift,calm):steady,turn=gaze?gaze[0]:texting?lerp(around,-.1*readingSide,calm):window
  // Between looks out of the window, settle on the neighbour or
  // follow the aisle. Leave the head free to follow a conversation.
  if(quiet&&!heed){
    const across=companion?-companion.side*.47:side*.39
    turn=lerp(turn,across,(1-outside)*(.69+.26*other))
  }
  let answering=actor.mate?talks:0
  if(chat){
    // Share a pause, then take turns speaking and nodding in reply.
    const t=(time+pair%29)%(17+pair%9),reply=ease((t-2.7)/.8)
    const share=ease(t/.76)*ease((6.4-t)/.86)
    answering=share*(id<chat.id?reply:1-reply)
    turn=lerp(turn,-chat.side*(.96+.06*glance),share)
    nod+=share*lerp(.043*Math.sin(7*t),.086*Math.sin(5.5*t),id<chat.id?reply:1-reply)
  }
  if(company)turn=lerp(turn,.62*company+.07*glance,settled)
  else if(along)turn+=.69*along*settled
  if(atStop&&calls)turn*=.4
  if(book){nod=-.56-lean+.025*sway;turn=.11*Math.sin(time*.58+beat)}
  if(doze){nod-=.48*doze;turn*=1-doze}
  if(heed){turn=lerp(turn,heed[0],heed[2]);nod=lerp(nod,heed[1]-(sitting?0:lean*.7),heed[2])}
  // A quiet breath and small changes of focus continue between looks,
  // even when a waiting passenger watches one point down the track.
  if(fit&&(rest||rider)&&!actor.driving&&!doze){
    turn+=.043*Math.sin(time*(1.9+.43*other)+beat)
    nod+=.018*sway
  }
  // A passenger beside the glass can lean towards it. An aisle seat
  // gets the same glance without the displacement across its neighbour.
  const towards=quiet&&byWall?side*(.78*outside+doze):0
  const level=actor.driving?turn-wring:moving||heed?turn-wring*.9:turn,upright=actor.driving?-slant:.043*sway*(1-moving)-(sitting?0:roll*.8)-.165*towards
  // Cold and rain pull the shoulders up to the ears.
  const hunch=.014*air.cold+.012*air.wet
  const drop=fit?lerp(.018,.035,ease((17-look.age)/7.5)):0
  transform(torso,.029*towards,headPivot[1]-HIP-hunch*.6-drop-.005*Math.abs(towards),headPivot[2]-hunch*.5,nod,level,upright,1,1,1,head)
  transform(torso,.013*towards,.505-drop*.5,-.01,nod*.5,level*.5,upright*.5,1,1,1,neck)
  put(out,at,bones.pelvis,pelvis,0,HIP,0)
  put(out,at,bones.torso,torso,0,HIP,0)
  put(out,at,bones.head,head,headPivot[0],headPivot[1],headPivot[2])
  put(out,at,bones.neck,neck,0,HIP+.505,-.01)
  // Eyes jump from one thing to the next, and blink every few seconds.
  const jump=Math.floor(time*(.7+.12*(b%4))+beat),wander=(fit?.16:.2)*Math.sin(jump*12.9898+beat)*(texting?.25:1)
  // The sculpted eyes follow a shallower arc. Keep the centre of each iris
  // just ahead of the cornea as the gaze shifts to either side.
  const eyeY=EYES*look.head,arcZ=fit?.eyePivot??(-.02*look.head)
  const lowered=texting?(fit?reading:calm):rider||fit?ease((-nod-lean-.05)/.19):0
  // Follow the light with the eyes before the head catches up. A few
  // keep a straight face. Children tend to smile more broadly.
  const delight=fit&&watching&&a%9?watching*(.73+.27*own)*(.9+.1*Math.sin(time*1.6+beat)):0
  // A 2 mm shift on the shallow eye disc is enough to follow the
  // turn. Readers scan a much smaller arc across the page or screen.
  const aim=fit&&rider&&!gaze&&!doze?
    texting?-.085*readingSide:book?.09*Math.sin(time*2+beat):.23*Math.tanh(3*turn):undefined
  const glanceAt=heed?.[3]??(aim===undefined?wander:aim+.26*wander)
  transform(head,0,eyeY-.0021*lowered+.00068*delight,arcZ,0,(fit?.092:.17)*Math.sin(glanceAt),0,1,1,1,eyes)
  put(out,at,gazing.eyes,eyes,headPivot[0],headPivot[1]+eyeY,headPivot[2]+arcZ)
  const since=(time+beat*1.7)%(2.4+3.4*own),open=since<.08?1-1.7*since/.08:since<.24?-.7+1.7*ease((since-.08)/.16):1
  if(fit){
    // Concentrating on a phone or squinting in the cold softens a smile.
    const expressive=!actor.sky&&!actor.driving
    const focus=expressive?Math.max(reading,air.cold*(.73+.27*sway),hurry*stride):0
    const pause=expressive?(1-doze)*(1-answering)*(1-focus):0
    const tired=pause*ease((.32-look.face.lids)/.29)*(.63+.37*Math.sin(time*.84+beat))
    const amused=pause*ease((75-look.age)/22)*ease((look.face.smile-.3)/.45)*(.55+.45*Math.sin(time*1.35+beat))
    // The upper lid follows the iris down. A blink covers what is still open.
    const rest=.018+.073*(1-look.face.lids)+.15*lowered-.092*delight+.095*tired+.12*amused+.082*focus
    const shut=Math.max(doze,lerp(rest,1,(1-open)/1.7))
    // A passing reply lifts the mouth a little more on one side.
    const reply=answering?.0027*answering*ease(.6+.75*Math.sin(time*2.7+beat)):0
    const hint=.0016*pause*ease((look.face.smile-.36)/.39)+.0074*amused-.00073*tired-.00045*focus
    const lift=(hint+reply+(.0057+.0016*ease((18-look.age)/7))*delight)*look.head
    // The lip corners move apart and back as the cheeks rise.
    transform(head,0,lift,.23*lift,0,0,0,1+lift*16,1,1,eyes)
    put(out,at,smile,eyes,headPivot[0],headPivot[1],headPivot[2])
    transform(head,0,-fit.blink*shut,-fit.blinkOut*shut,0,0,0,1,1,1,eyes)
  }else transform(head,0,eyeY*(1-open),0,0,0,0,1,open,1,eyes)
  put(out,at,gazing.lids,eyes,headPivot[0],headPivot[1],headPivot[2])
  halve(out,at,bones.waist,bones.pelvis,bones.torso,h,0,HIP,0)

  const palmed=handSize(look),outer=look.top!=='tee'&&look.top!=='dress'
  // Some keep their hands in their pockets on the way, and more of them in warm clothes.
  // Children carry school bags and swing their arms. The adult
  // pocket targets fall inside a child's shorter jacket.
  const pockets=look.age>=13
  const skirt=look.bottom==='skirt'||look.bottom==='midi'||look.top==='dress'
  // A thick sleeve needs clearance sooner than a bare forearm.
  const broad=fit&&sitting?ease((look.girth-.98)/.33)+(outer&&!look.bare?.48*ease((look.girth-.88)/.17):0):0
  const spreadArms=fit?(!pockets?.105:skirt?.065:0):0
  const deep=pockets&&walking&&!run&&hurry<.4&&(keep==='pockets'||(a>>>5)%10<(look.top==='puffer'||look.top==='parka'||look.top==='coat'?2:0)+(look.gloves===undefined?4*air.cold:0))
  const behind=keep==='back'&&!sitting&&!cycling&&!run&&!hurry&&!laden&&!aid&&!costume&&!robe&&!officer&&!actor.dog&&look.bag!=='backpack'&&look.bag!=='school'
  // Choose once per rider. A bag or something to read takes precedence.
  const empty=fit&&seated&&still&&!aid&&!texting&&!lap&&!look.cup
  const ledge=byWall&&h>.91?actor.windowLedge:undefined
  const restHands=empty?(b>>>7)%4:-1
  stance.phone=stance.stick=stance.umbrella=null
  for(const s of sides){
    const i=s<0?0:1,on=limbs[i],step=s*swing
    const lift=stride*Math.max(0,-s*Math.cos(gait))
    // Flatten the planted arc and round off the change of direction at toe-off.
    const travel=(stands??feet)?.[i].z??(Math.asin(.965*step)/4.48*(1+.32*lift))
    let footZ=cycling?.11+s*.165*Math.cos(gait):aid==='chair'?-.5:sitting?-.5+.035*(b%4)*(s===bias?1:-.6):
      lerp(travel,s*bias*(.039+.012*(b%5)),idle)
    const spread=sitting?look.form>.5||look.top==='dress'?.004:.03+.012*(a%4):0
    let footX=stands?.[i].x??s*(.092+spread+(.003+.006*(b%6))*idle)
    let footY=(stands??feet)?.[i].y??ANKLE+(cycling?.314-s*.165*Math.sin(gait):lift*.116)+(sill?footRise(sill,h,footX,footZ):0)
    if(s!==bias)footY+=stamp
    if(lowering){
      footZ-=.44*lowering/h
      footX-=side*.14*lowering/h
      footY-=.02*lowering/h
    }
    let pivot=atStop&&rest&&!aid?idle*(.32*(other-.5)-s*(s===bias?.23*own:.025)):0
    if(backStep){
      // The rear shoe moves first. The other carries the weight until
      // it lands. Neither shoe drifts while it is on the ground.
      const progress=ease((backStep-(s===bias?0:.5))*2)
      // Aim the leading toe along the platform as it lifts. Once down,
      // it keeps that angle even while the head follows the cab past.
      if(s===leading)pivot-=s*.31*progress
      footZ+=.16*progress
      footY+=.043*Math.sin(Math.PI*progress)
    }
    if(aid==='chair')footY+=.084/h
    if(sitting){
      // A short rider's lower leg hangs from the edge of the cushion.
      // Reaching down with the whole leg would put the knee inside it.
      footZ*=Math.min(1,.4+.6*h**2+.15)
      if(seated&&fit){
        const shin=leg/2,drop=.02+.056*ease((shin*h-.32)/.115)
        footY=Math.max(footY,hipY-drop-Math.sqrt(shin*shin-(footZ+shin)**2))
      }else footY=Math.max(footY,hipY-Math.sqrt(Math.max(.1,(leg-.012)**2-footZ*footZ)))
    }
    if(stands){
      // A shoe that a sudden stop or turn has left too far away comes along.
      const x=footX-s*.092-shift,y=footY-hipY,z=footZ-hipZ,near=Math.min(1,leg*.999/Math.hypot(x,y,z))
      footX+=x*(near-1);footY+=y*(near-1);footZ+=z*(near-1)
    }
    // The hips carry both joints with them.
    const hipX=shift+s*.092*Math.cos(twist),highY=hipY+s*.092*Math.sin(tilt),deepZ=hipZ-s*.092*Math.sin(twist)
    const dy=highY-footY,dz=deepZ-footZ
    const off=footX-hipX,across=stands?Math.atan2(off,Math.hypot(dy,dz)):off/dy
    const bend=Math.acos(Math.min(1,Math.hypot(dy,dz,stands?off:0)/leg)),angle=Math.atan2(dz,dy)
    transform(scaleOnly,hipX,highY,deepZ,angle+bend,0,across,1,1,1,thigh[i])
    transform(thigh[i],0,-THIGH*length,0,-2*bend,0,0,1,length,1,shin[i])
    // Lengthen along each bone after rotating the knee, so a bent leg
    // does not stretch across its width or change the size of the boot.
    if(length!==1)for(let k=4;k<=6;k++)thigh[i].elements[k]*=length
    if(stands)transform(scaleOnly,footX,footY,footZ,stands[i].pitch,stands[i].yaw+pivot-s*lerp(toes,Math.max(toes,.13)+.07*Number(s*weight<0),idle),0,1,1,1,foot[i])
    else transform(scaleOnly,footX,footY,footZ,-.24*lift+.1*step*stride,pivot-s*lerp(.086+spread,.14+.064*Number(s===bias),idle),0,1,1,1,foot[i])
    put(out,at,on.thigh,thigh[i],s*hip[0],HIP,0)
    put(out,at,on.shin,shin[i],s*hip[0],HIP-THIGH,0)
    transform(foot[i],0,TOE-ANKLE,-BALL,stands?.[i].bend??0,0,0,1,1,1,toe[i])
    put(out,at,on.foot,foot[i],s*hip[0],ANKLE,0)
    put(out,at,on.toe,toe[i],s*hip[0],TOE,-BALL)
    halve(out,at,on.hip,bones.pelvis,on.thigh,h,s*hip[0],HIP,0)
    halve(out,at,on.knee,on.thigh,on.shin,h,s*hip[0],HIP-THIGH,0)

    // Arms hang, swing, hold on or reach for a point.
    // They swing against the leg, forward more than back, and the forearm follows the upper arm.
    const load=laden&&!!(s<0?hands?.left:hands?.right)
    const forth=s*moving*Math.sin(gait-.3),after=Math.max(0,s*moving*Math.sin(gait-.75))*(load?.25:1)
    // The two never swing alike, and no arm keeps on in the same way.
    const wide=(.32+.12*run)*arms*(1+.25*hurry)*(s===bias?1:.42+.5*((a>>>13)%8)/7)*(.86+.2*Math.sin(time*(.27+.03*(b%4))+s+beat))*(load?.3:1)
    const swinging=.19+.08*other+(.07+elbows+.18*hurry)*stride+1.15*ease(run*1.6)+(.22+.2*own)*after+.045*sway*idle+.056*s*bias
    const settle=fit&&!aid&&!grip&&!hands&&!cycling&&!actor.driving?
      (rider?1:idle)*(.012+.005*s*bias-.002*sway)*(1-.8*air.cold):0
    transform(torso,s*joint,SHOULDER+hunch-settle,-hunch*.4,-.12-lean*.8+wide*forth+.048*sway*idle+.03*s*bias,0,s*(.1+(outer?.05:0)+look.belly*.1-.05*forth+spreadArms),1,1,1,upper[i])
    transform(upper[i],0,-UPPER,0,swinging,0,-s*.1,1,1,1,fore[i])
    // The arm beside a window must stay tucked against the wall.
    const clearance=byWall&&s===side?0:broad
    const atEar=atStop&&calls&&s===-bias
    const cup=fit&&sitting&&look.cup&&s===1
    let pocket=0,fold=0,onBag=false,holdSide=false,cross=0
    let goal:Goal|undefined=laden?undefined:s<0?hands?.left:hands?.right,palm=.3,curl=load?1.45:.56+.2*other+.8*run,share=1,elbowOut=sitting?.22:.45,elbowBack=.35
    if(book){
      goal=[s*.117*h,(hipY+.304+.008*sway)*h,-.325*h]
      palm=.7;curl=.77;elbowOut=.24
    }else if(goal&&actor.driving){
      // Knuckles over the controller, fingers around the far side.
      palm=1.47;curl=1.34;elbowOut=.32
    }else if(goal){
      // Things of an errand and a lead have a handle.
      curl=actor.routine||actor.dog?1.35:.5;share=reach
    }
    else if(s===1&&air.umbrella){
      goal=air.stop==='folded'?[.254*h,(hipY+.025)*h,-.145*h]:[.185*h,(hipY+.305+(air.stop==='raised'?.093*own:0))*h,-.19*h]
      curl=1.3;palm=.1;elbowOut=.3;share=ease(air.umbrella*2)
      stance.umbrella=goal
    }
    else if(aid==='pram'){
      bar.set(s*HANDLE[0],HANDLE[1],HANDLE[2]).applyMatrix4(pramFrame(actor,pramAt))
      goal=[bar.x,bar.y,bar.z]
      // Beside the pram only the nearer hand stays on the handle.
      const turned=Math.abs(actor.hold?.yaw??0)
      if(turned>.5&&s*(actor.hold?.yaw??0)>0)share=Math.max(0,1-(turned-.5)/.4)
      curl=1.25;palm=1.3;elbowOut=.3
    }
    else if(aid==='chair'){
      const turn=lerp(-.35,.75,push),r=RIM[3]+(rolling&&round>.45?.05*Math.sin((round-.45)/.55*Math.PI):0)
      goal=[s*RIM[0],RIM[1]+r*Math.cos(turn),RIM[2]-r*Math.sin(turn)];curl=1.1;palm=.1;elbowOut=.35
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
      const height=(hipY+SHOULDER-.19)*h
      if(actor.aboard&&initialLevel.passes===3){
        // Leave half a fist below the turn of the hoop and keep off the stop button.
        const bend=HOOP.top-(HOOP.outer-HOOP.inner)/2
        const reach=h<.8?Math.min(.70,height):Math.max(.96,Math.min(height,bend-.36-.05))
        goal=[s*(shoulder+HOOP.offset-.065),reach,standX-HOOP.inner]
      }else goal=[s*shoulder,height,-.303]
      curl=1.2;palm=0;share=grip
    }else if(texting&&s===readingSide){
      const lower=fit&&!sitting?.128*(calm-reading):0
      if(fit||atStop){
        bar.set(0,EYES*look.head,-.076*look.head).applyMatrix4(head)
        goal=[bar.x-inset+s*(.071*h+.31*lower),bar.y-.19-.133*h-lower+.004*sway+phoneLift,bar.z-.212+.058*h+.33*lower-phoneLift*.7]
      }else goal=[.075*h,(hipY+(lap?.31:sitting?.27:.31))*h,-(rider?.34:sitting?.27:.25)*h]
      curl=.62;share=calm
    }
    else if(cup){
      goal=[.127*h,(hipY+.234+Math.max(0,fit.lap-.09)+.004*sway)*h,-.266*h];elbowOut=.18
    }
    else if(lap){
      const {y:top,w,d}=lapBag(look)
      if(fit){
        // The elbow can hang below the bag. Aim at the wrist, then let
        // the fingers lie along its top and curl over the nearer seam.
        onBag=true
        holdSide=s!==bias&&(b>>>13)%3!==0
        if(holdSide){
          goal=[(shift+s*(w+.021))*h,(hipY+top-.032)*h,(-.266+Math.max(d,.08))*h]
          palm=.1;curl=.54
        }else{
          goal=[(shift+s*w*.61)*h,(hipY+top+.023)*h,-(.184+.013*s*bias+.022*own-(look.bag==='tote'?.012:0))*h]
          palm=1.54;curl=s===bias?.23:.12
        }
      }else{
        goal=[s*(s===bias?.096:.064)*h,(hipY+top+.023)*h,-(.259+.029*s*bias)*h]
        palm=1.28;curl=.42
      }
      elbowOut=.16+.09*clearance;elbowBack-=.28*clearance
    }else if(fit&&(restHands===0||restHands===1)){
      // Forearms converge over the lap. Either the fingers meet in
      // the middle or the dominant hand lies over the other one.
      const stacked=restHands===1
      cross=stacked?1.09:.89
      const top=stacked&&s===bias
      const depth=.204+.018*s*bias+.034*look.belly
      bar.set(0,-depth,-fit.lap).applyMatrix4(thigh[i])
      goal=[s*(stacked?.072:.124)*h,bar.y+(top?.064:.024)*h,-depth*h]
      palm=stacked?1.49:1.04;curl=stacked?.25:.54;elbowOut=.24;elbowBack=-.17
    }else if(restHands===2&&outer&&s===(byWall?-side:bias)){
      bar.set(s*.139*look.girth,.054,-.082).applyMatrix4(torso)
      goal=[bar.x-inset,bar.y,bar.z];palm=.27;curl=.83;elbowOut=.32;elbowBack=-.17;pocket=1
    }else if(restHands===3&&ledge!==undefined&&s===side){
      // Keep the sleeve inside the glass and turn the hand towards the chin.
      restElbow(scaleOnly,torso,s,joint,.414-settle,h,gap-s*inset,ledge,upper[i],fore[i])
      palm=.34;curl=.72
    }else if((sitting||lowering)&&fit){
      if(lowering)share=ease(lowering*1.6)
      // In the seat the thigh can slope down or up with the height of the
      // passenger. Rest the centre of the palm above that particular leg.
      bar.set(0,-.265-.028*Number(s===bias)-.048*ease((broad-.5)/.98),-fit.lap-.014-.007*ease((footY-ANKLE)/.05)).applyMatrix4(thigh[i])
      goal=[bar.x-inset,bar.y,bar.z];palm=1.57;curl=.078;elbowOut=.2+.09*clearance;elbowBack-=.28*clearance
    }else if(sitting){
      const way=b%5,knee=hipY*h+.105*h
      if(way===2){goal=[s*.028,knee+.012,-.27*h];palm=.9;curl=.6}
      else{goal=[s*(.1+spread*.7)*h,knee+.004*(a%3),-(.285+.02*((a>>3)%4)+(s===bias?.05:0))*h];palm=1.35;curl=.22}
    }else if(atEar){
      // The receiver sits against the ear. Bend the elbow forward, away
      // from the next passenger, with the wrist just below the jaw.
      bar.set(s*(.092*look.head+.0227*palmed),-.033*look.head,-.076).applyMatrix4(head)
      goal=[bar.x-inset,bar.y,bar.z];curl=.62;elbowOut=.16;elbowBack=-1.7
    }else if(calls&&s===-bias){
      // The hand goes where the ear goes, with the elbow in front.
      bar.set(s*.118*look.head,.035*look.head,-.02).applyMatrix4(head)
      goal=[bar.x,bar.y,bar.z];curl=.62;elbowOut=.9;elbowBack=-.6
    }else if(talks&&s===bias&&!load){
      // Whoever talks shows it with a hand, in bursts.
      share=talks*(1-watching)*ease(1.6*Math.sin(time*(1.1+.1*(b%3))+beat)+.35)
      goal=[s*(.15+.05*Math.sin(time*2.9+beat))*h,(hipY+.17+.05*Math.sin(time*4.3+beat))*h,(-.3-.04*Math.sin(time*3.7))*h];palm=1.1;curl=.5
    }else if(behind){goal=[s*.035*h,(hipY+(s===bias?.05:.015))*h,(.135*look.girth+.02*Number(s===bias))*h];palm=2.6;curl=.7;elbowOut=.55}
    else if(!load&&!robe&&!officer&&!costume&&!cycling&&pockets&&(idle||deep)){
      share=deep?1:idle
      const way=deep&&outer?s===bias||(a>>>9)%3?2:6:b%7
      if(fit&&look.top==='jacket'&&idle&&s===bias&&!actor.dog&&!aid&&!hands&&!grip&&!air.umbrella){
        // The wrist meets the slant of the welt. The fingers go underneath.
        bar.set(s*.112*look.girth,.035,-.086).applyMatrix4(torso)
        goal=[bar.x,bar.y,bar.z];palm=.32;curl=.68;elbowOut=.63;elbowBack=.52;pocket=share
      }
      else if((way===2||way===5&&s===bias)&&outer){
        if(fit){
          // A hand in a pocket follows the coat as the shoulders turn.
          bar.set(s*.139*look.girth,-.018,-.064).applyMatrix4(torso)
          goal=[bar.x,bar.y,bar.z]
        }else goal=[s*.142*look.girth*h,(hipY-.035)*h,-.03*h]
        palm=.2;curl=.95;elbowOut=.2;elbowBack=1
      }
      else if(way===4&&idle&&!walking&&!(atStop&&(texting||calls))){
        share=idle;palm=1.1;curl=.7
        if(fit){
          // Rest one hand over the other in front of the waistband.
          // Let the elbows clear the sides even when the torso turns.
          fold=share
          const depth=.231+.121*look.belly+(outer?.03:0)
          bar.set(s*.057,-.012+.068*look.belly-.013*s*bias,-depth-.018*s*bias).applyMatrix4(torso)
          goal=[bar.x,bar.y,bar.z];elbowOut=.23+.21*look.belly;elbowBack=.13
        }else{
          goal=[s*.022*h,(hipY-.035-.012*s*bias)*h,-(.185+.02*s*bias)*look.girth**.5*h];elbowOut=.2
        }
      }
      else if((way===3||atStop&&way===5)&&s===bias&&(look.bag==='backpack'||look.bag==='school')){
        if(fit?.strap){
          const [x,y,z]=fit.strap
          bar.set(s*(x+.013),y,z-.015).applyMatrix4(torso)
          goal=[bar.x,bar.y,bar.z];palm=-1.05;curl=1.32
        }else{goal=[s*.115*h,(hipY+.3)*h,-.165*h];palm=.2;curl=1.5}
      }
    }
    if(fit&&actor.sky&&actor.pointing&&s===actor.sky.side&&!air.umbrella){
      // Start from the hand as it is, even in a pocket or mid-conversation.
      const {from,until}=actor.sky
      const lift=ease((time-from-.65)/.55)*ease((Math.min(until,from+4)-time-.25)/.72)
      if(lift){
        const e=fore[i].elements
        const reach=(k:0|1|2,to:number)=>{
          const rest=e[12+k]-.318*e[4+k]
          return lerp(goal?lerp(rest,goal[k],share):rest,to*h,lift)
        }
        goal=[reach(0,s*.2-.46*Math.sin(turn)),reach(1,hipY+SHOULDER+.27),reach(2,-.46*Math.cos(turn))]
        palm=lerp(palm,.3,lift);curl=lerp(curl,.32,lift)
        elbowOut=lerp(elbowOut,.45,lift);elbowBack=lerp(elbowBack,.35,lift)
        share=1;pocket*=1-lift;fold*=1-lift
      }
    }
    if(fit&&waiting&&!planting&&look.scarf!==undefined&&s===bias&&!hands&&!texting&&!calls&&!air.umbrella){
      const t=(time+beat)%(21+b%13)
      if(t<2.1){
        // Touch the near fold with curled fingers. The thinner jacket
        // leaves the end of the scarf closer to the chest.
        const adjust=ease(t/.66)*ease((2.1-t)/.72)
        const depth=look.top==='jacket'?.135:.145
        bar.set(s*.07,.425+.02*ease((t-.62)/.54),-depth-.18*(1-adjust)).applyMatrix4(torso)
        const e=fore[i].elements
        const reach=(k:0|1|2)=>(goal?.[k]??e[12+k]-.318*e[4+k])
        goal=[lerp(reach(0),bar.x,adjust),lerp(reach(1),bar.y,adjust),lerp(reach(2),bar.z,adjust)]
        // A hand coming out of a pocket needs the same wrist and
        // elbow as one that was hanging by the side.
        palm=lerp(palm,.52,adjust);curl=lerp(curl,1.18,adjust)
        elbowOut=lerp(elbowOut,.75,adjust);elbowBack=lerp(elbowBack,.4,adjust)
        share=lerp(share,1,adjust);pocket*=1-adjust;fold*=1-adjust
      }
    }
    if(goal){
      if(byWall&&s===side)elbowOut=cross?.17:.025
      if(aid==='chair'&&actor.aboard){elbowOut=.02;elbowBack=1}
      if(share<1){
        const e=fore[i].elements
        const fx=-e[4]*.318+e[12]-inset,fy=-e[5]*.318+e[13],fz=-e[6]*.318+e[14]
        goal=[fx+(goal[0]-fx)*share,fy+(goal[1]-fy)*share,fz+(goal[2]-fz)*share]
      }
      reachArm(scaleOnly,torso,s,goal,h,.189/joint,relaxed[0],relaxed[1],elbowOut,elbowBack,.414-settle,atEar||onBag||cross?FORE:undefined)
      if(curl>1){
        // The palm goes beside what it holds, so that the fingers can close around it.
        // Near full extension the wrist turns as the elbow opens.
        // Recalculate the grip once more for the long reach to a lever.
        for(let pass=0;pass<(actor.driving?2:1);pass++){
          const {elements:e}=transform(relaxed[1],0,-FORE,0,0,s*palm,0,1,1,1,hand[i])
          const clear=(k:0|1|2)=>goal![k]+share*(e[k]*s*FIST[0]+e[4+k]*(FIST[1]*palmed-REACHED))
          reachArm(scaleOnly,torso,s,[clear(0),clear(1),clear(2)],h,.189/joint,relaxed[0],relaxed[1],elbowOut,elbowBack,.414-settle)
        }
      }
      upper[i].copy(relaxed[0]);fore[i].copy(relaxed[1])
    }
    const phoning=goal&&share>.6&&(texting&&s===readingSide||calls&&s===-bias)
    if(phoning&&!atEar){
      // The palm turns to the eyes, or to the ear.
      const e=head.elements,f=fore[i].elements,ahead=texting?.1:.01,to=(k:0|1|2)=>e[12+k]+e[4+k]*(texting?.1:.09)-e[8+k]*ahead-f[12+k]+f[4+k]*FORE
      const over=(o:0|8)=>f[o]*to(0)+f[o+1]*to(1)+f[o+2]*to(2)
      palm=s*Math.atan2(s*over(8),-s*over(0))
    }
    transform(fore[i],0,-FORE,0,-.95*pocket,s*palm,0,1,1,1,hand[i])
    if(onBag||cross){
      const rest=transform(scaleOnly,0,0,0,0,holdSide?0:s*(cross||.13+.23*other),0,1,1,1,relaxed[0])
      transform(rest,0,0,0,holdSide?1.39:Math.PI/2,s*palm,0,1,1,1,relaxed[1])
      hand[i].copy(relaxed[1].copyPosition(hand[i]))
    }
    if(atEar){
      // Keep the glass towards the cheek as the head moves.
      transform(head,0,0,0,Math.PI+.27,0,0,1,1,1,relaxed[0]).copyPosition(hand[i])
      hand[i].copy(relaxed[0])
    }
    if(fold){
      // Keep the wrist at the end of the forearm. Turn the fingers
      // back across the waistband, thumb up, as the hands meet.
      const m=hand[i].elements
      const pitch=1.58-.52*look.belly-(outer?.12:0)
      transform(torso,0,0,0,pitch,s*.42,-s*Math.PI/2,1,1,1,relaxed[0])
      const r=relaxed[0].elements
      for(let j=0;j<12;j++)m[j]=lerp(m[j],r[j],fold)
    }
    if(cup){
      // Turn the wrist upright whatever angle the forearm makes to the lap.
      const e=hand[i].elements,yaw=Math.atan2(e[4],e[6])
      transform(null,e[12],e[13],e[14],0,yaw,0,h,h,h,hand[i])
      hand[i].multiply(frameCup)
    }
    if(load||actor.dog||actor.driving||book||hands){
      const {elements:e}=hand[i],held=stance.palms[i]
      for(let k=0;k<3;k++)held[k]=e[12+k]-e[k]*s*FIST[0]-e[4+k]*FIST[1]*palmed
    }
    // The knuckles bend a little less than the next joints, and the thumb closes over them.
    const close=phoning?.55:ease((curl-.45)/.8),down=THUMB[1]*palmed,ox=s*THUMB[0]*palmed,oz=THUMB[2]*palmed-.006
    const grasp=fit?ease((curl-.7)/.5):0
    const flat=(fit||atEar)&&phoning
    const knuckle=cup?.35:flat?.052:phoning?.16:(fit?lerp(.46,.79,grasp):.74)*curl
    const end=cup?.79:flat?-.04:phoning?.75:(fit?lerp(.83,1.06,grasp):1.05)*curl
    transform(hand[i],0,-KNUCKLE*palmed,0,0,0,-s*knuckle,1,1,1,fingers[i])
    transform(fingers[i],0,(KNUCKLE-TIPS)*palmed,0,0,0,-s*end,1,1,1,tips[i])
    // Reach over the rim from the thumb side, then slide along the glass.
    const thumbTurn=cup?.55:flat?.855+.06*scroll:.12+1.05*close+(s===1?.36*scroll:0)
    transform(hand[i],ox,-down,oz,flat?.08-.1*scroll:0,s*thumbTurn,-s*(cup?1.00:flat?.02:.42*close),1,1,1,thumb[i])
    putArm(out,at,on.upper,upper[i],s,joint,0)
    putArm(out,at,on.fore,fore[i],s,joint,UPPER)
    putArm(out,at,on.hand,hand[i],s,joint,UPPER+FORE)
    putArm(out,at,on.fingers,fingers[i],s,joint,UPPER+FORE+KNUCKLE*palmed)
    putArm(out,at,on.tips,tips[i],s,joint,UPPER+FORE+TIPS*palmed)
    putArm(out,at,on.thumb,thumb[i],s,joint,UPPER+FORE+down)
    // The root of the thumb lies beside the middle of the arm.
    for(let r=0;r<3;r++)out[at+on.thumb*12+r*4+3]-=thumb[i].elements[r]*ox+thumb[i].elements[8+r]*oz
    const c=Math.cos(SPREAD),q=s*Math.sin(SPREAD)
    halve(out,at,on.shoulder,bones.torso,on.upper,h,s*joint,HIP+SHOULDER,0)
    halve(out,at,on.elbow,on.upper,on.fore,h,s*joint+q*UPPER,HIP+SHOULDER-c*UPPER,0)
    if(flat){
      // In the hand frame the case lies diagonally across the pads.
      // Keep that contact as the wrist turns to the eyes or the ear.
      const c=Math.cos(.555),u=Math.sin(.555)
      phoneAt.set(0,0,-s,-s*.0227*palmed,
        s*u,-c,0,(-.107+.006*u)*palmed,
        -s*c,-u,0,-.006*c*palmed,
        0,0,0,1)
      phoneAt.scale(bar.setScalar(palmed))
      stance.phone=phoneAt.premultiply(hand[i])
    }else if(phoning){
      const e=hand[i].elements,under=.096*palmed
      face.set(-s*e[0],-s*e[1],-s*e[2]).normalize()
      high.set(0,1,texting?-.75:-.45).addScaledVector(face,-high.dot(face)).normalize()
      phoneAt.makeBasis(level3.crossVectors(high,face),high,face)
      phoneAt.setPosition(e[12]-e[4]*under+face.x*.0235*h,e[13]-e[5]*under+face.y*.0235*h,e[14]-e[6]*under+face.z*.0235*h)
      stance.phone=phoneAt
    }
  }
  hang(out,at,drape.front,L_THIGH,R_THIGH,.4,-1)
  hang(out,at,drape.frontLow,L_SHIN,R_SHIN,.5,-1)
  hang(out,at,drape.back,L_THIGH,R_THIGH,.4,1)
  hang(out,at,drape.backLow,L_SHIN,R_SHIN,.5,1)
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
