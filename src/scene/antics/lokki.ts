import * as T from 'three'
import {approach,clamp,mix,smooth} from '../../core/route.js'
import type {StreetPerson} from '../../life/people/index.js'
import {createCast,type Light} from './cast.js'
import {mount,type App,type Host} from './host.js'
import {createSeagull} from './seagull.js'
import {Gull,THEFT} from './timing.js'

const {sin,cos,PI,abs,max,exp}=Math
const flavours=[['Se oli pistaasia.','It was pistachio.'],['Se oli lakritsia.','It was liquorice.'],['Se oli mansikkaa.','It was strawberry.'],['Se oli viimeinen vaniljatötterö.','It was the last vanilla cone.']] as const
const scoops=[0xb9cf8d,0x37353a,0xeba0ab,0xf5e8c0]
const EATER=70519

/** An enormous seagull on the roof. */
export function createLokki(app:App,say:(fi:string,en:string)=>void){
  const cast=createCast('Jäätelö',part=>({cone:part(2,({rod,ball})=>{
    rod(0xd9a55c,new T.Vector3(0,-.14,0),new T.Vector3(0,.02,0),.012,.042,12)
    ball(0xffffff,0,.052,0,.05,.05,.05)
  }),scoop:part(1,({ball})=>{ball(0xffffff,0,.056,0,.053,.05,.053);ball(0xffffff,.012,.11,0,.041,.04,.041)})}))
  const mind=new Gull()
  let bird:ReturnType<typeof createSeagull>|undefined,car:object|undefined,nest=0,age=0,flavour=Math.floor(Math.random()*4)
  let eater:{person:StreetPerson&{y:number};stop:number;cone:boolean;x:number;y:number;z:number}|undefined,tried=-1,last=0,lurch=0,look=0
  const at=new T.Vector3(),aim=new T.Vector3(),hand=new T.Vector3(),dir=new T.Vector3(),base=new T.Matrix4()
  const turn=new T.Quaternion(),over=new T.Quaternion(),grab=new T.Quaternion(),beak=new T.Vector3()

  /** Somebody with an ice cream waits where the gull can reach. They appear long before anybody could see it happen. */
  function wait(host:Host){
    const {mark}=host
    // The stop may be too far away to have loaded, so look again a little later.
    if(!mark||mark.index===tried||mark.ahead<45||age<look)return
    look=age+.5
    const {people}=app.stage.life
    for(const d of [-1.7,-2.4,-3.2,-.9,-4.2,-5.2])for(const out of [2.05,2.35,2.7]){
      const p=host.platform(mark.ahead+d,mark.side*out)
      if(!p||people.some(o=>Math.hypot(o.x-p.x,o.z-p.z)<.75))continue
      const rail=host.ahead(mark.ahead+d)
      const yaw=Math.atan2(p.x-rail.x,p.z-rail.z)
      flavour=(flavour+1)%flavours.length
      tried=mark.index
      eater={person:{id:EATER+mark.index*17,...p,yaw,speed:0,pose:'stand'},stop:mark.index,cone:true,x:p.x,y:p.y,z:p.z}
      return
    }
  }
  function reset(){
    bird?.dispose()
    bird=car=eater=undefined
    tried=-1;age=look=0
    mind.mood='stand';mind.since=0
  }
  return {
    update(dt:number,light:Light,host:Host|undefined){
      if(!host){
        if(bird)reset()
        cast.group.visible=false
        return
      }
      const {shape}=host,[roofY,d,size]=shape.gull,reduced=app.settings.reduced
      if(car!==host.car){
        reset()
        car=host.car
        bird=createSeagull(size)
        nest=host.headroom()<roofY+1.95*size?1:0
      }
      if(!bird)return
      const {sound}=app.stage
      mount(bird.root,host,d)
      bird.root.position.y=roofY
      age+=dt
      if(age-dt<1.6&&age>=1.6)sound.antic('gull')
      const free=(host.headroom()-roofY)/size
      nest=approach(nest,clamp((1.95-free)/.85,0,1),dt*2.2)
      const pull=dt?clamp((host.speed-last)/dt,-3,3):0
      last=host.speed
      lurch=mix(lurch,pull,1-exp(-dt*3))

      // Its own person with an ice cream.
      if(host.aboard)wait(host)
      if(eater&&host.mark?.index!==eater.stop&&Math.hypot(host.ahead(0).x-eater.x,host.ahead(0).z-eater.z)>90)eater=undefined
      let near=false
      if(eater){
        const {person}=eater
        hand.set(eater.x,eater.y,eater.z)
        dir.set(-sin(person.yaw),0,-cos(person.yaw))
        hand.addScaledVector(dir,.3).setY(eater.y+1.3)
        bird.root.updateWorldMatrix(true,false)
        aim.copy(hand)
        bird.root.worldToLocal(aim)
        near=host.stopped&&eater.cone&&aim.length()<5.4
      }
      const event=mind.step(dt,{room:free>1,reach:near&&age>4})
      if(event==='tap')sound.antic('tap')
      else if(event==='steal')sound.antic('gull')
      else if(event==='got'&&eater)eater.cone=false
      else if(event==='swallowed'){
        sound.antic('gulp')
        const [fi,en]=flavours[flavour]
        say(fi,en)
      }
      let face=0
      const {lean,stretch,gulp}=mind,t=light.time,arrival=smooth(age/2.4),down=1-arrival
      // Standing, with the glances of somebody who is not doing anything.
      const glance=reduced?0:.7*sin(t*.9)*smooth(sin(t*.37)*3)+.25*sin(t*2.3)*smooth(sin(t*.51)*4)
      const bob=(reduced?0:.012*sin(t*2.1))-.02*abs(lurch)
      at.set(.02*sin(t*.7),1.78-.86*nest+bob,-.76-.1*nest-.05*lurch)
      dir.set(-sin(glance),-.05,-cos(glance))
      bird.towards(dir,0,turn)
      if(lean>0){
        // Down past the edge of the roof, upside down, and in through the windscreen.
        const s=mind.side,stare=smooth((mind.since-3.4)/.7)*(1-smooth((mind.since-5.6)/.4)),tap=mind.since>2.85&&mind.since<3.5||mind.since>5.85&&mind.since<6.5
        const [eyeX,eyeY]=shape.eye,peck=tap?.075*max(0,sin(mind.since*30)):0
        const from=at.clone()
        aim.set(eyeX+s*mix(.42,.36,stare),eyeY+.13+.03*sin(t*1.3),shape.screen-.66*size-.09+peck).setZ(shape.screen-.62*size-.1+peck-d)
        aim.y-=roofY
        aim.divideScalar(size)
        const edge=new T.Vector3(s*.2,.55,(shape.brow[1]-d)/size-.75),u=1-lean
        at.set(0,0,0).addScaledVector(from,u*u).addScaledVector(edge,2*u*lean).addScaledVector(aim,lean*lean)
        // The head is upside down. It looks at the driver, and then once more with one eye.
        over.setFromEuler(new T.Euler(-PI+.1*sin(t*.8),0,0)).premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),s*(.28+1.12*stare)+.06*sin(t*2.7)))
        const nod=new T.Quaternion().setFromEuler(new T.Euler(-PI*lean,0,0))
        turn.slerp(nod,lean<.5?lean*2:1).slerp(over,smooth((lean-.4)/.6))
      }else if(mind.mood==='steal'&&(eater||stretch>0)){
        if(eater){
          aim.copy(hand)
          bird.root.worldToLocal(aim)
        }
        const from=at.clone(),flat=Math.hypot(aim.x,aim.z)
        // It turns towards the platform, so that the neck goes over the side of the roof.
        face=Math.atan2(-aim.x,-aim.z)*.85*max(stretch,smooth(mind.since/.4)*(1-smooth((mind.since-THEFT.reach)/.6)))
        dir.set(aim.x*.45,-.95*flat,aim.z*.45-.15).normalize()
        bird.towards(dir,0,grab)
        // The point of the beak takes the cone, so the head stays a little behind it.
        const goal=aim.clone().addScaledVector(dir,-.56),middle=new T.Vector3(aim.x*.95,max(1.5,from.y),aim.z*.8-.1),u=1-stretch
        at.set(0,0,0).addScaledVector(from,u*u).addScaledVector(middle,2*u*stretch).addScaledVector(goal,stretch*stretch)
        turn.slerp(grab,smooth(stretch*1.4))
        // Up it goes.
        const swallow=smooth((mind.since-THEFT.back)/.35)*(1-smooth((mind.since-THEFT.swallow)/.4))
        if(swallow){
          bird.towards(dir.set(.02,.97,-.35).normalize(),0,grab)
          turn.slerp(grab,swallow)
          at.y+=.16*swallow
        }
      }
      const held=mind.mood==='steal'&&mind.since>=THEFT.reach&&mind.since<THEFT.back+.55
      const cry=max(smooth((age-1.5)/.15)*(1-smooth((age-3.5)/.3)),mind.mood==='steal'?max(1-smooth((mind.since-.6)/.4),smooth((mind.since-.7)/.2)*(1-smooth((mind.since-THEFT.reach+.05)/.06))):0)
      const balance=reduced?0:.55*smooth((abs(lurch)-.95)/.7)*(1-nest)
      bird.root.position.y+=down*down*7
      bird.root.position.z-=down*down*5*(host.turned?-1:1)
      if(cry>.1&&mind.mood==='stand')bird.towards(dir.set(0,.55,-1).normalize(),0,turn)
      bird.pose({at,turn,yaw:face,pitch:-.05-.42*lean-.3*stretch-.16*nest+.35*down,crouch:max(nest,.3*lean,.25*stretch),spread:max(arrival<1?1:1-smooth((age-2.4)/.4),balance)*(1-nest*.95),
        flap:arrival<1?.55*sin(age*13)*down+.1:.18*sin(t*11)*balance,open:held?.35:cry*.8+.05*max(0,sin(t*.6)),
        blink:t%4.7<.13||lean&&t%2.9<.35?1:0,slack:lean*.1,gulp,over:aim.x*1.05,arch:stretch})
      // The person, and what is left of the ice cream.
      cast.group.visible=!!eater
      if(eater){
        const parent=host.metro?app.stage.metroNetwork!.root:app.stage.scene
        if(cast.group.parent!==parent)parent.add(cast.group)
        cast.begin(light,app.stage.camera)
        const {person,cone}=eater,robbed=!cone,late=robbed&&mind.mood!=='steal',lick=!robbed&&!near&&sin(t*.8)>.55
        cast.draw({...person,look:robbed?late?[0,-.42]:[0,.62]:near?[0,.35]:[0,-.12],bow:late?.1:0,
          hands:{right:lick?[.05,1.4,-.2]:[.13,1.2,-.3],...late?{left:[-.13,1.12,-.27]}:{}}})
        base.makeRotationY(person.yaw).setPosition(person.x,person.y,person.z)
        if(cone){
          const [x,y,z]=lick?[.045,1.5,-.23]:[.125,1.31,-.32]
          cast.props.cone(base,undefined,x,y,z)
          cast.props.scoop(base,scoops[flavour],x,y,z)
        }else if(held){
          bird.root.updateWorldMatrix(true,true)
          beak.set(0,-.06,-.6).applyMatrix4(bird.head.matrixWorld)
          base.makeRotationX(PI*.5).setPosition(beak)
          cast.props.cone(base,undefined,0,-.05,0)
          cast.props.scoop(base,scoops[flavour],0,-.05,0)
        }
        cast.finish()
      }
    },
    /** What the checks look at. */
    get state(){return {mood:mind.mood,since:mind.since,nest,eater:eater&&{x:eater.x,y:eater.y,z:eater.z,stop:eater.stop,cone:eater.cone}}},
    mind,
    dispose(){reset();cast.dispose()},
  }
}
