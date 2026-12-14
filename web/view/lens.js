import * as T from 'three'
import {cameraInCar,aisleCamera} from './fleet.js'
import {clamp,mix} from '../core/route.js'

const mobile=globalThis.matchMedia?.('(pointer:coarse)')
const target=new T.Vector3(),desired=new T.Vector3()
const damp=(a,b,k,dt)=>mix(a,b,1-Math.exp(-dt*k))
export const cameras=['cab','saloon','aisle','chase','exterior','front']
export const names={cab:'Driver',saloon:'Window seat',aisle:'Aisle',chase:'Following',exterior:'Trackside',front:'Front window',walk:'On foot',follow:'Over the shoulder',free:'Free camera'}

export class Lens{
  constructor(camera,ground){
    this.eye=camera
    this.ground=ground
    this.reset()
    this.horizon=false
    this.free=null
    this.lastFov=0
  }
  reset(){
    this.yaw=this.pitch=this.wheel=0
    this.smoothY=null
    this.cut=true
  }
  look(game,dx,dy){
    if(this.bird)return this.bird.look(dx,dy)
    if(this.free){
      this.free.yaw-=dx
      this.free.pitch=clamp(this.free.pitch-dy,-1.57,1.57)
    }else if(game.walking||game.standing){
      const p=game.walking?game.walker:game.rider
      p.bearing+=dx
      p.pitch=clamp(p.pitch-dy,-1.48,1.45)
    }else{
      this.yaw-=dx
      this.pitch=clamp(this.pitch-dy,-1.42,1.38)
    }
  }
  zoom(amount){
    if(this.bird)return this.bird.scroll(amount)
    this.wheel=clamp(this.wheel+amount*.001,-1,.87)
  }
  choose(game,v){
    if(this.free)this.free=null
    if(game.walking){
      game.view=v==='follow'?'follow':'walk'
    }else if(game.seated&&v==='aisle')game.stand()
    else if(cameras.includes(v))game.view=v
    this.reset()
  }
  next(game){
    if(game.walking)this.choose(game,game.view==='walk'?'follow':'walk')
    else this.choose(game,cameras[(cameras.indexOf(game.view)+1)%cameras.length])
  }
  frame(fov,shift=0,shiftY=0){
    const c=this.eye,w=innerWidth,h=innerHeight
    const vertical=clamp(fov,28,95)
    if(this.lastFov===vertical&&this.shift===shift&&this.shiftY===shiftY&&this.w===w&&this.h===h)return
    this.lastFov=vertical
    this.shift=shift;this.shiftY=shiftY;this.w=w;this.h=h
    c.fov=vertical;c.aspect=w/h
    if(shift||shiftY)c.setViewOffset(w,h,shift*w,shiftY*h,w,h)
    else c.clearViewOffset()
    c.updateProjectionMatrix()
  }
  // An uninterrupted tracking move. Small differences in truck speed and
  // camera height reveal the stay cables and the island skyline in parallax.
  title(g,t,motion){
    const k=motion?t:0,small=innerWidth<innerHeight
    const r=g.route,s=g.train.s
    const a=r.pose(s+(small?46:41)+Math.sin(k*.081)*5,(small?20:22)+4.8*Math.sin(.109*k))
    const b=r.pose(s-3,0)
    this.eye.position.set(a.x,a.y+8.35+2.35*Math.sin(.114*k),a.z)
    this.eye.lookAt(b.x,b.y+4.4,b.z)
    this.frame(small?62:39,small?-.016:-.093,small?.105:-.035)
  }
  walk(g,dt,opts){
    const p=g.walker,third=g.view==='follow'
    const eye=this.eye
    if(this.smoothY===null||this.cut)this.smoothY=p.y
    this.smoothY=damp(this.smoothY,p.y,25,dt)
    const bob=opts.reduced?0:Math.sin(g.meters*5.2)*Math.min(.011,g.pace*.006)
    const height=this.smoothY+1.657+bob
    eye.position.set(p.x,height,p.z)
    eye.rotation.set(p.pitch,-p.bearing,0,'YXZ')
    if(third){
      const stop=clamp(3.12+this.wheel*1.8,1.2,5.2)
      const dir=eye.getWorldDirection(desired)
      let clear=0
      for(let d=.16;d<=stop+.16;d+=.16){
        const x=p.x-dir.x*d,z=p.z-dir.z*d
        const base=this.ground.surface(x,z)
        if((base.blocked&&base.kind!=='water')||base.y>height-dir.y*d-.16)break
        clear=d
      }
      // Respect occluders immediately. Ease back out after passing a post.
      this.arm=this.cut||opts.reduced||this.arm==null?clear:Math.min(clear,damp(this.arm,clear,9,dt))
      clear=this.arm
      eye.position.addScaledVector(dir,-clear)
      eye.position.y+=clear*.207
      eye.rotation.x-=.113
      g.showAvatar=clear>.88
    }
    this.frame(opts.fov+(third?0:this.wheel*19))
  }
  train(g,fleet,dt,opts){
    const cam=this.eye,train=g.train,route=g.route,mode=g.view
    const rev=train.direction===-1,dir=rev?-1:1
    const fov=opts.fov+this.wheel*20
    const portrait=innerWidth<innerHeight
    if(['cab','saloon','aisle'].includes(mode)){
      // Moving backwards would pass through the headrest. Raise the eye and
      // tilt toward the LCDs, then offset the frustum to keep the road ahead.
      const touch=opts.touch&&mobile?.matches
      const lift=touch&&mode==='cab'&&g.stock!=='valmet'?clamp((1-innerWidth/innerHeight)*.78,0,.41):0
      if(g.standing)aisleCamera(cam,fleet.player,g.rider)
      else cameraInCar(cam,fleet.player,mode,this,rev!==!!train.flip,g.seat,touch,lift)
      this.frame(fov+(mode==='cab'?0:5)+(portrait?12:0)+lift*46,0,-lift*.402)
    }else if(mode==='front'){
      const a=route.pose(train.s+dir*(g.stock==='valmet'?13.44:16.79))
      cam.position.set(a.x,a.y+2.01,a.z)
      cam.rotation.set(this.pitch-.119+Math.atan(a.grade)*dir,-a.bearing+this.yaw+(rev?Math.PI:0),0,'YXZ')
      this.frame(fov+1)
    }else{
      const following=mode==='chase'
      const side=following?0:6.7
      const travel=dir*(following?-1:1)
      const distance=following?30.7:32
      const zoom=Math.exp(this.wheel*.43)
      const a=route.pose(train.s+travel*(10+(distance-10)*Math.cos(this.yaw)*zoom),
        side*Math.cos(this.yaw)+travel*(distance-10)*Math.sin(this.yaw)*zoom)
      const b=route.pose(train.s+dir*(following?3:7))
      const high=clamp((following?6.56:3.64)+this.pitch*18,1.42,28)
      desired.set(a.x,a.y+high,a.z)
      const candidate=this.ground.surface(a.x,a.z)
      if(candidate.blocked&&candidate.kind!=='water'||candidate.y>desired.y-.5){
        const safe=route.pose(train.s+travel*distance*zoom,0)
        desired.set(safe.x,safe.y+Math.max(high,5.1),safe.z)
      }
      target.set(b.x,b.y+1.41,b.z)
      cam.position.lerp(desired,this.cut||opts.reduced?1:1-Math.exp(-18*dt))
      cam.lookAt(target)
      this.frame((following?fov-3:opts.fov-13)+(portrait?11:0))
    }
    if(!opts.reduced){
      const pulse=Math.sin(g.elapsed*11.713)*.00186*Math.min(1,Math.abs(train.speed)/7)
      cam.position.y+=pulse
    }
  }
  fly(state){
    const c=this.eye
    if(!state){
      const rot=new T.Euler().setFromQuaternion(c.quaternion,'YXZ')
      this.free={...c.position,yaw:rot.y,pitch:rot.x,fov:c.fov}
    }else this.free={...state}
    this.reset()
  }
  inspect(dt,input){
    const c=this.eye,p=this.free
    c.rotation.set(p.pitch,p.yaw,0,'YXZ')
    const pace=(input.run?44:input.slow?1.7:9)*dt
    const delta=desired.set(input.right||0,0,-(input.forward||0)).applyQuaternion(c.quaternion)
    delta.y+=input.lift||0
    if(delta.lengthSq()>1)delta.normalize()
    p.x+=delta.x*pace;p.y+=delta.y*pace;p.z+=delta.z*pace
    c.position.set(p.x,p.y,p.z)
    this.frame((p.fov||60)+this.wheel*24)
  }
  update(game,fleet,dt,opts,inputs,menuTime=0){
    if(this.bird)this.bird.update(this,dt,inputs,opts)
    else if(this.free)this.inspect(dt,inputs)
    else if(game.mode==='menu')this.title(game,menuTime,!opts.reduced)
    else if(game.walking)this.walk(game,dt,opts)
    else this.train(game,fleet,dt,opts)
    this.cut=false
    this.eye.updateMatrixWorld()
  }
}
