import * as T from 'three'
import {approach,smooth} from '../../core/route.js'
import {shape as build,V} from '../../life/people/kit.js'
import {lampLevel} from '../../vehicles/saloon/layout.js'
import {isTrain,trains} from '../../vehicles/train-type.js'
import {openings} from '../../vehicles/commuter/saloon.js'
import {outOfService} from '../../travel/metro/service.js'
import {createCast,underRoof,type Light} from './cast.js'
import {createFog,createSteam} from './fog.js'
import {mount,type App,type Host} from './host.js'
import {heat,steam} from './timing.js'

const {sin,cos,PI,random,max,min}=Math
const SIGN='LÖYLY'
interface Puff {x:number;y:number;d:number;vx:number;vy:number;age:number;life:number;size:number;level:number;roll:number}

/** The wooden thermometer, and the bucket with its ladle. */
function shelf(){
  const group=new T.Group(),spare:{dispose():void}[]=[]
  const wood=underRoof(new T.MeshPhongMaterial({vertexColors:true,shininess:12,specular:0x1a1510}))
  const add=(g:T.BufferGeometry,m:T.Material=wood)=>{const mesh=new T.Mesh(g,m);spare.push(g);group.add(mesh);return mesh}
  spare.push(wood)
  add(build(({add:put,box,rod,tube})=>{
    // Twelve staves and two hoops.
    for(let i=0;i<14;i++){
      const a=i/14*2*PI
      box([0xc99a62,0xd6aa72,0xbd8c55][i%3],.074*sin(a),.075,.074*cos(a),.035,.15,.013,.07*cos(a),a,0)
    }
    put(new T.CylinderGeometry(.066,.062,.01,18),0x7a5230,0,.012,0)
    put(new T.CylinderGeometry(.069,.069,.004,18),0x5f8494,0,.112,0)
    for(const y of [.035,.118])tube(0x8a8f92,0,y,0,.079+.004*(y>.1?1:0),.0035,22)
    box(0xc99a62,0,.178,-.076,.03,.09,.012);box(0xc99a62,0,.178,.076,.03,.09,.012)
    rod(0xbd8c55,new V(0,.205,-.085),new V(0,.205,.085),.009)
    // The ladle leans in the bucket.
    rod(0xe0bb84,new V(.02,.09,.02),new V(.13,.33,-.05),.0075)
    put(new T.CylinderGeometry(.03,.024,.035,12),0xb87f4a,.016,.085,.02,0,0,-.4)
  }))
  const gauge=new T.Group(),size=256,canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')
  if(c){
    c.fillStyle='#f3ead2';c.fillRect(0,0,size,size)
    c.translate(size/2,size/2)
    const at=(degrees:number)=>(degrees-60)/60*PI*.75
    c.lineWidth=15
    for(const [a,b,ink] of [[0,60,'#7fa6b8'],[60,95,'#e0a13c'],[95,120,'#bf3f2c']] as const){
      c.strokeStyle=ink;c.beginPath();c.arc(0,0,107,at(a)-PI/2,at(b)-PI/2);c.stroke()
    }
    c.fillStyle='#2b2018';c.strokeStyle='#2b2018';c.textAlign='center';c.textBaseline='middle'
    c.font='700 27px sans-serif'
    for(let t=0;t<=120;t+=10){
      const a=at(t),x=sin(a),y=-cos(a)
      c.lineWidth=t%20?3:5;c.beginPath();c.moveTo(x*98,y*98);c.lineTo(x*(t%20?88:84),y*(t%20?88:84));c.stroke()
      if(t%20===0)c.fillText(String(t),x*66,y*66)
    }
    c.font='600 25px sans-serif';c.fillText('°C',0,74)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const face=new T.MeshBasicMaterial({map})
  spare.push(map,face)
  const board=add(build(({add:put,box})=>{
    box(0xb27a45,0,0,0,.17,.24,.018)
    put(new T.CylinderGeometry(.075,.075,.012,30),0x6c4526,0,-.015,.011,PI/2)
    box(0x6c4526,0,.095,.011,.09,.006,.004)
  }))
  const dial=add(new T.CircleGeometry(.068,34),face)
  dial.position.set(0,-.015,.0185)
  const needle=add(build(({box})=>{box(0xa51f17,0,.02,0,.005,.062,.002);box(0x2b2018,0,0,.001,.013,.013,.003)}))
  needle.position.set(0,-.015,.0205)
  gauge.add(board,dial,needle)
  group.add(gauge)
  return {group,gauge,face,wood,set(degrees:number){needle.rotation.z=-(degrees-60)/60*PI*.75},dispose(){for(const s of spare)s.dispose();group.removeFromParent()}}
}

export function createSauna(app:App){
  const {stage}=app,{fleet,sound}=stage,bell=sound.bell
  const fog=createFog(),wisps=createSteam(110),puffs:Puff[]=[]
  let props:ReturnType<typeof shelf>|undefined,cast:ReturnType<typeof createCast<null>>|undefined
  let host:Host|undefined,panes:T.Mesh[]=[],within:T.Mesh[]=[],without:T.Mesh[]=[],strips:T.BufferGeometry[]=[],undo:(()=>void)|undefined,on=0,water=Infinity,trip:object|undefined,emit=0
  const at=new T.Vector3()
  // Water instead of the bell, in the vehicle that is the sauna.
  sound.bell=()=>{if(host?.aboard)pour();else bell()}
  function pour(){
    if(water<.6)return
    water=0
    sound.antic('loyly',2.6)
    const {eye,shelf:[x,y,d]}=host!.shape
    for(let i=0;i<16;i++)puffs.push({x:x+.25*(random()-.5),y:y+.12,d:d+.1*random(),vx:(-x+eye[0])*.1*random()+.22*(random()-.5),vy:.5+.55*random(),
      age:-.05*i,life:2+1.6*random(),size:.3+.35*random(),level:.42,roll:random()*6})
    // And more of it through the whole saloon.
    for(let i=0;i<24;i++)puffs.push({x:(random()-.5)*1.7,y:host!.shape.floor+.7+random(),d:4+random()*15,vx:0,vy:.22+.2*random(),
      age:-.4-1.4*random(),life:3.5+2*random(),size:1+.8*random(),level:.32,roll:random()*6})
  }
  /** Take everything off the vehicle again. */
  function cool(){
    for(const p of panes)p.removeFromParent()
    for(const s of strips)s.dispose()
    fog.dispose()
    undo?.()
    panes=[];within=[];without=[];strips=[];undo=undefined
    props?.group.removeFromParent()
    fleet.heated=undefined
    if(cast)cast.group.visible=false
    host=trip=undefined
  }
  function light(next:Host){
    host=next;on=0;water=Infinity
    const {bodies,shape,stock}=next
    const wipe=[shape.eye[0],shape.eye[1]] as const
    for(const [i,{group,at:middle}] of bodies.entries()){
      group.updateWorldMatrix(true,true)
      const inverse=group.matrixWorld.clone().invert()
      // Metres right, up and behind the nose, from the frame of the car.
      const front=next.turned?new T.Matrix4().set(-1,0,0,0,0,1,0,0,0,0,-1,middle,0,0,0,1):new T.Matrix4().makeTranslation(0,0,middle)
      const glass:T.Mesh[]=[]
      group.traverse(o=>{
        if(o instanceof T.Mesh&&o.material instanceof T.MeshPhongMaterial&&o.material.transparent&&o.material.opacity<.9)glass.push(o)
      })
      for(const pane of glass){
        const local=front.clone().multiply(inverse).multiply(pane.matrixWorld)
        const mesh=new T.Mesh(pane.geometry,i?fog.pane():fog.pane(local,wipe))
        mesh.renderOrder=pane.renderOrder+1
        pane.add(mesh)
        panes.push(mesh)
      }
      if(isTrain(stock))trainPanes(next,i,group,front,wipe)
    }
    if(next.metro){
      const {car}=app.metro!,riders=car?.riders?.group,model=car?.model
      if(riders)riders.visible=false
      model?.setDestination('',SIGN,'BASTU')
      trip=car?.frame.run.trip
      undo=()=>{
        if(riders)riders.visible=true
        if(!car||!model)return
        const {trip}=car.frame.run,idle=outOfService(car.frame)
        model.setDestination(trip.line,idle?'Ei liikenteessä':trip.fi,idle?'Ej i trafik':trip.sv)
      }
    }else{
      const car=next.car as NonNullable<typeof fleet.heated>
      fleet.heated=car
      car.announce(SIGN)
      undo=()=>car.announce()
    }
  }
  /** Commuter trains have painted windows outside and holes inside, so the steam gets panes of its own. */
  function trainPanes(next:Host,i:number,group:T.Object3D,front:T.Matrix4,wipe:readonly [number,number]){
    const plan=trains[next.stock as 'sm5'|'sm7'],long=next.bodies[i].length
    const pane=(points:readonly (readonly [number,number,number])[],seen:T.Mesh[],driver=false)=>{
      const g=new T.BufferGeometry(),index:number[]=[]
      g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3))
      for(let k=0;k<points.length-2;k+=2)index.push(k,k+1,k+2,k+1,k+3,k+2)
      g.setIndex(index)
      const mesh=new T.Mesh(g,driver?fog.pane(front,wipe):fog.pane())
      mesh.renderOrder=3
      strips.push(g);panes.push(mesh);seen.push(mesh);group.add(mesh)
    }
    for(const x of [-1.5,1.5])pane([[x,1.45,-long/2],[x,2.85,-long/2],[x,1.45,long/2],[x,2.85,long/2]],within)
    // The windows as they look from outside.
    const own=next.turned?plan.lengths.length-1-i:i,centre=plan.centres[own]
    const first=own?-long/2:-long/2+plan.cabDepth,last=own<plan.lengths.length-1?long/2:long/2-plan.cabDepth
    for(const side of [-1,1]){
      let start=first
      for(const stop of [...plan.doors.filter(d=>d.section===own&&d.side===side).map(d=>d.z-centre),last+.67]){
        for(const {at,left,right} of openings(plan,centre,start,stop-.67)){
          const raised=plan.floorAt(at+centre)>.85,x=side*1.606,low=raised?1.84:1.48,top=raised?2.8:2.56
          pane([[x,low,left],[x,top,left],[x,low,right],[x,top,right]],without)
        }
        start=stop+.67
      }
    }
    if(!i){
      // The curve of the windscreen, just inside it.
      const s=next.turned?1:-1,rows=[[1.5,.78],[1.85,.8],[2.15,.88],[2.45,1],[2.7,1.15]] as const
      pane(rows.flatMap(([y,d])=>[[-1.45,y,s*(long/2-d)],[1.45,y,s*(long/2-d)]] as const),within,true)
    }
  }
  return {
    get host(){return host},
    get degrees(){return heat(on,water)},
    pour(){if(host?.aboard)pour()},
    update(dt:number,ctx:Light,next:Host|undefined){
      const {camera}=stage
      if(host&&(!next||next.car!==host.car||next.turned!==host.turned))cool()
      wisps.mesh.visible=!!next
      if(!next)return
      if(!host)light(next)
      host=next
      if(next.metro&&app.metro?.car?.frame.run.trip!==trip){
        const {car}=app.metro!
        trip=car?.frame.run.trip
        car?.model.setDestination('',SIGN,'BASTU')
        if(car?.riders)car.riders.group.visible=false
      }
      on+=dt;water+=dt
      const {shape}=next,degrees=heat(on,water),wet=steam(degrees),inside=next.aboard&&['cab','saloon','aisle'].includes(next.view)
      const lit=max(lampLevel(ctx.night),next.metro?1:0)
      fog.shared.fogged.value=approach(fog.shared.fogged.value,wet,dt*.5)
      fog.shared.clock.value=ctx.time%4000
      fog.shared.shine.value=next.metro?.62:1-.72*ctx.night
      for(const p of within)p.visible=inside
      for(const p of without)p.visible=!inside
      // The dashboard.
      props??=shelf()
      props.group.visible=inside
      mount(props.group,next,shape.shelf[2])
      props.group.scale.setScalar(.82)
      props.group.position.x=shape.shelf[0]*(next.turned?-1:1)
      props.group.position.y=shape.shelf[1]
      props.gauge.position.set(.02,.31,-.05)
      props.gauge.rotation.set(-.12,-Math.atan2(shape.shelf[0],max(.4,shape.eye[2]-shape.shelf[2]))*.9,0,'YXZ')
      props.set(degrees+(app.settings.reduced?0:.4*sin(ctx.time*3)))
      props.wood.emissive.setScalar(.12+.1*lit)
      props.face.color.setScalar(next.metro?.8:1-.45*ctx.night)
      // Steam that hangs in the saloon, comes out through open doors and rises from the roof.
      emit+=dt*wet*(inside?7:13)
      while(emit>1){
        emit--
        const kind=random(),d=4.2+random()*min(26,shape.half*2-6),out=next.doors>.2&&kind<.6
        if(out||!inside){
          const s=(next.mark?.side??1)
          if(out)puffs.push({x:s*1.25,y:shape.floor+1.2+.9*random(),d,vx:s*(.5+.5*random()),vy:.45,age:0,life:2.6,size:.9,level:.3,roll:random()*6})
          else puffs.push({x:(random()-.5)*1.5,y:shape.roof,d,vx:.25*(random()-.5),vy:.75+.5*random(),age:0,life:2.4+random(),size:.8+.5*random(),level:.25,roll:random()*6})
        }else puffs.push({x:(random()-.5)*2,y:shape.floor+.5+1.3*random(),d,vx:.05*(random()-.5),vy:.06+.1*random(),age:0,life:5+3*random(),size:1+.9*random(),level:.13,roll:random()*6})
      }
      wisps.begin()
      wisps.material.color.setScalar(next.metro?.72:inside?1-.35*ctx.night:1-.62*ctx.night)
      for(let i=puffs.length-1;i>=0;i--){
        const p=puffs[i]
        p.age+=dt
        if(p.age>p.life||puffs.length>105&&i<puffs.length-105){puffs.splice(i,1);continue}
        if(p.age<0)continue
        const u=p.age/p.life
        p.x+=p.vx*dt;p.y+=p.vy*dt
        const {group,at:middle}=next.bodies.reduce((a,b)=>Math.abs(b.at-p.d)<Math.abs(a.at-p.d)?b:a),s=next.turned?-1:1
        at.set(p.x*s,p.y,(p.d-middle)*s)
        group.localToWorld(at)
        // Nothing thick stays right in front of the eye.
        const near=smooth((at.distanceTo(camera.position)-.25)/1.1)
        wisps.puff(at,p.size*(.45+.9*u),p.level*wet*smooth(u*5)*(1-smooth((u-.35)/.65))*near,p.roll+u*.6,camera)
      }
      wisps.end()
      const parent=next.metro?stage.metroNetwork!.root:stage.scene
      if(wisps.mesh.parent!==parent)parent.add(wisps.mesh)
      if(next.metro)metroGuests(ctx,parent)
    },
    dispose(){
      cool()
      sound.bell=bell
      props?.dispose();cast?.dispose();wisps.dispose()
    },
  }
  /** The passengers of the Metro are baked into their seats. In the sauna others sit there, in towels. */
  function metroGuests(ctx:Light,parent:T.Object3D){
    const {car}=app.metro!
    if(!car?.riders)return
    cast??=createCast('Saunojat',()=>null)
    if(cast.group.parent!==parent)parent.add(cast.group)
    cast.group.visible=true
    cast.begin(ctx,stage.camera,.42)
    for(const p of car.riders.people){
      const q=car.model.aisleEye(p.x,p.z,p.pose==='sit'?-.0:0)
      if(p.pose==='sit'&&Math.hypot(q.x-stage.camera.position.x,q.z-stage.camera.position.z)<.6)continue
      cast.draw({id:p.id,x:q.x,y:q.y,z:q.z,yaw:Math.atan2(-q.tx,-q.tz)+p.yaw,speed:0,pose:p.pose,towel:true,...p.pose==='stand'?{aboard:true}:{}})
    }
    cast.finish()
  }
}
