import {BufferAttribute,CustomBlending,DoubleSide,DynamicDrawUsage,Group,InstancedBufferGeometry,InstancedInterleavedBuffer,InterleavedBufferAttribute,Matrix4,Mesh,OneFactor,Vector3,ZeroFactor,type PerspectiveCamera} from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {attribute,cameraPosition,cross,exp,float,max,mix,normalize,positionGeometry,smoothstep,varying,vec4} from 'three/tsl'
import {mix as lerp,smooth} from '../../core/route.js'
import {number} from '../../render/gpu/nodes.js'
import {metroService,outOfService,type MetroService} from '../../travel/metro/service.js'
import type {SessionTraffic} from '../../travel/session.js'
import type {Stage} from '../stage.js'

type V3=Node<'vec3'>
/** Start with its power, end with its power, then colour and half the width in metres. */
const STRIDE=12,MOST=700,RODS=4
/** How far the glow of a rod reaches, in half widths. */
const REACH=5
/** Below so many metres under the ground a train is in its tunnel. */
const DEEP=3
/** Lit windows, headlights and tail lights. */
const SALOON=[1,.62,.27] as const,HEAD=[1,.93,.8] as const,TAIL=[1,.05,.02] as const

export interface Vehicle {
  id:string
  line:string
  /** The next stop, and how many seconds late it is. */
  next?:string
  late:number
  x:number;y:number;z:number
  /** One can sit down in it. The Metro has a world of its own, and nobody boards a long-distance train. */
  entry?:SessionTraffic
  /** The eye came from here. */
  own?:boolean
}

