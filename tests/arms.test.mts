import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {reachArm} from '../web/life/people/arms.js'
import {transform} from '../web/life/people/kit.js'
import {limb} from '../web/life/people/body/clay.js'
import {FORE,SHOULDER,SPREAD,UPPER,hip,shoulderOf} from '../web/life/people/body/figure.js'
import {lookOf} from '../web/life/people/body/look.js'
import {poseSize,strike} from '../web/life/people/body/pose.js'
import {gaitOf,stepping} from '../web/life/people/steps.js'
import type {StreetPerson} from '../web/life/people/index.js'

test('a palm meets its point and the elbow stays joined',()=>{
  for(const size of [.93,1.08])for(const side of [-1,1])for(const at of [[.1,1.3,-.3],[-.2,1,-.35],[.5*side,1.5,-.1],[side*.7,1.4,0]] as const){
    const base=transform(null,40,3,-7,0,1.1,0,size,size,size),torso=transform(base,0,.96,0,-.1,0,0)
    const upper=new Matrix4(),fore=new Matrix4(),v=()=>new Vector3()
    reachArm(base,torso,side,at,size,1,upper,fore)
    const elbow=v().set(0,-.31,0).applyMatrix4(upper),palm=v().set(0,-.318,0).applyMatrix4(fore)
    const goal=v().set(at[0]/size,at[1]/size,at[2]/size).applyMatrix4(base),shoulder=v().setFromMatrixPosition(upper)
    assert.ok(elbow.distanceTo(v().setFromMatrixPosition(fore))<1e-3,'elbow')
    if(goal.distanceTo(shoulder)<.62*size)assert.ok(palm.distanceTo(goal)<1e-3,'palm at '+at)
    else assert.ok(goal.sub(shoulder).normalize().dot(palm.sub(shoulder).normalize())>.999,'straight arm')
    assert.ok(Math.abs(upper.determinant()-size**3)<1e-3&&Math.abs(fore.determinant()-size**3)<1e-3,'no mirroring')
  }
})

/** How the arms of adults go while they walk: degrees each way, whether with the other foot, where the wrist is, up from the hip joint and back, and how far the elbow stands out from the shoulder. */
function arms(speed:number,more:Partial<StreetPerson>={}){
  const out:{id:number;free:boolean;swing:number;against:number;up:number;back:number;out:number}[]=[],pose=new Float32Array(poseSize)
  const at=(bone:number,x:number,y:number)=>[0,4,8].map(r=>pose[bone*12+r]*x+pose[bone*12+r+1]*y+pose[bone*12+r+3])
  for(let id=1;id<600;id+=7){
    const look=lookOf(id,'summer')
    if(look.age<16)continue
    const person:StreetPerson={id,x:0,y:0,z:0,yaw:0,speed,pose:'walk',...more},gait=gaitOf(id,look,person),joint=shoulderOf(look),top=hip[1]+SHOULDER
    const seen:{arm:number;foot:number;up:number;back:number;out:number}[][]=[[],[]]
    let walked=0,time=20,phone=false
    for(let i=0;i<190;i++){
      time+=1/60;walked+=speed/60;person.z-=speed/60
      gait.follow(person,{walked,time,speed,run:0,chance:0})
      phone=!!strike(person,look,time,walked,pose,0,stepping(gait,0)).phone
      if(i>80)for(const [k,side] of [-1,1].entries()){
        const along=(down:number)=>[side*(joint+Math.sin(SPREAD)*down),top-Math.cos(SPREAD)*down] as const
        const shoulder=at(limb(side,'upper'),...along(0)),elbow=at(limb(side,'upper'),...along(UPPER)),wrist=at(limb(side,'hand'),...along(UPPER+FORE))
        seen[k].push({arm:Math.atan2(shoulder[2]-elbow[2],shoulder[1]-elbow[1])*180/Math.PI,foot:-at(limb(-side,'foot'),-side*hip[0],.09)[2],
          up:wrist[1]/look.height-hip[1],back:wrist[2]/look.height,out:side*(elbow[0]-shoulder[0])/look.height})
      }
    }
    // Whoever is on the phone holds one arm up.
    if(!phone)for(const list of seen){
      const mean=(of:(v:typeof list[number])=>number)=>list.reduce((n,v)=>n+of(v),0)/list.length,a=mean(v=>v.arm),f=mean(v=>v.foot),turns=list.map(v=>v.arm)
      out.push({id,free:look.manner.hands==='free',swing:(Math.max(...turns)-Math.min(...turns))/2,against:mean(v=>(v.arm-a)*(v.foot-f))/Math.sqrt(mean(v=>(v.arm-a)**2)*mean(v=>(v.foot-f)**2)),
        up:mean(v=>v.up),back:mean(v=>v.back),out:mean(v=>v.out)})
    }
  }
  return out
}

test('arms swing with the other foot, wider the faster and little with bags',()=>{
  const middle=(list:readonly {swing:number}[])=>list.map(v=>v.swing).sort((a,b)=>a-b)[list.length>>1]
  const [slow,usual,fast]=[.9,1.35,1.75].map(speed=>arms(speed)),bags=arms(1.35,{routine:'shopping',hands:{left:[-.3,.7,0],right:[.3,.7,0]}})
  // Those with their hands in their pockets or behind the back hardly swing.
  const free=usual.filter(v=>v.free),width=middle(free)
  assert.ok(free.length>usual.length*.5&&width>15&&width<25,`${width} degrees each way`)
  for(const {id,swing,against} of [...free,...slow.filter(v=>v.free),...fast,...bags])assert.ok(against>.8&&swing<38,`${id}: ${against}, ${swing} degrees`)
  assert.ok(middle(slow)<width*.8&&middle(fast)>width*1.1&&middle(bags)<width*.45,`${middle(slow)}, ${middle(fast)} and ${middle(bags)}`)
})

test('nobody walks with a hand on the hip or the belly',()=>{
  for(const {id,up,back,out} of arms(1.35)){
    assert.ok(up<0||back>.08,`${id}: the wrist is ${up} above the hip`)
    assert.ok(out<.1,`${id}: the elbow stands ${out} out`)
  }
})
