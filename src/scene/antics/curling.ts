import * as T from 'three'
import {approach,clamp,mix,smooth} from '../../core/route.js'
import {shape as build,transform,V} from '../../life/people/kit.js'
import type {Part} from '../../life/people/kit.js'
import {art,OFFICERS} from '../inspectors/show.js'
import {createTarget,type Floor} from '../inspectors/target.js'
import type {Ground} from '../../town/ground/spatial.js'
import {createCast,underRoof,type Light} from './cast.js'
import {blocked,mount,type App,type Host} from './host.js'
import {board,missed,verdict} from './timing.js'

const {sin,cos,PI,abs,max,min}=Math
const props=(part:Part)=>{
  const {broom}=art(part)
  return {broom}
}
interface Mark {x:number;y:number;z:number;yaw:number;pitch:number;index:number}
/** The rings end before the edge of a tram platform, 1.35 m from the middle of the track. */
export const HOUSE=1.3,LIFT=.02
/** The height of the track around a place on it. Paving between and beside the rails can be a little higher than they are. */
export const trackFloor=(at:{x:number;z:number;tx:number;tz:number},rail:(ahead:number)=>number,ground?:Pick<Ground,'surface'>):Floor=>
  (x,z,y)=>{
    const top=rail((x-at.x)*at.tx+(z-at.z)*at.tz),s=ground?.surface(x,z,y)
    return s&&!s.missing&&s.kind!=='platform'&&s.y>top&&s.y<top+.15?s.y:top
  }