/** Every tram, commuter train and Metro train that runs now, as a small lit box with its headlights. Far away it stays as large as a point of the picture. */
export class Lights {
  readonly group=new Group()
  readonly vehicles:Vehicle[]=[]
  private readonly data=new Float32Array(MOST*RODS*STRIDE)
  private readonly buffer=new InstancedInterleavedBuffer(this.data,STRIDE).setUsage(DynamicDrawUsage)
  private readonly shape=new InstancedBufferGeometry()
  private readonly material:MeshBasicNodeMaterial
  private readonly pixel=number(.001)
  private readonly shine=number(0)
  private readonly metro?:MetroService
  private readonly place=new Vector3()
  private readonly matrix=new Matrix4()
  constructor(private readonly stage:Stage){
    const {shape,buffer}=this
    this.metro=stage.metro?metroService(stage.metro):undefined
    shape.setAttribute('position',new BufferAttribute(new Float32Array([0,-1,0,1,-1,0,1,1,0,0,1,0]),3))
    shape.setIndex([0,1,2,0,2,3])
    shape.setAttribute('head',new InterleavedBufferAttribute(buffer,4,0))
    shape.setAttribute('tail',new InterleavedBufferAttribute(buffer,4,4))
    shape.setAttribute('paint',new InterleavedBufferAttribute(buffer,4,8))
    shape.instanceCount=0
    this.material=this.paint()
    const mesh=new Mesh(shape,this.material)
    mesh.frustumCulled=false
    mesh.renderOrder=6001
    this.group.name='Lights of vehicles'
    this.group.add(mesh)
    stage.scene.add(this.group)
  }
  private paint(){
    const from=attribute<'vec4'>('head','vec4'),to=attribute<'vec4'>('tail','vec4'),ink=attribute<'vec4'>('paint','vec4'),end=positionGeometry.x,side=positionGeometry.y
    const rod=to.xyz.sub(from.xyz),long=rod.length(),along=rod.div(max(long,.001)) as unknown as V3,eye=cameraPosition.sub(mix(from.xyz,to.xyz,end)).toVar()
    const away=eye.length(),width=max(ink.w,away.mul(this.pixel).mul(.95)).toVar(),across=normalize(cross(along,eye)),reach=width.mul(REACH).toVar()
    const s=varying(mix(reach.negate(),long.add(reach),end)),t=varying(side.mul(reach)),w=varying(width),l=varying(long)
    const past=max(max(s.negate(),s.sub(l)),0),d=past.mul(past).add(t.mul(t)).sqrt().div(w)
    const power=mix(varying(from.w),varying(to.w),s.div(l.max(.001)).clamp(0,1)),core=float(1).sub(smoothstep(.6,1.2,d)),halo=exp(d.mul(-1.2)).mul(float(1).sub(smoothstep(REACH*.55,REACH,d))).mul(.3)
    const m=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:DoubleSide,fog:false})
    Object.assign(m,{blending:CustomBlending,blendSrc:OneFactor,blendDst:OneFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor})
    const {haze}=this.stage.sky.u,thick=away.mul(haze)
    m.positionNode=mix(from.xyz,to.xyz,end).add(along.mul(mix(reach.negate(),reach,end))).add(across.mul(side.mul(reach)))
    m.colorNode=vec4(varying(ink.xyz).mul(power).mul(core.add(halo)).mul(this.shine).mul(varying(exp(thick.mul(thick).negate()))),0) as unknown as Node<'vec4'>
    return m
  }
  /** Put every vehicle where it is now. The one that the eye has just left or is about to enter is drawn whole, as are those nearby. */
  update(eye:PerspectiveCamera,height:number,up:number){
    const {stage,vehicles,data}=this,{game,routes,table}=stage,night=stage.sky.u.night.value
    vehicles.length=0
    this.pixel.value=2*Math.tan(eye.fov*Math.PI/360)/height
    this.shine.value=up*lerp(.5,2.1,night)
    this.group.visible=up>.001
    let at=0
    const put=(ax:number,ay:number,az:number,a:number,bx:number,by:number,bz:number,b:number,ink:readonly number[],wide:number)=>{
      data.set([ax,ay,az,a,bx,by,bz,b,ink[0],ink[1],ink[2],wide],at*STRIDE)
      at++
    }
    const draw=(p:{x:number;y:number;z:number;tx:number;tz:number},half:number,flip:number)=>{
      if(at+RODS>MOST*RODS)return
      const {x,y,z}=p,tx=p.tx*flip,tz=p.tz*flip,far=Math.hypot(x-eye.position.x,y-eye.position.y,z-eye.position.z),own=smooth((far-160)/420),h=y+2.1
      put(x-tx*half,h,z-tz*half,own,x+tx*half,h,z+tz*half,own,SALOON,1.3)
      // What the headlights throw on the street, and the lamps themselves.
      put(x+tx*half,y+.4,z+tz*half,own*.55,x+tx*(half+34),y+.3,z+tz*(half+34),0,HEAD,1.5)
      put(x+tx*half,h-1,z+tz*half,own*1.5,x+tx*(half+.5),h-1,z+tz*(half+.5),own*1.5,HEAD,.5)
      put(x-tx*half,h-1,z-tz*half,own*.9,x-tx*(half+.5),h-1,z-tz*(half+.5),own*.9,TAIL,.45)
    }
    const own=game.walking?undefined:game.controlled
    const list:readonly SessionTraffic[]=game.traffic
    for(const t of list){
      const route=routes[t.key]
      if(t.parked||!t.active||!route)continue
      const p=route.pose(t.s),train=route.vehicle==='sm5',half=train?route.far?75:37.5:route.line==='15'?17:13.8
      if(p.y<(stage.relief(p.x,p.z)??p.y)-DEEP)continue
      draw(p,half,1)
      const stop=route.stops.find(q=>q.s>t.s+4&&q.name)
      vehicles.push({id:t.uid,line:route.line??'',next:stop?.name,late:t.local===undefined?0:game.clock-t.offset-t.local,x:p.x,y:p.y+2,z:p.z,...t.uid===own?{own:true}:route.far||!route.line?{}:{entry:t}})
    }
    void table
    const seen=new Set<string>()
    for(const pair of this.metro?.corridors??[])for(const route of pair)for(const frame of route.at(game.clock)){
      const id=frame.run.id+'/'+frame.offset+'/'+route.id
      if(outOfService(frame)||seen.has(id))continue
      seen.add(id)
      const p=route.pose(frame.s)
      if(p.y<(stage.relief(p.x,p.z)??p.y)-DEEP)continue
      draw(p,44,1)
      const k=route.stops.findIndex(({s})=>s>frame.s+4)
      vehicles.push({id,line:frame.run.trip.line??'M',next:k<0?undefined:route.stations[k].fi,late:0,x:p.x,y:p.y+2,z:p.z})
    }
    stage.marine.ferries(stage.ctx,({x,z,heading},half)=>{if(at+RODS<=MOST*RODS)draw({x,y:.6,z,tx:Math.cos(heading),tz:-Math.sin(heading)},half,1)})
    this.shape.instanceCount=at
    this.buffer.clearUpdateRanges()
    this.buffer.addUpdateRange(0,at*STRIDE)
    this.buffer.needsUpdate=true
  }
  /** The vehicle that is drawn nearest to a point of the picture, and rather one that somebody can enter, from -1 to 1, within so many pixels. */
  at(eye:PerspectiveCamera,x:number,y:number,width:number,height:number,within:number):{vehicle:Vehicle;x:number;y:number}|undefined{
    this.matrix.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    let best:{vehicle:Vehicle;x:number;y:number}|undefined,least=within
    for(const vehicle of this.vehicles){
      if(!vehicle.line)continue
      const p=this.place.set(vehicle.x,vehicle.y,vehicle.z)
      if(p.clone().applyMatrix4(eye.matrixWorldInverse).z>-1)continue
      p.applyMatrix4(this.matrix)
      const far=Math.hypot((p.x-x)*width/2,(p.y-y)*height/2)+(vehicle.entry||vehicle.own?0:within/3)
      if(far<least){least=far;best={vehicle,x:(p.x+1)/2*width,y:(1-p.y)/2*height}}
    }
    return best
  }
  dispose(){
    this.stage.scene.remove(this.group)
    this.shape.dispose()
    this.material.dispose()
  }
}
