import {lampLevel} from '../../vehicles/saloon/layout.js'
import * as T from 'three'
import {batches,transform} from '../../life/people/kit.js'
import {roomLight} from '../../stations/rail/hall-light.js'
import {keepClear} from '../../life/people/clear.js'
import {createPeople} from '../../life/people/crowd.js'
import type {StreetPerson} from '../../life/people/index.js'
import {clamp,mix,smooth} from '../../core/route.js'
import type {Pedestrian} from '../../travel/session.js'
import type {Landing,Softness} from './landing.js'
import {flight} from './landing.js'
import {createTarget,lean,type Floor} from './target.js'

type Point={x:number;y:number;z:number}
export type Actor=Omit<StreetPerson,'id'>&{id:number}
/** How a passenger without a ticket leaves. */
export type Exit=
  |{kind:'flight';door:Point;out:{x:number;z:number};landing:Landing}
  |{kind:'slide';length:number;house:number;inward:{x:number;z:number};at(along:number):Pedestrian}
export interface Air {clear(x:number,y:number,z:number):boolean;stand(x:number,z:number,y:number):boolean;floor:Floor}
interface Light {season?:string;night:number}

// A moment in the doorway, then the throw.
const WINDUP=.75,DOORWAY=.22
const PLAYER=98231,HOLD=1.6,PORTRAIT=2.6
const tints:Record<Softness,number>={sea:0xcfe6ee,hedge:0x4d7038,snow:0xf4f8fb,leaves:0xc9772c,grass:0x7f9a45}
const quarter=Math.PI/2

export function art(part:ReturnType<typeof batches>['part']){
  const heap=part(1,({ball})=>{
    ball(0xffffff,0,.12,0,1.7,.5,1.55)
    for(let i=0;i<9;i++){
      const a=i*2.4,r=.5+.09*i
      ball(i%2?0xf1f1ee:0xffffff,r*Math.cos(a),.2-.02*i,r*Math.sin(a),.62-.025*i,.36,.55,0,a)
    }
  })
  // Loose leaves and blades keep the heap from reading as one smooth lump.
  const litter=part(1,({box})=>{
    for(let i=0;i<150;i++){
      const a=i*2.39996,r=2*Math.sqrt((i+.5)/150),y=.05+.58*Math.max(0,1-(r/1.7)**2)**.5
      box([0xffffff,0xe2c98a,0xc9a27a,0xf0e0b0][i%4],r*Math.cos(a),y,r*Math.sin(a),.13,.015,.085,Math.sin(i*7),i,Math.cos(i*5)*.8)
    }
  })
  const drop=part(40,({ball})=>ball(0xffffff,0,0,0,.07,.07,.07))
  const ripple=part(2,({tube})=>{tube(0xffffff,0,0,0,1,.035,36)})
  const broom=part(2,({rod,box})=>{
    rod(0xc98f4b,new T.Vector3(0,1.22,-.12),new T.Vector3(0,.06,-.72),.014)
    box(0xb03a2e,0,.05,-.74,.3,.045,.075)
    box(0xe7d9a8,0,.02,-.74,.29,.04,.07)
  })
  return {heap,litter,drop,ripple,broom}
}

