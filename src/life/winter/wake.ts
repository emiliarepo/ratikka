import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,cross,dot,exp,floor,float,fract,fwidth,length,max,min,mix,normalize,positionGeometry,
  select,sin,smoothstep,sqrt,step,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {Pose} from '../../core/route.js'
import {DEPTH,blizzard} from '../../render/blizzard.js'
import type {Lamplight} from '../../render/gpu/lamplight.js'
import {glint} from '../../render/glint.js'
import {particles} from '../../render/particles.js'
import {BODY} from '../../render/rain/cars.js'
import type {Cloud,Spray} from '../../render/rain/spray.js'
import {among} from '../../render/gpu/nodes.js'
import {REAL,stands} from '../../render/water/seen.js'
import {cornerSun,shadeOf} from '../../render/sun-at.js'
import type {Sky,SkyTime} from '../../render/weather.js'
import {rainfall,wetness} from '../../render/wetness.js'
import {cellKey,type Tile} from '../../town/ground/spatial.js'
import type {StreetVehicle} from '../people/index.js'
import {puddle} from './puddle.js'

type F=Node<'float'>
type V3=Node<'vec3'>
interface Air {readonly u:Pick<Sky['u'],'skyMid'|'horizon'|'shaded'|'sunlight'|'sunBright'>}
/** A tram on the street, as the fleet lists it. */
export interface Tram {readonly entry:{uid:string|number;key:string;s:number;speed:number};readonly train:Cars}
interface Cars {readonly sections:readonly {length:number;group?:T.Object3D}[]}
export interface Line {pose(s:number,lateral:number,out:Pose):Pose}

const kinds=['mist','powder','bead','lump','leaf','drip'] as const
type Kind=typeof kinds[number]
const COUNT=1400
/** Metres from the eye within which wheels throw anything, and single drops, clods and leaves. */
const REACH=75,CLOSE=38
/** The same for clouds of spray, which hang over a whole street. */
const AFAR=130
/** Metres from the eye within which drops fall from the roof of a tram, and how many do from each metre of it in a second. */
const DRIPS=11,FALLS=7
/** How deep a puddle is that splashes loudly enough to hear, and the seconds until the same wheels are heard again. */
const DEEP=.9,AGAIN=10