/** The handle that makes a stone of anything. */
function handle(){
  const material=underRoof(new T.MeshPhongMaterial({vertexColors:true,shininess:90,specular:0x888888}))
  const geometry=build(({add,loft})=>{
    const red=0xc4262b,steel=0xb9bec1
    loft(steel,[[0,.62,.62],[.05,.66,.66],[.1,.6,.6],[.13,.2,.2]],36)
    // A gooseneck: up from the bolt, back over it and out along the roof.
    const path=new T.CatmullRomCurve3([[0,.06,0],[0,.42,-.02],[0,.72,.12],[0,.8,.5],[0,.76,1.05],[0,.74,1.6]].map(p=>new V(...p as [number,number,number])))
    const tube=new T.TubeGeometry(path,40,.13,16)
    add(tube.scale(1.12,1,1),red)
    add(new T.SphereGeometry(.142,16,12).scale(1.05,.95,.8),red,0,.74,1.6)
    add(new T.CylinderGeometry(.2,.24,.12,24),red,0,.16,0)
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.castShadow=true
  return {mesh,dispose(){geometry.dispose();material.dispose();mesh.removeFromParent()}}
}
/** What the inspector holds up: the distance from the mark. */
function sign(){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=256
  const map=new T.CanvasTexture(canvas),material=new T.MeshBasicMaterial({map}),geometry=new T.BoxGeometry(.92,.46,.02)
  const back=new T.MeshBasicMaterial({color:0x3d4246}),mesh=new T.Mesh(geometry,[back,back,back,back,back,material])
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  let shown=''
  return {mesh,material,write(text:string){
    const c=canvas.getContext('2d')
    if(!c||shown===text)return
    shown=text
    c.fillStyle='#f7f4ea';c.fillRect(0,0,512,256)
    c.strokeStyle='#1c2126';c.lineWidth=14;c.strokeRect(12,12,488,232)
    c.fillStyle='#1c2126';c.textAlign='center';c.textBaseline='middle'
    c.font='700 124px sans-serif';c.fillText(text,256,134,450)
    map.needsUpdate=true
  },dispose(){geometry.dispose();back.dispose();material.dispose();map.dispose();mesh.removeFromParent()}}
}

/** The vehicle is the stone, the next stop is the house, and two ticket inspectors sweep the rails. */
export function createCurling(app:App,say:(fi:string,en:string,seconds?:number)=>void){
  const cast=createCast('Curling',props),grip=handle(),result=sign()
  const at=new T.Vector3(),sweep=new T.Matrix4()
  // A mat over the track: the rings, and the lines through their middle.
  const lines=new T.Mesh(build(({box})=>{
    box(0x23282c,0,.03,0,2*HOUSE,.004,.035);box(0x23282c,0,.03,0,.035,.004,2*HOUSE)
  }),underRoof(new T.MeshLambertMaterial({vertexColors:true}))),rings=createTarget(lines.material)
  cast.group.add(result.mesh,lines,rings.mesh)
  let mark:Mark|undefined,thrown=false,scored:{cm:number;at:number;index:number}|undefined,effort=0,phase=0,stand=1,brush=0,called=-1,coming=false
  const away=[0,0],base=new T.Matrix4()
  function lay(host:Host){
    const {mark:next}=host
    if(!next)return
    if(coming&&!scored&&host.driving&&mark&&next.index===mark.index+1){
      const said=verdict(999,true)
      say(said.fi,said.en,5)
    }
    coming=false
    const p=host.ahead(next.ahead)
    mark={x:p.x,y:p.y,z:p.z,yaw:Math.atan2(-p.tx,-p.tz),pitch:Math.atan(p.grade??0),index:next.index}
    rings.lay(p,HOUSE,trackFloor(p,d=>host.ahead(next.ahead+d).y,host.metro?undefined:app.stage.city.ground),LIFT)
  }
  function reset(){mark=scored=undefined;thrown=coming=false;called=-1;stand=1}
  let car:object|undefined
  return {
    get state(){return {scored,mark,stand}},
    update(dt:number,light:Light,host:Host|undefined){
      cast.group.visible=grip.mesh.visible=!!host?.aboard
      if(!host?.aboard)return
      if(host.car!==car){car=host.car;reset()}
      const {stage}=app,{reduced}=app.settings,{shape}=host,parent=host.metro?stage.metroNetwork!.root:stage.scene
      if(cast.group.parent!==parent)parent.add(cast.group)
      const moving=host.speed>.35,ahead=host.mark?.ahead??Infinity
      // The house of the last stop stays until the stone has left it.
      if(!mark||!scored&&host.mark?.index!==mark.index||scored&&host.mark?.index!==scored.index)lay(host)
      if(scored&&moving&&host.mark?.index!==scored.index)scored=undefined
      if(host.speed>1.5)thrown=true
      if(ahead>30&&ahead<200&&moving)coming=true
      if(thrown&&!moving&&host.stopped&&host.mark&&host.mark.index!==scored?.index&&abs(ahead)<12&&(abs(ahead)<3||host.doors>.02)){
        const cm=missed(ahead),said=verdict(cm,host.driving)
        scored={cm,at:light.time,index:host.mark.index}
        thrown=false
        result.write(board(cm))
        say(said.fi,said.en,5.5)
        stage.sound.antic('ticket')
      }
      // A long way out they only jog. Closer in they sweep for all they are worth.
      const sweeping=moving&&ahead<150
      if(sweeping&&called!==host.mark?.index&&ahead<95){
        called=host.mark?.index??-1
        say('Lakaise! Kovaa!','Sweep! Hard!',2.6)
      }
      brush-=dt
      if(sweeping&&ahead<95&&brush<0){brush=1.05;stage.sound.antic('sweep',.9)}
      stand=approach(stand,moving?0:1,dt*1.7)
      effort=mix(effort,sweeping?1:.25,1-Math.exp(-dt*4))
      phase+=dt*clamp(host.speed*4.4,0,19)

      // The handle sits on the roof behind the pantograph, lower where a wire or a tunnel leaves less room.
      const middle=6.6
      mount(grip.mesh,host,middle)
      grip.mesh.position.y=shape.roof-.02
      grip.mesh.scale.set(1.6,min(1.6,max(.5,(host.headroom()-shape.roof-.1)/.9)),1.6)

      const lamps=host.metro?0:.05+.16*light.night
      cast.begin(light,stage.camera,lamps)
      lines.visible=rings.mesh.visible=!!mark
      if(mark){
        lines.position.set(mark.x,mark.y+.012,mark.z)
        lines.rotation.set(mark.pitch,mark.yaw,0,'YXZ')
      }
      result.mesh.visible=false
      const still=smooth(stand)
      for(const i of [0,1] as const){
        const s=i?1:-1,far=mix(shape.lead+i*1.2,shape.lead-(i?1.2:.6),still)
        // They run between the rails and stand beside them, and leave the track to anybody who needs it.
        const busy=blocked(app,host,far,s*mix(.55,1.75,still))
        away[i]=approach(away[i],busy?1:0,dt*2.5)
        if(away[i]>.95)continue
        const side=s*mix(.52+.07*sin(light.time*1.7+i*2),1.75,max(still,away[i])),p=host.ahead(far-1.5*away[i],side)
        const forward=Math.atan2(-p.tx,-p.tz),nose=host.ahead(0),facing=Math.atan2(p.x-nose.x,p.z-nose.z)
        const stroke=(1-still)*effort*(reduced?.3:1)*sin(light.time*(i?21:19)+i*2)
        // Hips to the broom and eyes on the stone, one shoulder to each side.
        const yaw=forward+(1-still)*s*.55+still*angle(facing-forward),y=ground(host,far,side,p.y,still)
        const holds=i===0&&!!scored&&still>.6,run=clamp(host.speed/4,0,1)*(1-still)
        // At rest the broom stands beside them like a rifle.
        if(still>.6)transform(null,.24,.32,.42,-.477,0,0,1,1,1,sweep)
        else transform(null,.03+.17*stroke,-.02,-.1,0,.12*s,0,1,1,1,sweep)
        const hold=(up:number,back:number)=>{const g=at.set(0,up,back).applyMatrix4(sweep);return [g.x,g.y,g.z] as const}
        cast.draw({id:OFFICERS[i],x:p.x,y,z:p.z,yaw,speed:run>.05?max(.4,min(host.speed,3)):0,pose:run>.05?'walk':'stand',officer:true,
          look:still>.6?[0,-.03]:[s*(.5+.25*sin(light.time*.8+i)),-.12],bow:(1-still)*(.24+.3*effort),
          ...run>.05?{footing:{phase:phase+i*1.9,effort:min(1,run+.15),run:run*.9,rise:()=>0}}:{},
          ...holds?{hands:{left:[-.42,1.24,-.3],right:[.42,1.24,-.3]}}:
            still>.6?{hands:{right:hold(.98,-.244)}}:{hands:{left:hold(1.1,-.182),right:hold(.76,-.358)}}})
        if(holds){
          result.mesh.visible=true
          result.mesh.position.set(p.x-sin(yaw)*.33,y+1.27,p.z-cos(yaw)*.33)
          result.mesh.rotation.set(.1,yaw,0,'YXZ')
          result.material.color.setScalar(host.metro?.85:1-.45*light.night)
          continue
        }
        base.makeRotationY(yaw).setPosition(p.x,y,p.z)
        cast.props.broom(base.multiply(sweep))
      }
      cast.finish()
    },
    dispose(){
      rings.dispose();cast.dispose();grip.dispose();result.dispose()
      lines.geometry.dispose();lines.material.dispose()
    },
  }
  /** Beside the track the ground is higher than the rails, or it is a platform. */
  function ground(host:Host,d:number,side:number,rail:number,still:number){
    if(!still||host.metro)return rail
    const p=host.ahead(d,side),s=app.stage.city.ground.surface(p.x,p.z,rail+.3)
    return s.missing||abs(s.y-rail)>1.1?rail:mix(rail,s.y,still)
  }
}
const angle=(a:number)=>Math.atan2(sin(a),cos(a))