/** The fine as seen from behind it: a slip hanging into the top of the view. */
function slip(){
  const canvas=document.createElement('canvas')
  canvas.width=220;canvas.height=290
  const c=canvas.getContext('2d')
  if(c){
    c.fillStyle='#f4efdf';c.fillRect(0,0,220,290)
    // Print shows through the back of the paper, so it reads in reverse.
    c.translate(220,0);c.scale(-1,1)
    c.fillStyle='rgba(150,40,34,.42)';c.fillRect(14,14,192,30)
    c.fillStyle='rgba(40,48,54,.45)';c.textAlign='center'
    const lines=['TARKASTUSMAKSU','KONTROLLAVGIFT','','Matkusti ilman lippua','Reste utan biljett','','Suunta: ylös','Riktning: uppåt']
    for(const [i,line] of lines.entries()){
      c.font=(i<2?'700 21px':'500 17px')+' sans-serif'
      c.fillText(line,110,76+i*25)
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const paper=new T.Mesh(new T.PlaneGeometry(.088,.116,1,1).translate(0,-.058,0),
    new T.MeshBasicMaterial({map,depthTest:false,depthWrite:false,transparent:true,toneMapped:false}))
  paper.name='Tarkastusmaksu'
  paper.renderOrder=999
  paper.frustumCulled=false
  return paper
}

/** Draws the inspectors, the exit and the fine. One set serves every vehicle. */
export function createShow(){
  const root=new T.Group(),figure=new T.Group(),people=new T.Group()
  root.name='Lipuntarkastus'
  root.add(people,figure)
  const cast=batches(people),alone=batches(figure)
  // The Metro has no sun or sky. Its stations light their own people, and this is ours.
  const roof={value:-1e6}
  for(const {materials:{cloth,paint}} of [cast,alone]){roomLight(cloth,roof,.7);roomLight(paint,roof,.7)}
  const crew=createPeople(people,cast.part),flyer=createPeople(figure,alone.part),props=art(cast.part)
  cast.setShadows(false);crew.setShadows(false);flyer.setShadows(true)
  for(const {material} of [crew,flyer])roomLight(material,roof,.7)
  const rings=createTarget(cast.materials.cloth)
  root.add(rings.mesh)
  const travelled=new Map<number,number>(),fine=slip()
  root.add(fine)
  let exit:Exit|undefined,time=0,watch:Point|undefined,portrait:Point|undefined,doorway:Point|undefined
  let path:ReturnType<typeof flight>|undefined,duration=0,landed=false
  let floor:Floor=(_x,_z,y)=>y
  const target=new T.Vector3(),sweep=new T.Matrix4(),slope=new T.Quaternion()

  function shot(air:Air):Point|undefined{
    if(exit?.kind!=='flight')return
    const {door,landing:{soft,apex}}=exit,dx=soft.x-door.x,dz=soft.z-door.z,d=Math.hypot(dx,dz)
    const middle={x:door.x+dx*.45,z:door.z+dz*.45}
    const top={x:middle.x,y:door.y+apex*.8,z:middle.z}
    for(const height of [3.2,7,12])for(const far of [Math.max(15,d*.62),d*.42+7])for(const side of [1,-1]){
      const eye={x:middle.x-dz/d*far*side,y:Math.max(door.y,soft.y)+height,z:middle.z+dx/d*far*side}
      let open=0
      for(const aim of [door,top,soft])for(let i=0;i<9;i++){
        const f=i/9
        if(air.clear(mix(eye.x,aim.x,f),mix(eye.y,aim.y+1,f),mix(eye.z,aim.z,f)))open++
      }
      if(open===27)return eye
    }
  }
  function facing(foot:Pedestrian,air:Air):Point{
    for(let i=0;i<8;i++){
      const a=foot.bearing+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/4
      const x=foot.x+1.75*Math.sin(a),z=foot.z-1.75*Math.cos(a)
      if(air.stand(x,z,foot.y))return {x,y:foot.y+1.62,z}
    }
    return {x:foot.x+Math.sin(foot.bearing),y:foot.y+1.7,z:foot.z-Math.cos(foot.bearing)}
  }
  return {
    root,
    get playing(){return !!exit},
    get landed(){return landed},
    get duration(){return duration},
    /** Light the scene evenly, as underground. */
    indoors(on:boolean){roof.value=on?1e6:-1e6},
    begin(next:Exit,air:Air,reduced:boolean){
      exit=next;time=0;landed=false;floor=air.floor
      rings.mesh.visible=false
      if(next.kind==='flight'){
        path=flight(next.door,next.landing.soft,next.landing.apex)
        duration=path.time
        watch=shot(air)
        time=-WINDUP
        doorway=undefined
        const {door,out}=next
        for(const far of [4.6,3.4,2.4])for(const side of [1,-1]){
          const eye={x:door.x+out.x*far-out.z*side*far*.42,y:door.y+.35,z:door.z+out.z*far+out.x*side*far*.42}
          if(!doorway&&[0,.25,.5,.75].every(f=>air.clear(mix(eye.x,door.x+out.x,f),eye.y,mix(eye.z,door.z+out.z,f))))doorway=eye
        }
        portrait=facing(next.landing.foot,air)
      }else{
        path=undefined
        // The whole lane, the target and the camera behind it.
        const {length,house}=next,end=next.at(length),near=next.at(Math.max(0,length-1)),d=Math.hypot(end.x-near.x,end.z-near.z)||1
        keepClear([...Array.from({length:Math.ceil(length)+1},(_,i)=>({...next.at(Math.min(i,length)),radius:1.5})),
          {...end,radius:Math.max(1.9,house+.8)},{...end,x:end.x+(end.x-near.x)/d*1.6,z:end.z+(end.z-near.z)/d*1.6,radius:1.4}])
        if(house)rings.lay(end,house,floor)
        duration=next.length?Math.max(1.6,2*next.length/6.4):.01
        watch=undefined
        portrait=facing(next.at(next.length),air)
      }
      // A cut shows the result without the flight.
      if(reduced)time=duration+HOLD
    },
    /** Jump to the end of the scene. */
    skip(){if(exit)time=Math.max(time,duration+HOLD+PORTRAIT)},
    clear(){
      exit=undefined;landed=false
      rings.mesh.visible=false
      keepClear([])
      root.visible=false
      travelled.clear()
    },
    dispose(){
      rings.dispose();crew.dispose();flyer.dispose();cast.dispose();alone.dispose();root.removeFromParent()
      fine.geometry.dispose();fine.material.map?.dispose();fine.material.dispose()
    },
    /** Place everything for this frame. Returns true on the frame the scene ends. */
    draw(dt:number,clock:number,light:Light,actors:readonly Actor[],camera:T.PerspectiveCamera,
      frame:(fov:number)=>void,wearing:boolean){
      const season=light.season??'summer'
      // On board they stand in the light of the saloon, like the passengers.
      const lit=exit||roof.value>0?0:lampLevel(light.night)
      crew.material.emissive.setScalar(lit)
      cast.materials.cloth.emissive.setScalar(lit)
      root.visible=true
      cast.reset();alone.reset();crew.begin();flyer.begin()
      fine.visible=wearing&&!exit
      if(fine.visible){
        const sway=.05*Math.sin(clock*1.7)
        camera.updateMatrixWorld()
        fine.position.set(.018,.165*Math.tan(camera.fov*Math.PI/360)/.65,-.215).applyMatrix4(camera.matrixWorld)
        fine.quaternion.copy(camera.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(.18+sway,0,-.07+sway*.4)))
        fine.material.color.setScalar(1-.62*light.night)
      }
      let done=false
      const present=[...actors]
      if(exit){
        time+=dt
        done=time>=duration+HOLD+PORTRAIT
        landed||=time>=duration
        const end=exit.kind==='flight'?exit.landing.foot:exit.at(exit.length)
        const showing=time>=duration+HOLD
        if(showing&&portrait){
          const yaw=Math.atan2(end.x-portrait.x,end.z-portrait.z)
          present.push({id:PLAYER,x:end.x,y:end.y,z:end.z,yaw,speed:0,pose:'stand',fined:true})
          const near=1-.12*smooth((time-duration-HOLD)/PORTRAIT)
          camera.position.set(end.x+(portrait.x-end.x)*near,portrait.y,end.z+(portrait.z-end.z)*near)
          camera.lookAt(end.x,end.y+1.5,end.z)
          frame(38)
        }
        if(exit.kind==='flight'&&path)fly(exit.landing,path,season,showing,camera,frame,clock)
        else if(exit.kind==='slide')curl(exit,showing,present,camera,frame,season,clock)
      }
      for(const a of present){
        // Nobody stands in front of the portrait.
        if(a.officer&&exit&&portrait&&time>=duration+HOLD){
          const end=exit.kind==='flight'?exit.landing.foot:exit.at(exit.length),dx=portrait.x-end.x,dz=portrait.z-end.z,l=Math.hypot(dx,dz)||1
          if(((a.x-end.x)*dx+(a.z-end.z)*dz)/l>.1&&Math.abs((a.x-end.x)*dz-(a.z-end.z)*dx)/l<1)continue
        }
        const d=(travelled.get(a.id)??0)+a.speed*dt
        travelled.set(a.id,d)
        crew.draw(a,clock,season,d,camera.position)
      }
      crew.finish();flyer.finish();cast.flush();alone.flush()
      return done
    }
  }

  function fly(landing:Landing,arc:NonNullable<typeof path>,season:string,showing:boolean,camera:T.PerspectiveCamera,frame:(fov:number)=>void,clock:number){
    const {soft,kind}=landing,t=clamp(time,0,duration),p=arc.at(t),after=time-duration
    const base=transform(null,soft.x,soft.y-(kind==='hedge'?.55:.45),soft.z)
    // A heap lies on the slope below it.
    if(kind==='snow'||kind==='leaves'||kind==='grass')base.multiply(sweep.makeRotationFromQuaternion(
      lean({x:soft.x,y:soft.y-.45,z:soft.z},1.2,floor,slope)))
    const tint=tints[kind],squash=after>0?1-.22*smooth(after*6):1
    if(kind==='snow'||kind==='leaves'||kind==='grass'){
      props.heap(base,tint,0,0,0,0,0,0,1,squash,1)
      if(kind!=='snow')props.litter(base,kind==='leaves'?0xe08a35:0xa7ba62,0,0,0,0,0,0,1,squash,1)
    }
    if(after>0&&after<2){
      for(let i=0;i<34;i++){
        const a=i*2.4,v=1.2+(i*37%19)/7,up=3.4+(i*53%23)/7,y=up*after-4.9*after*after
        if(y<0)continue
        const s=(kind==='sea'?1:.8)*(1+i%3*.35)
        props.drop(base,i%3?tint:0xffffff,Math.cos(a)*v*after,y+.3,Math.sin(a)*v*after,0,0,0,s,s*(kind==='sea'?1.5:1),s)
      }
      if(kind==='sea')for(const k of [0,.35])if(after>k){
        const r=.5+2.6*(after-k)
        props.ripple(base,0xe8f4f6,0,.03,0,0,0,0,r,1,r)
      }
    }
    if(showing){figure.visible=false;return}
    figure.visible=true
    // One and a half turns, so the passenger arrives head first with the legs left over.
    const heading=Math.atan2(soft.x-p.x||soft.x-exitDoor().x,soft.z-p.z||soft.z-exitDoor().z)
    const spin=-3*Math.PI*Math.min(1,t/duration),sunk=after>0?(kind==='hedge'?.12:.5)*smooth(after*7):0
    figure.position.set(p.x,p.y-sunk,p.z)
    figure.rotation.set(spin,heading+Math.PI,0,'YXZ')
    const kick=after>0?.45*Math.max(0,1-after/HOLD)+.12:1
    flyer.draw({id:PLAYER,x:0,y:-.95,z:0,yaw:0,speed:time<0?0:2,pose:time<0?'stand':'walk',fined:after>0,
      footing:{phase:time*(after>0?7:13),effort:time<0?0:kick,run:after>0?0:1,rise:()=>0}},clock,season,0,null)
    if(time<DOORWAY&&doorway){
      if(time<0){
        // Upright on the threshold for the last dignified moment.
        const {out,door}=exit as Extract<Exit,{kind:'flight'}>
        figure.position.set(door.x-out.x*.1,door.y-.12,door.z-out.z*.1)
        figure.rotation.set(0,Math.atan2(-out.x,-out.z),0,'YXZ')
      }
      const door=exitDoor()
      camera.position.set(doorway.x,doorway.y,doorway.z)
      camera.lookAt(door.x,mix(door.y,p.y,.6)+.15,door.z)
      frame(58)
      return
    }
    // A straddling camera keeps the car, the arc and the landing in one picture.
    if(watch){
      camera.position.set(watch.x,watch.y,watch.z)
      target.set(p.x,p.y+.2,p.z)
      if(after>0)target.y+=.4
      camera.lookAt(target)
      const d=target.distanceTo(camera.position)
      frame(clamp(2*Math.atan((after>0?2.7:4.6)/d)*180/Math.PI,12,62))
    }else{
      const door=exitDoor(),dx=soft.x-door.x,dz=soft.z-door.z,d=Math.hypot(dx,dz)
      const lead=after>0?-4.5:4.5,down=after>0?2.6:1.3
      camera.position.set(p.x+dx/d*lead,p.y+down,p.z+dz/d*lead)
      camera.lookAt(p.x,p.y,p.z)
      frame(64)
    }
  }
  function exitDoor(){return exit?.kind==='flight'?exit.door:{x:0,y:0,z:0}}
  function curl(run:Extract<Exit,{kind:'slide'}>,showing:boolean,present:Actor[],camera:T.PerspectiveCamera,frame:(fov:number)=>void,season:string,clock:number){
    const f=Math.min(1,time/duration),along=run.length*(1-(1-f)**2),speed=run.length?2*run.length/duration*(1-f):0
    const p=run.at(along),end=run.at(run.length)
    const near=run.at(Math.max(0,run.length-1)),dx=end.x-near.x||Math.sin(p.bearing),dz=end.z-near.z||-Math.cos(p.bearing),d=Math.hypot(dx,dz)
    const u=dx/d,v=dz/d,yaw=Math.atan2(-u,-v)
    // Two inspectors sweep the platform in front, as in curling.
    for(const i of [0,1]){
      // They step out of the lane before the passenger comes past.
      const stop=smooth((f-.62)/.14),lead=mix(1.45+i*.35,i?.55:-.35,smooth((f-.84)/.16)),aside=mix(i?.62:-.22,1.15+i*.1,stop),
        stroke=speed>.2?.13*(1-stop)*Math.sin(clock*17+i*2):0
      const x=p.x+u*lead+run.inward.x*aside,z=p.z+v*lead+run.inward.z*aside,
        turn=mix(yaw,Math.atan2(run.inward.x,run.inward.z),stop),y=floor(x,z,p.y)
      // The head of the broom follows the ground in front of the feet.
      const rise=Math.atan((floor(x-.74*Math.sin(turn),z-.74*Math.cos(turn),y)-y)/.74)
      // The broom sweeps in front, and stands upright when the work is done.
      transform(null,mix(stroke,.1,stop),.32*stop,.42*stop,mix(rise,-.477,stop),stroke*1.6,0,1,1,1,sweep)
      const grip=(y:number,back:number)=>{const g=target.set(0,y,back).applyMatrix4(sweep);return [g.x,g.y,g.z] as const}
      present.push({id:OFFICERS[i],x,y,z,yaw:turn,speed,pose:speed>.2?'walk':'stand',officer:true,
        bow:.24*(1-stop),look:[0,-.4],hands:{right:grip(1.1,-.182),left:grip(.76,-.358)}})
      props.broom(transform(null,x,y,z,0,turn).multiply(sweep))
    }
    if(showing){figure.visible=false;return}
    figure.visible=true
    figure.position.set(p.x,p.y+.17,p.z)
    // Flat out, turning slowly like the stone.
    figure.rotation.set(-quarter,yaw+Math.PI*2*(along/Math.max(4,run.length))*1.5,0,'YXZ')
    figure.quaternion.premultiply(lean(p,.7,floor,slope))
    flyer.draw({id:PLAYER,x:0,y:-.86,z:0,yaw:0,speed:0,pose:'stand'},clock,season,0,null)
    camera.position.set(end.x+u*2.1-v*.35,end.y+1.95,end.z+v*2.1+u*.35)
    camera.lookAt(mix(p.x,end.x,.25),p.y+.35,mix(p.z,end.z,.25))
    frame(clamp(2*Math.atan(2.4/Math.max(1.6,Math.hypot(p.x-camera.position.x,p.z-camera.position.z)))*180/Math.PI,30,68))
  }
}
/** Two fixed, invented people. */
export const OFFICERS=[70113,70241] as const
export type Show=ReturnType<typeof createShow>