/** What the wheels throw up: spray from a wet street, slush, powder behind a tram and fallen leaves. */
function paint(sky:Air,lamps:Lamplight|undefined,u:Record<'tm'|'night',F>){
  const at=varyingProperty('vec2','wakeAt'),own=varyingProperty('float','wakeOwn'),alpha=varyingProperty('float','wakeAlpha'),kind=varyingProperty('float','wakeKind')
  const slim=varyingProperty('float','wakeSlim'),lit=varyingProperty('vec3','wakeLit'),spent=varyingProperty('float','wakeSpent'),high=varyingProperty('float','wakeHigh'),sunny=varyingProperty('float','wakeSunny'),one=float(1)
  const material=new NodeMaterial()
  Object.assign(material,{name:'Wake',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true})
  material.vertexNode=Fn(()=>{
    const born=attribute<'vec4'>('born','vec4'),motion=attribute<'vec4'>('motion','vec4'),look=attribute<'vec4'>('look','vec4')
    const corner=positionGeometry,age=u.tm.sub(born.w).toVar(),life=motion.w,f=clamp(age.div(max(life,.0001)),0,1).toVar(),place=vec4(2,2,2,1).toVar()
    If(age.greaterThanEqual(0).and(age.lessThan(life)),()=>{
      kind.assign(look.z)
      own.assign(fract(born.x.mul(7.31).add(born.z.mul(3.17)).add(born.w.mul(5.3))))
      at.assign(corner.xy.mul(2))
      slim.assign(1)
      spent.assign(f)
      const airy=kind.lessThan(1.5),leaf=among(kind,4),drip=kind.greaterThan(4.5),turn=own.mul(6.28).toVar()
      // Drops, clods and leaves come down again and stay where they land. The rest hangs in the air and spreads.
      const flight=select(leaf,motion.y.mul(1.3).add(.35),select(drip,life,motion.y.mul(.204).add(.06))).toVar(),flown=select(airy,age,min(age,flight)).toVar(),left=one.sub(min(age.div(flight),1)).toVar()
      const drag=select(airy,2.1,select(leaf,1.4,.2))
      const p=born.xyz.add(motion.xyz.mul(vec3(1,select(airy,1,0),1)).mul(one.sub(exp(flown.mul(drag).negate())).div(drag))).toVar()
      p.y.addAssign(select(leaf,motion.y.mul(flight).mul(left).mul(one.sub(left)).mul(1.3),motion.y.mul(flown).sub(flown.mul(flown).mul(4.9))).mul(select(airy,0,1)))
      const size=mix(look.x,look.y,sqrt(f)).toVar(),view=vec4(0).toVar()
      alpha.assign(look.w.mul(select(airy,smoothstep(0,.12,f).mul(one.sub(f)).mul(one.sub(f.mul(.5))),one.sub(smoothstep(.82,1,f)))))
      If(leaf,()=>{
        // A leaf tumbles in the air and lies flat once it is down.
        const spin=turn.add(age.mul(5).mul(left)),tilt=left.min(.3).mul(3.3).mul(sin(age.mul(8.5).add(turn))).toVar()
        p.x.addAssign(sin(age.mul(6).add(turn)).mul(.11).mul(left))
        const along=vec3(cos(spin),0,sin(spin)),side=vec3(sin(spin).negate(),0,cos(spin)).mul(cos(tilt)).add(vec3(0,sin(tilt),0))
        view.assign(cameraViewMatrix.mul(vec4(p.add(along.mul(corner.x).add(side.mul(corner.y)).mul(size)),1)))
      }).Else(()=>{
        view.assign(cameraViewMatrix.mul(vec4(p,1)))
        If(kind.equal(2).or(drip),()=>{
          // A drop is a streak along its way.
          const way=cameraViewMatrix.mul(vec4(motion.x,motion.y.sub(age.mul(9.8)),motion.z,0)).xyz.mul(.014).toVar(),long=length(way.xy).toVar(),along=way.xy.div(max(long,.0001)).toVar()
          const thick=max(size,view.z.mul(select(drip,-.0022,-.0011))).toVar()
          alpha.mulAssign(size.div(thick))
          slim.assign(thick.div(long.add(thick)))
          view.xy.addAssign(along.mul(corner.y).mul(long.add(thick)).add(vec2(along.y.negate(),along.x).mul(corner.x).mul(thick)))
        }).Else(()=>{
          const c=cos(turn),s=sin(turn),off=vec2(corner.x.mul(c).sub(corner.y.mul(s)),corner.x.mul(s).add(corner.y.mul(c))).mul(size).toVar()
          view.xy.addAssign(off)
          // Metres above the street. A cloud thins out there, or the ground would cut it along a line.
          high.assign(p.y.add(off.y).sub(born.y).add(.12))
        })
      })
      sunny.assign(cornerSun(view,born.y))
      lit.assign(vec3(0))
      if(lamps)If(u.night.greaterThan(.02),()=>{
        const sight=normalize(p.sub(cameraPosition)).toVar()
        lamps.around(p,(place,light)=>{
          const delta=place.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(place.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach))))
          // Water throws light onwards, so it shines before a lamp and stays dark beside one.
          const onwards=smoothstep(.1,.98,dot(delta,sight).div(d.sqrt().max(.01))).mul(1.7).add(.3)
          lit.addAssign(light.rgb.mul(share.mul(share)).div(d.add(6)).mul(select(airy.or(kind.equal(2)).or(drip),onwards,1)).mul(select(light.w.greaterThan(0),.06,1)))
        })
        lit.assign(glint(lit,select(airy,.6,.3)).mul(u.night))
      })
      place.assign(cameraProjectionMatrix.mul(view))
    })
    return place
  })()
  const hash=(p:Node<'vec2'>)=>fract(sin(dot(p,vec2(41.3,289.1))).mul(4758.5))
  const wisp=Fn(([p]:[Node<'vec2'>])=>{
    const i=floor(p).toVar(),s=p.sub(i).toVar(),f=s.mul(s).mul(float(3).sub(s.mul(2))).toVar()
    return mix(mix(hash(i),hash(i.add(vec2(1,0))),f.x),mix(hash(i.add(vec2(0,1))),hash(i.add(vec2(1,1))),f.x),f.y)
  }) as unknown as (p:Node<'vec2'>)=>F
  // In the shade there is only the light that the ground has there, and nothing of a warm horizon.
  const air=mix(shadeOf(sky.u),mix(sky.u.skyMid,sky.u.horizon,.4),sunny) as unknown as V3
  material.fragmentNode=Fn(()=>{
    const out=vec4(0).toVar(),r=dot(at,at).toVar(),place=at.add(own.mul(37)).toVar(),texel=fwidth(at).toVar()
    If(kind.lessThan(1.5),()=>{
      // Fine water and powder: a cloud without an edge that breaks up into drops and thins out.
      r.greaterThan(1).discard()
      const snowy=among(kind,1),body=one.sub(r).toVar(),torn=wisp(place.mul(1.7)).mul(.6).add(wisp(place.mul(4.9)).mul(.4)).toVar()
      const cloud=body.mul(body).mul(smoothstep(spent.mul(.3).add(.2),.85,torn)).toVar()
      const grid=at.mul(22).add(own.mul(91)).toVar(),cell=floor(grid),lot=hash(cell).toVar(),wide=texel.x.add(texel.y).mul(22)
      const off=fract(grid).sub(vec2(hash(cell.add(7.7)),hash(cell.add(3.1))).mul(.6).add(.2))
      const drops=smoothstep(lot.pow3().mul(.17).add(.05).add(wide.mul(.3)),.01,length(off)).mul(smoothstep(spent.mul(.55).add(.3),.9,lot)).mul(fract(lot.mul(57)).pow2().mul(1.7).add(.2)).mul(body).mul(smoothstep(1.4,.5,wide))
      const thick=cloud.mul(1.5).add(drops.mul(select(snowy,.3,1.7))).mul(smoothstep(0,.35,high))
      out.assign(vec4(air.mul(select(snowy,1.12,.86)).add(lit.mul(select(snowy,1.5,2.1))),min(1,alpha.mul(thick))))
    }).ElseIf(kind.lessThan(2.5).or(kind.greaterThan(4.5)),()=>{
      const end=vec2(at.x,max(0,at.y.abs().sub(one).add(slim)).div(max(slim,.001)))
      out.assign(vec4(air.mul(1.05).add(lit.mul(3)),alpha.mul(one.sub(smoothstep(.35,1,length(end))))))
    }).ElseIf(kind.lessThan(3.5),()=>{
      r.addAssign(wisp(place.mul(2.3)).sub(.5).mul(.95))
      r.greaterThan(.8).discard()
      const top=at.y.mul(.28).add(.86)
      out.assign(vec4(mix(vec3(.16,.13,.105),vec3(.52,.5,.48),own.mul(own)).mul(luminous(air)).mul(top).mul(1.5).add(lit.mul(.2)),alpha))
    }).Else(()=>{
      // A pointed oval with a vein.
      const edge=at.y.abs().sub(one.sub(at.x.mul(at.x)).mul(.62))
      edge.greaterThan(0).discard()
      const tone=mix(mix(vec3(.62,.36,.045),vec3(.40,.145,.025),smoothstep(.35,.7,own)),vec3(.25,.15,.06),smoothstep(.75,1,own))
      out.assign(vec4(tone.mul(mix(.72,1,smoothstep(0,.09,at.y.abs()))).mul(luminous(air).mul(1.5).add(lit.mul(.6))),alpha))
    })
    return out
  })()
  return material
}
const luminous=(c:V3)=>dot(c,vec3(.2126,.7152,.0722))

