import * as T from 'three'
import {smooth,type Route} from '../../core/route.js'
import {dress} from '../../render/dress.js'
import {streetLight} from '../../render/lamplight.js'
import {shape} from '../people/kit.js'
import {inhabit} from '../wildlife/motion.js'
import type {StreetPerson} from '../people/index.js'
import type {Foreign} from '../traffic/index.js'
import type {Animal} from '../wildlife/motion.js'
import {TrackWait,WALK,type Street} from './parked.js'

interface StreetLife{
  group:T.Group
  wildlife:{crossing:Animal[]}
  extra:{people:StreetPerson[];boxes:Foreign[]}
}

export type Visitors='geese'|'movers'

export const moverId=(side:number)=>9060+side

export function couch(){
  const geometry=shape(({box})=>{
    box(0xad4a22,0,.05,0,1.96,.21,.76)
    box(0xc45628,0,.4,-.31,1.96,.61,.18,-.12)
    for(const side of [-1,1]){
      box(0xcc622e,.9*side,.29,0,.2,.4,.78)
      box(0xe57841,.4*side,.225,.06,.78,.15,.61)
      box(0xd96834,.4*side,.49,-.17,.77,.44,.17,-.16)
      for(const z of [-.3,.3])box(0x5b3020,.85*side,-.11,z,.08,.15,.08)
    }
  })
  const mesh=new T.Mesh(geometry,dress(new T.MeshLambertMaterial({vertexColors:true}),{},streetLight()))
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

/** A clear path across the player's track and far enough onto the pavement to let a tram through. */
export function pavement(route:Route,street:Street,s:number){
  let width=0
  for(let x=-.6;x<18;x+=.4){
    let walk=true
    for(const d of [-1.4,0,1.4]){
      const p=route.pose(s+d,x),floor=street.surface(p.x,p.z,p.y)
      if(floor.blocked||Math.abs(floor.y-p.y)>.28)return
      walk&&=WALK.has(Number(floor.id))
    }
    width=walk?width+.4:0
    if(width>=1.6&&x>4)return x-.8
  }
}

export class Crossing{
  private wait=new TrackWait()
  private leaving=false
  private progress=0
  private sofa?:ReturnType<typeof couch>
  constructor(readonly route:Route,readonly s:number,readonly kind:Visitors,private readonly end:number){}
  get clear(){return this.progress>=1}
  room(s:number,half:number){return this.clear?Infinity:this.wait.room(this.s-s,half)}
  ring(){if(this.wait.near)this.hurry()}
  hurry(){this.leaving=true}
  update(dt:number,tram:{s:number;speed:number}){
    if(this.wait.update(dt,this.s-tram.s,tram.speed))this.hurry()
    if(this.leaving)this.progress=Math.min(1,this.progress+dt*1.6/this.end)
  }
  draw(life:StreetLife,street:Street){
    const {extra,wildlife}=life
    const at=(d:number,x:number)=>{
      const p=this.route.pose(this.s+d,x)
      p.y=street.surface(p.x,p.z,p.y).y
      return p
    }
    const x=.55+(this.end-.55)*smooth(this.progress),p=at(0,x)
    // Keep the way to the pavement free. Give each lane back as the visitors pass.
    if(!this.clear){
      const steps=Math.ceil((this.end-x)/2.8)
      for(let i=0;i<=steps;i++){
        const point=i?at(0,x+(this.end-x)*i/steps):p
        extra.boxes.push({...point,h:1.55,w:1.45,speed:0})
      }
    }
    const yaw=Math.atan2(-p.tz,p.tx)
    if(this.kind==='geese'){
      for(let i=0;i<6;i++){
        const point=at((i%3-1)*.84,x+(i<3?.54:-.43)+(i%3)*.14)
        const bird=wildlife.crossing[i]??=inhabit({...point,species:'goose',yaw,scale:i%3===0?1:.82,seed:580+i,swimming:false})
        Object.assign(bird,point)
        bird.phase=i*.31+this.progress*this.end*1.7
        bird.state=this.leaving&&!this.clear?'move':'idle'
      }
    }else{
      if(!this.sofa){this.sofa=couch();life.group.add(this.sofa)}
      this.sofa.position.set(p.x,p.y+.69,p.z)
      // Carry it diagonally, then turn along the pavement to set it down.
      const turn=-.95*(1-smooth(this.progress))
      this.sofa.rotation.y=yaw+turn
      for(const side of [-1,1]){
        const feet=at(side*1.21*Math.cos(turn),x-side*1.21*Math.sin(turn))
        extra.people.push({id:moverId(side),x:feet.x,y:feet.y,z:feet.z,yaw:yaw+turn+side*Math.PI/2,
          speed:this.leaving&&!this.clear?1.2:0,pose:'walk'})
      }
    }
  }
  dispose(life:StreetLife){
    life.wildlife.crossing.length=0
    if(this.sofa){
      this.sofa.removeFromParent()
      this.sofa.geometry.dispose()
      this.sofa.material.dispose()
    }
  }
}