/** What the sand of a driven tram needs to know of it. */
export interface Sander {s:number;speed:number;direction:number;wheels:{bogies:readonly {at:number;sand:number}[]}}
/** Tells where leaves lie: a tree that sheds them stands within some ten metres. */
export function createLeafy(tiles:ReadonlyMap<string,Tile>){
  const groves=new WeakMap<Tile,Set<number>>()
  return (x:number,z:number)=>{
    const tile=tiles.get(cellKey(x,z))
    if(!tile)return false
    let grove=groves.get(tile)
    if(!grove){
      groves.set(tile,grove=new Set)
      for(const [px,,pz,height,kind] of tile.plants??[])if(height>3.5&&kind!=='pine'&&kind!=='spruce'){
        const i=Math.floor(px/8),k=Math.floor(pz/8)
        for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)grove.add((i+a)*65536+k+b)
      }
    }
    return grove.has(Math.floor(x/8)*65536+Math.floor(z/8))
  }
}

/** Spray, slush, powder and leaves behind all vehicles near the eye. */
export function createWake(tiles:ReadonlyMap<string,Tile>,routes:Readonly<Record<string,Line>>,sky:Air,lamps?:Lamplight,happen?:(type:'splash'|'slush'|'leaves',at:{x:number;y:number;z:number},strong:number,how:{own:boolean})=>void,spray?:Pick<Spray,'live'|'add'>){
  const pool=particles('Vana',kinds,COUNT,u=>paint(sky,lamps,u)),pose={} as Pose,rand=Math.random
  const leafy=createLeafy(tiles),splashed=new Map<string|number,number>(),heard=new Map<string|number,number>(),rustled=new Map<string|number,number>()
  const near:{x:number;z:number;speed:number;half:number;dist:number}[]=[]
  /** The vehicle, or half of a tram, that throws now. */
  const w={id:'' as string|number,x:0,y:0,z:0,tx:0,tz:0,speed:0,half:0,wide:0,tram:false,tall:false,last:true,dist:0},eye=new T.Vector3()
  const seen=new T.Vector3(),drop=new T.Vector3(),back=new T.Matrix4()
  /** Turn to a vehicle. Returns whether it is near enough and moves. */
  function turn(id:string|number,x:number,y:number,z:number,tx:number,tz:number,speed:number,half:number,wide:number,tram:boolean,tall=tram,last=true){
    w.dist=(x-eye.x)**2+(z-eye.z)**2
    if(speed<2||w.dist>(spray?.live?AFAR:REACH)**2||Math.abs(y-eye.y)>25)return false
    if(w.dist<=REACH*REACH)near.push({x,z,speed,half,dist:w.dist})
    w.id=id;w.x=x;w.y=y;w.z=z;w.tx=tx;w.tz=tz;w.speed=speed;w.half=half;w.wide=wide;w.tram=tram;w.tall=tall;w.last=last
    return true
  }
  /** Throw one thing from `along` metres before the middle of a vehicle and `side` metres to its right. */
  function put(kind:Kind,clock:number,along:number,side:number,rise:number,follow:number,out:number,up:number,life:number,from:number,to:number,alpha:number){
    const {x,y,z,tx,tz,speed}=w
    pool.add(kind,clock,x+tx*along-tz*side,y+rise,z+tz*along+tx*side,tx*speed*follow-tz*out,up,tz*speed*follow+tx*out,life,from,to,alpha)
  }
  /** Whether the wheels of this vehicle stand in real water, which flies by itself. */
  const thrown=()=>stands.value>0&&w.dist<REAL**2
  /** The same for a cloud of spray. */
  function hang(kind:Cloud,clock:number,along:number,side:number,rise:number,follow:number,out:number,up:number,life:number,from:number,to:number,density:number){
    const {x,y,z,tx,tz,speed}=w
    spray?.add(kind,clock,x+tx*along-tz*side,y+rise,z+tz*along+tx*side,tx*speed*follow-tz*out,up,tz*speed*follow+tx*out,life,from,to,density)
  }
  /** What a vehicle on a wet street drags behind it: fans of water from each wheel, and in the still air behind its body a grey veil that closes
   * over the road. How much goes with the water that lies there and with the square of the speed. A car in town leaves a low, thin veil on a
   * damp street, gone within a second or so. In rain one still sees the kerb through it at 40 km/h, and it is gone at once. Behind a tram a thin cloud stays for longer. */
  function drags(clock:number,dt:number,wet:number,pours:number){
    const {half,wide,speed,tram,tall,last,dist}=w,fast=T.MathUtils.smoothstep(speed,2.5,15),far=T.MathUtils.smoothstep(dist,45**2,AFAR**2)
    const times=(rate:number)=>Math.floor(rate*dt*(1-.65*far)+rand()),when=()=>clock-dt*rand(),grow=1+.35*far
    const lies=Math.min(1,wet*wet*(.2+.8*pours)+puddle(w.x,w.z,wet)*.3),pace=Math.min(1,speed/17),water=lies*pace,cloud=lies*pace*pace
    // Close to the eye the water itself is thrown, and a cloud over it would be a white puff.
    if(!thrown())for(let n=times((tram?60:96)*fast+8);n>0;n--){
      const side=rand()<.5?-1:1,axle=tram?half*(rand()*1.8-.9):rand()<.4?half*.6:-half*.62
      hang('fan',when(),axle-.2,side*(wide+.12*rand()),.08+.14*rand(),.62-.28*rand(),side*(.9*rand()-.25)*(.6+fast),(.2+1.05*rand())*(.35+pace),.3+.35*rand()+.25*fast,.16+.1*fast,(.55+.45*rand()+.9*pace*pace)*grow,(.18+.18*rand())*(tram?1.7:1)*water)
    }
    if(!last)return
    const broad=tall?1.25:.85,high=tall?1.7:.7
    for(let n=times((tall?52:36)*fast*fast);n>0;n--)
      hang('veil',when(),-half-.2-.9*rand(),broad*(rand()*2-1),.15+high*(.3+.7*cloud)*rand()*rand(),.55-.3*rand(),(rand()-.5)*.9,.05+.3*rand()*cloud,tall?.6+.7*rand()+2.2*cloud:.5+.4*rand()+.5*cloud,.45+.35*rand()+.4*cloud,(.9+.8*rand()+1.7*cloud)*(tall?1.2:.9)*grow,(tall?.32+.28*rand():.12+.11*rand())*cloud)
  }
  function throws(clock:number,dt:number,wet:number,pours:number,snow:boolean,autumn:boolean){
    const {half,wide,speed,tram,last,dist}=w,power=Math.sqrt(T.MathUtils.clamp((speed-2)/10,0,1))
    if(!power)return
    const times=(rate:number)=>Math.floor(rate*dt+rand()),when=()=>clock-dt*rand(),near=dist<CLOSE*CLOSE
    // A tram stands on several bogies. A car throws most behind its last axle.
    const axle=()=>tram?half*(rand()*1.8-.9):rand()<.3?half*.6:-half*.6,either=()=>rand()<.5?-1:1
    if(snow){
      const deep=blizzard.deep.value/DEPTH
      if(deep>.1){
        // The snow stands as high as the skirt of a tram now. Its nose pushes it to both sides in a low wave, and a white cloud rolls behind it.
        const flood=power*Math.min(1,deep*1.6),own=w.id==='owna'||w.id==='ownb'
        if(tram&&!last)for(let n=times(70*flood);n>0;n--){
          const side=either(),far=rand()
          put('powder',when(),half+.25-1.6*far,side*(.35+.95*far),.1+.16*rand(),.75-.4*far,side*(.9+1.7*rand())*(.4+power),.5+1.1*rand()*power,.7+.6*rand(),.22,.7+.9*power,.42*flood)
          if(near&&rand()<.5)put('powder',when(),half+.1,side*(.3+rand()),.06,.8,side*(1.4+1.6*rand()),1+1.2*rand(),.5,.08,.35,.6*flood)
        }
        if(last)for(let n=times((tram?46:20)*flood*(own?.7:1));n>0;n--)
          put('powder',when(),-half-1.5*rand(),wide*(rand()*2-1),.25+(tram?1.9:.5)*rand()*rand(),.5-.35*rand(),(rand()-.5)*1.4,.35+(tram?1.5:.7)*rand(),tram?3+2*rand():1.2+.8*rand(),tram?.7:.35,(tram?2.8:1.3)+1.8*power,.34*flood)
      }
      if(tram)for(let n=times(34*power);n>0;n--){
        const side=either(),tail=rand()<.4
        put('powder',when(),tail?-half-rand():axle(),side*wide*(tail?rand():1.35),.12+.2*rand(),.5+.2*rand(),side*(.2+.7*rand()),.25+.5*rand(),1.1+.9*rand(),.4,1.5+1.5*power,.24*power+.05)
      }else for(let n=times(9*power);n>0;n--)put('mist',when(),axle(),either()*wide,.15,.55,(rand()-.5)*1.2,.4+.5*rand(),.6+.3*rand(),.2,.9+.4*power,.13)
      if(near)for(let n=times((tram?4:15)*power);n>0;n--){
        const side=either()
        put('lump',when(),axle(),side*wide,.05,.2+.3*rand(),side*(rand()*1.9-.3),1+1.6*rand()*(.5+power),1.1+rand(),.025+.05*rand()*rand(),.05,1)
      }
    }else if(wet>.12){
      // At speed the water no longer falls back at once. It fills the wake of the vehicle and hangs there.
      const gale=T.MathUtils.smoothstep(speed,8,18)
      if(spray?.live)drags(clock,dt,wet,pours)
      else for(let n=times((tram?26:15)*power*wet*(1+1.8*gale));n>0;n--){
        const tail=rand()<.5*gale
        put('mist',when(),tail?-half-1.5*rand():axle(),either()*wide*(tail?rand():1+.3*gale),.12+.1*rand(),.55-.3*gale+.2*rand(),(rand()-.5)*(1.5+gale),.3+(.8+.7*gale)*rand()*power,.55+.5*rand()+.5*gale,.2+.2*gale,.8+.9*power+.8*gale,(.12+.12*power+.16*gale)*wet)
      }
      if(near&&!thrown())for(let n=times((spray?.live?tram?240:130:75)*power*wet);n>0;n--){
        const side=either()
        put('bead',when(),axle(),side*wide,.04,.25+.35*rand(),side*(.1+1.1*rand()),.5+1.9*rand()*rand()*(.4+power),.5,.004+.006*rand()*rand(),.005,.75)
      }
    }
    const whole=tram?String(w.id).slice(0,-1):w.id
    if(autumn&&near&&power>.4&&clock-(rustled.get(whole)??-99)>AGAIN&&leafy(w.x,w.z)){
      rustled.set(whole,clock)
      happen?.('leaves',{x:w.x-w.tx*half,y:w.y+.1,z:w.z-w.tz*half},power*(1-.7*wet),{own:whole==='own'})
    }
    if(autumn&&near&&leafy(w.x,w.z))for(let n=times((tram?16:9)*power*(1-.8*wet));n>0;n--)
      put('leaf',when(),half*(rand()*1.6-1.3),either()*(wide+.8*rand()),.015,.15+.35*rand(),either()*rand()*1.1,.3+1.5*rand()*power,8+5*rand(),.075+.05*rand(),.09,1)
    // The first wheel into deep water throws it aside all at once.
    if(!snow&&wet<.12||clock-(splashed.get(w.id)??-9)<.8)return
    const side=either(),front=half*.6,x=w.x+w.tx*front-w.tz*side*wide,z=w.z+w.tz*front+w.tx*side*wide
    const strength=puddle(x,z,snow?.8:wet)*power
    if(strength<.35)return
    splashed.set(w.id,clock)
    // Wheels find some water all the time. Only the middle of a puddle is worth a sound, or a wet ride would never stop splashing.
    if(clock-(heard.get(whole)??-99)>AGAIN&&power>.5&&puddle(x,z,1)>DEEP){
      heard.set(whole,clock)
      happen?.(snow?'slush':'splash',{x,y:w.y+.1,z},power*(snow?.8:wet),{own:whole==='own'})
    }
    // On Ultra the drops alone make the sheet that a wheel throws aside. A cloud of it would be a white patch on the road.
    const wing=!snow&&!!spray?.live
    if(near&&(snow||!thrown()))for(let n=0;n<(wing?90:26)*strength;n++)
      put(snow?'lump':'bead',clock+.12*rand(),front-rand()*.8,side*wide,.04,.2+.3*rand(),side*(.8+3.4*rand()*strength),1+2.6*rand()*strength,snow?1.4:.75,snow?.03+.05*rand():.008+.012*rand(),snow?.05:.012,snow?1:.8)
    if(wing)return
    for(let n=0;n<7*strength;n++)
      put('mist',clock+.15*rand(),front-rand(),side*wide,.12,.3+.2*rand(),side*(.6+2.4*rand()),.7+1.1*rand(),.5+.4*rand(),.25,1.3,.3)
  }
  /** Drops that fall from the edges of a roof near the eye. A tram at a stop loses as many as one that drives. */
  function drips(clock:number,dt:number,{entry:{speed},train:{sections}}:Tram,wet:number){
    for(const {length,group} of sections){
      const eaves=group?.userData.eaves as readonly [number,number]|undefined
      if(!group||!eaves)continue
      seen.copy(eye).applyMatrix4(back.copy(group.matrixWorld).invert())
      const [wide,high]=eaves,from=Math.max(-length/2,seen.z-DRIPS),to=Math.min(length/2,seen.z+DRIPS),side=Math.sign(seen.x)
      if(to<=from||Math.abs(seen.x)<wide||Math.abs(seen.x)>DRIPS)continue
      for(let n=Math.floor((to-from)*FALLS*wet*dt+rand());n>0;n--){
        drop.set(side*(wide+.02),high,from+(to-from)*rand()).applyMatrix4(group.matrixWorld)
        const {x,y,z}=drop,ahead=drop.set(0,0,-speed).transformDirection(group.matrixWorld).multiplyScalar(Math.abs(speed)),size=.0045+.0035*rand()
        // The air holds it back on its way down.
        pool.add('drip',clock-dt*rand(),x,y,z,ahead.x*.8,0,ahead.z*.8,Math.sqrt(high/4.9),size,size,.85)
      }
    }
  }
  return {
    mesh:pool.mesh,
    /** What drove past the eye in the last picture, the nearest first. */
    near,
    update(clock:number,step:number,ctx:Pick<SkyTime,'weather'|'wet'|'season'|'turning'>&{night:number},from:T.Vector3,cars:Iterable<StreetVehicle>,trams:Iterable<Tram>,own?:Tram){
      eye.copy(from)
      near.length=0
      const flows=step>0&&step<.5,wet=wetness(ctx),pours=rainfall(ctx),snow=ctx.season==='winter'||ctx.weather==='snow',autumn=ctx.season==='autumn'
      if(flows&&(snow||autumn||wet>.12)){
        for(const {id,x,y,z,yaw,speed,type='car'} of cars){
          const body=BODY[type]
          if(body&&turn(id,x,y,z,-Math.sin(yaw),-Math.cos(yaw),speed,body[0],body[1],false,type!=='car'))throws(clock,step,wet,pours,snow,autumn)
        }
        const tram=(one:Tram)=>{
          const {entry:{uid,key,s,speed},train:{sections}}=one
          if(spray?.live&&!snow)drips(clock,step,one,wet)
          const route=routes[key],way=Math.sign(speed)
          if(!route||Math.abs(speed)<2)return
          let half=0
          for(const {length} of sections)half+=length/2
          // Follow the bend: each half throws from its own place.
          for(const part of [-.5,.5]){
            const {x,y,z,tx,tz}=route.pose(s+part*half,0,pose)
            if(turn(uid+(part<0?'a':'b'),x,y,z,tx*way,tz*way,Math.abs(speed),half/2,.72,true,true,part*way<0))throws(clock,step,wet,pours,snow,autumn)
          }
        }
        for(const one of trams)tram(one)
        if(own)tram(own)
        if(splashed.size>400){splashed.clear();heard.clear();rustled.clear()}
      }
      near.sort((a,b)=>a.dist-b.dist)
      pool.update(clock,ctx.night)
    },
    /** Sand that runs out of its pipes before the bogies that need it. Most of it stays on the rail, and the wheel blows a little dust off. */
    pours(clock:number,step:number,route:Line,{s,speed,direction,wheels:{bogies}}:Sander){
      if(!(step>0&&step<.5)||Math.abs(speed)<.3)return
      for(const b of bogies)if(b.sand>0)for(const side of [-.5,.5])for(let n=Math.floor(16*step+rand());n>0;n--){
        const {x,y,z,tx,tz}=route.pose(s+direction*(b.at+1.2-.5*rand()),0,pose),out=side*(.2+.9*rand()),along=speed*(.2+.2*rand())
        if((x-eye.x)**2+(z-eye.z)**2<REACH**2)
          pool.add('powder',clock+step*rand(),x-tz*side,y+.05+.08*rand(),z+tx*side,tx*along-tz*out,.1+.25*rand(),tz*along+tx*out,.5+.5*rand(),.06,.35+.3*rand(),.3)
      }
    },
    clear(){pool.clear();splashed.clear();heard.clear();rustled.clear()},
    dispose(){pool.dispose()}
  }
}
