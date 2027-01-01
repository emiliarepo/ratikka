import {standsIn} from '../../render/bodies.js'
import {initialLevel,streetPortrait} from '../../render/levels.js'
import {onPhone} from './aboard.js'
import {errands,purchase} from './errands.js'
import {leads,Pet,type Dog} from './dog.js'
import {Float32BufferAttribute,Matrix4,PlaneGeometry,type Camera,type Group} from 'three'
import type {Position} from '../../vehicles/saloon/index.js'
import {ease,type Form} from './body/clay.js'
import {ANKLE,buildFigure,type Detail} from './body/figure.js'
import {mouthOf} from './body/head.js'
import {lookOf,type Look} from './body/look.js'
import {pramFrame,strike,type Air} from './body/pose.js'
import {aids} from './aid.js'
import {doorFloor,gaitOf,stepping} from './steps.js'
import type {Gait,Shoe} from '../../core/gait.js'
import type {Shape} from '../../render/gpu/lit.js'
import {bicycles,riderGloves,riderJacket} from './bike.js'
import {smallCrowd} from './budget.js'
import {suitOf} from './body/suit.js'
import {costumesEnabled} from './costumes.js'
import type {Glide} from './glide.js'
import {headphones,studentCap} from './headwear.js'
import {umbrellaOf,umbrellas} from './umbrella.js'
import type {Footing,StreetPerson} from './index.js'
import {seed,transform,type Instance,type Part} from './kit.js'
import {Skins,type Slot} from './skin.js'

/** Metres to the edge of the middle and the near level, the most people within each,
 * and how much further a person goes before the level changes back. */
const EDGES=[24,5] as const,MOST=[36,10] as const,FEW=[10,3] as const,SLACK=1.15
/** Bodies that nobody shows are kept up to this many bytes, for whoever returns. */
// Once loaded, the packed shapes and unpacked arrays share this budget
// with unused figures. The largest two copies together fit in 400 kB.
const KEEP=3e6,KEEP_FEW=4e5,SHAPES=400000
/** Of a new scene, this many people are complete at once, and this many get a plain body in each update. */
const COMPLETE=3,PLAIN=24
/** Without a jump of the camera, people farther than this many metres are made one by one. */
const SOON=60

type Sculptor=(look:Look,seated:boolean,locks?:boolean)=>Form|undefined
let sculpt:Sculptor|undefined,loading:Promise<void>|undefined
export function prepareSculptor(){
  if(!initialLevel.deep||smallCrowd()||typeof document==='undefined')return
  return loading??=import('./body/sculpt.js').then(m=>m.loadSculptor()).then(make=>{sculpt=make}).catch(()=>{
    // Keep the ordinary faces if the optional model cannot be fetched.
  })
}

/** The traffic fleet uses the same optional model, without reserving
 * a place among the nearest pedestrians for each car. */
export function driverFigure(look:Look){
  if(!sculpt)void prepareSculptor()
  return sculpt?.(look,true,false)
}

interface Drawn {
  row:number;level:Detail;slot:Slot;seen:number
  /** The half step that is still to come, or -1. */
  owner:number
  make:(level:Detail)=>Form
  pending?:boolean
  previous?:{slot:Slot;row:number;start:number}
}
interface Leashed extends Drawn {pet:Pet}
interface Body extends Drawn {
  key:string;look:Look
  /** How somebody on their own feet walks, and what the pose reads of it. */
  gait:Gait;footing:Partial<Footing>
  /** Who was drawn with their own steps, for the frame after an update. */
  walker?:StreetPerson;time:number;distance:number
  /** Whether they dressed for rain before they came. */
  wet:boolean
  /** People who arrived with a hood react to a change after the first few drops. */
  hoodDelay?:number
}

const rainDelay=(id:number)=>.6+seed(id+71)%32/9
const ground=new Matrix4(),frame=new Matrix4()
/** Where somebody stands, in metres. */
const standing=({x,y,z,yaw}:StreetPerson)=>transform(null,x,y,z,0,yaw,0,1,1,1,ground)
/** A pram follows the slope, and it can stand beside its owner. */
const pushed=(p:StreetPerson)=>standing(p).multiply(pramFrame(p,frame))

// Pair neighbouring seat numbers, not visible riders. Taking a seat or
// looking away must never change what somebody else is carrying.
export function passengerBag(id:number,look:Look):Look['bag']{
  if((seed((id+1)>>1)^id)&1)return 'none'
  if(look.age<17)return 'school'
  return look.bag==='none'?(['backpack','tote','crossbody'] as const)[seed(id+8)%3]:look.bag
}

/** Pre-cached keys for ordinary pedestrians without special flags, avoiding per-person string concatenation. */
const plainKeys=new Map<string,readonly [string,string,string,string]>()
const rainKeys=new Map<string,readonly [string,string,string,string]>()
function personKey(season:string,person:StreetPerson,suit:boolean,sitting:boolean,rain:boolean){
  // Dismounting changes the pose, not the person wearing the helmet.
  if(person.driving)return 'driver s'
  if(person.cityBike)return season+' rental'
  const {officer,robe,towel,wears,tall,dress,stage,pose}=person
  const cycling=pose==='cycle'
  if(!officer&&!robe&&!towel&&!cycling&&!wears&&!stage&&!tall&&!dress){
    const keys=rain?rainKeys:plainKeys
    let row=keys.get(season)
    if(!row){
      const key=rain?season+' rain':season
      row=[key,key+' s',key+'f',key+'f s']
      keys.set(season,row)
    }
    return row[(suit?2:0)+(sitting?1:0)]
  }
  return season+(rain?' rain':'')+(officer?'o':'')+(robe?'r':'')+(towel?'w':'')+(cycling?'c':'')+(wears??'')+(suit?'f':'')+(stage??'')+(tall?`t${tall.toFixed(3)}`:'')+(dress?`${dress.top},${dress.bottom},${dress.scarf},${dress.cap},${dress.second},${dress.paint},${dress.kind}`:'')+(sitting?' s':'')
}

interface CastEntry {
  away:number;size?:number;body?:Drawn;id:number;grouped?:boolean;leashed?:boolean
  person?:StreetPerson;time:number;season:string;distance:number;suit:boolean;slot:number;key:string
}
const rankOf=(c:CastEntry)=>c.away/(c.body?.level?SLACK**2:1)
const byRank=(a:CastEntry,b:CastEntry)=>(b.size??0)-(a.size??0)||rankOf(a)-rankOf(b)

/** Project the standing height at the chest. A person behind the eye
 * or outside the picture should not take a place from one in view. */
function projected(camera:Camera,p:StreetPerson,height:number){
  const m=camera.matrixWorldInverse.elements,k=camera.projectionMatrix.elements
  const {x,z}=p,y=p.y+.5*height
  const depth=-(m[2]*x+m[6]*y+m[10]*z+m[14])
  if(depth<=0||Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])>depth/k[0]+.35||
    Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])>depth/k[5]+height*.5)return 0
  return height*k[5]/(2*depth)
}

/** People of any number and kind. Call `begin`, then `draw` for each, then `finish`.
 * A new scene starts with plain bodies and gets its details in the next updates. After that one body is made
 * in an update, the closest first, so that a full tram that comes into sight does not hold up a frame. */
export function createPeople(group:Group,part:Part,glide?:Glide,light:Shape|undefined=initialLevel.compact?onPhone:undefined){
  const skins=new Skins(group,light),bodies=new Map<number,Body>(),pets=new Map<number,Leashed>(),drawn:readonly Map<number,Drawn>[]=[bodies,pets],spare:number[]=[]
  const last={x:0,y:0,z:0},here=new Set<number>()
  let camera:Camera|undefined
  let hasLast=false
  /** Since when it rains, or since when it is dry. Before the first look at the street it was already so. */
  let turned=-Infinity,now=-Infinity
  const air:Air={cold:0,wet:0,umbrella:0}
  let night=0,rain=false,round=0,rows=0,known=0,moved=false,opening=false,fresh=true
  let props:ReturnType<typeof errands>|undefined
  let lead:ReturnType<typeof leads>|undefined
  let helps:ReturnType<typeof aids>|undefined
  let shade:Instance|undefined
  let umbrella:ReturnType<typeof umbrellas>|undefined
  function footShade(){
    return part(32,({add})=>{
      const plane=new PlaneGeometry(1.68,1.93).rotateX(-Math.PI/2)
      plane.setAttribute('color',new Float32BufferAttribute([0,0,.56,1,0,.56,0,1,.56,1,1,.56],3))
      add(plane)
    },'shade')
  }
  let bike:ReturnType<typeof bicycles>|undefined,hireBike:ReturnType<typeof bicycles>|undefined
  /** Everybody of this update. Without a body they are still to be made. */
  const cast:CastEntry[]=[],castPool:CastEntry[]=[]
  const worn:{cap?:Instance;phones?:Instance;phone?:Instance;fine?:Instance;mouth?:Instance}={}
  const phone=()=>worn.phone??=part(32,({box})=>{
    box(0x1b1c20,0,.033,0,.073,.139,.009)
    box(0x9fc4d8,0,.033,.0052,.064,.126,.001)
  })
  const fine=()=>worn.fine??=part(2,({box})=>{
    box(0xfffdf2,0,0,0,.108,.142,.003)
    box(0xb5352c,0,.055,-.002,.088,.014,.002)
    for(let i=0;i<4;i++)box(0x5b6063,-.008*(i%2),.026-i*.02,-.002,.078-.012*(i%2),.005,.002)
  })

  const kept=new Map<string,Form>()
  let bytes=0
  const weight=(f:Form)=>f.position.byteLength+f.normal.byteLength+f.color.byteLength+f.skin.byteLength+f.index.byteLength
  function form(name:string,create:()=>Form){
    let made=kept.get(name)
    // The latest is the last to go.
    if(made)kept.delete(name)
    else{
      made=create()
      bytes+=weight(made)
    }
    kept.set(name,made)
    for(const [old,f] of kept){
      if(bytes<=(smallCrowd()?KEEP_FEW:KEEP-(sculpt?SHAPES:0)))break
      kept.delete(old)
      bytes-=weight(f)
    }
    return made
  }
  function free({slot:{page,at}}:Pick<Drawn,'slot'>){page.clear(at)}
  function releasePrevious(body:Drawn){
    const old=body.previous
    if(!old)return
    free(old)
    spare.push(old.row)
    skins.hide(old.row)
    body.previous=undefined
  }
  function forget(from:Map<number,Drawn>,id:number,body:Drawn){
    releasePrevious(body)
    free(body)
    spare.push(body.row)
    from.delete(id)
  }
  function newRow(){
    const row=spare.pop()??rows++
    skins.reserve(rows)
    return row
  }
  // A full shelf may still contain neighbours from a previous street.
  // build() can reclaim their slots without growing the crowd.
  function available(level:Detail){
    if(skins.shelves[level].open)return true
    for(const list of drawn)for(const body of list.values())if(body.level===level&&body.seen<round-1)return true
    return false
  }
  function build(row:number,level:Detail,make:Drawn['make']){
    const form=make(level),shelf=skins.shelves[level]
    let slot=shelf.take(false)
    // Rather take the place of somebody who left than ask for more memory.
    if(!slot)search:for(const list of drawn)for(const [other,body] of list)if(body.level===level&&body.seen<round-1){
      skins.hide(body.row)
      forget(list,other,body)
      slot=shelf.take(false)
      break search
    }
    slot??=shelf.take(true)!
    if(form.fit)slot.fit=form.fit
    slot.page.write(slot.at,row,form)
    return slot
  }
  standsIn(group,close=>skins.shapes(close))
  function draw(person:StreetPerson,time:number,season:string,distance:number,eye?:Position|null,unseen=false){
    if(person.cityBike==='saddle'){
      const base=standing(person).multiply(frame.makeRotationZ(-(person.bank??0)))
      ;(hireBike??=bicycles(part,true))(base,0xffc400,person.footing?.phase??0,person.wheel,person.steer,true)
      return
    }
    const {id,x,y,z,pose,robe,towel,wears}=person
    if(eye){
      if(!moved&&hasLast&&Math.hypot(eye.x-last.x,eye.z-last.z)>40)moved=true
      last.x=eye.x;last.y=eye.y;last.z=eye.z;hasLast=true
    }
    const cycling=pose==='cycle'||!!person.cityBike,sitting=pose==='sit'
    const away=eye?(x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2:eye===null?0:100
    const suit=costumesEnabled()&&!robe&&!towel&&!wears&&!cycling&&!person.driving
    const reading=person.routine==='book'
    const appearance=(reading?'book ':person.routine==='suitcase'?'case ':person.sunbath?'sun ':person.routine==='school'?'school ':person.routine==='shopping'?'shopping ':'')+personKey(season,person,suit,sitting,bodies.get(id)?.wet??rain)
    const cup=sitting&&!reading&&person.windowSide!==undefined&&initialLevel.deep&&!smallCrowd()&&
      !person.reads&&!person.drowsy&&!person.hands&&!person.aid&&!person.grip&&!person.driving&&!person.towel&&
      (seed(id+533)>>>11)%9===0
    const key=!sitting||person.windowSide===undefined?appearance:(cup?'coffee ':'carriage ')+appearance
    let body=bodies.get(id)
    // The lead goes to where the dog is now.
    if(person.dog)walk(person,person.dog,time,away,unseen)
    if(body&&body.seen>=round-1)known++
    if(body&&body.key!==key){
      // Who sits down or puts on something else changes at once.
      const {level}=body
      forget(bodies,id,body)
      start(id,key,person,time,season,distance,level,suit)
      body=bodies.get(id)
    }else if(body)show(person,body,time,distance,unseen)
    const entry=enter(id,away,body)
    if(camera&&!sitting&&!cycling&&!person.aboard&&!person.sunbath&&!person.aid){
      const size=unseen||away>=EDGES[0]**2?0:projected(camera,person,1.76*(body?.look.height??1))*(body?.level===2?SLACK:1)
      entry.size=size>=streetPortrait.height?size:0
    }
    entry.grouped=person.routine==='school'||person.routine==='shopping'
    if(!body||!unseen&&(camera&&(entry.size||body.level===2)||sculpt&&(body.slot.fit||away<EDGES[1]**2||body.pending))){
      entry.person=person;entry.time=time;entry.season=season;entry.distance=distance
      entry.suit=suit;entry.key=key
    }
  }
  function enter(id:number,away:number,body:Drawn|undefined){
    const entry=castPool[cast.length]??={away,id,time:0,season:'',distance:0,suit:false,slot:-1,key:''}
    entry.size=undefined;entry.away=away;entry.id=id;entry.body=body;entry.person=undefined;entry.slot=glide?.slot??-1
    entry.grouped=entry.leashed=false
    cast.push(entry)
    return entry
  }
  /** A dog is one more body, beside that of its owner. */
  function walk(person:StreetPerson,dog:Dog,time:number,away:number,unseen:boolean){
    const {id}=person,body=pets.get(id),entry=enter(id,away,body)
    entry.leashed=true
    if(body)follow(body,person,dog,time,unseen)
    else{entry.person=person;entry.time=time}
  }
  function unleash(id:number,person:StreetPerson,dog:Dog,time:number,level:Detail){
    const pet=new Pet(id),row=newRow(),make=(level:Detail)=>form(`dog ${pet.breed} ${level}`,()=>pet.form(level))
    const body:Leashed={row,level,slot:build(row,level,make),seen:round,owner:-1,make,pet}
    pets.set(id,body)
    follow(body,person,dog,time,false)
  }
  function follow(body:Leashed,person:StreetPerson,dog:Dog,time:number,unseen:boolean){
    const {pet,row}=body
    body.seen=round
    body.owner=glide?.slot??-1
    pet.follow(person,dog,time)
    skins.place(row,pet.x,pet.y,pet.z,pet.yaw,night*(person.lamps??0),person.fade)
    if(unseen)return
    pet.strike(skins.data,skins.bones(row))
    if((person.fade??1)<.5)return
    const under=shade??=footShade(),at=transform(null,pet.x,pet.y,pet.z,0,pet.yaw,0,1,1,1,ground)
    // Lower than that of a shoe, or it would lie over the paws.
    under(at,undefined,0,.012,0,0,0,0,.42*pet.size,1,.62*pet.size)
  }
  function start(id:number,key:string,person:StreetPerson,time:number,season:string,distance:number,level:Detail,suited:boolean){
    const {officer,robe,towel,wears,pose,tall,dress,stage}=person
    const proportions=initialLevel.deep&&!smallCrowd()&&!person.sunbath&&!person.aid
    const wet=key.includes(' rain'),look=lookOf(id,person.sunbath?'winter':season,{proportions,driving:person.driving,rain:wet,officer,robe,towel,cycling:pose==='cycle'||!!person.cityBike,wears,tall,dress,stage,...(suited?{suit:suitOf(id)}:{})})
    if(person.sunbath)look.eyesClosed=true
    if(person.routine==='book'||person.routine==='suitcase')look.bag='none'
    if(person.routine==='shopping'){
      const item=purchase(id)
      look.bag=item===0?'backpack':item===1?'tote':'none'
    }
    if(person.routine==='school'){
      look.bag='school'
      look.bagInk=[0x147bae,0xd92551,0xf7a02b,0x578545][(id<0?1+(-id>>>5)+(1&id):id>>>4)%4]
    }
    if(person.cityBike){
      look.top='jacket'
      look.pattern='plain'
      look.topInk=riderJacket
      look.bare=false
      look.gloves=riderGloves
    }
    // Nobody leans back on a backpack.
    if(pose==='sit'&&(person.windowSide===undefined||suited))look.bag='none'
    // A long skirt would hang into the wheels.
    if(person.aid==='chair'&&(look.bottom==='midi'||look.bottom==='skirt'))look.bottom='jeans'
    if(wears==='headphones'&&look.hat!=='headscarf')look.hat='none'
    const row=newRow(),quality=smallCrowd()?'spare':initialLevel.crowd===2?'portrait':'normal'
    const detailed=quality==='portrait'&&initialLevel.deep&&!person.sunbath&&!wears&&!person.singing
    if(detailed&&pose==='sit'&&person.windowSide!==undefined&&!suited&&!towel&&!person.aid&&!person.driving){
      if(key.startsWith('coffee ')&&look.age>=18&&look.bag==='none')look.cup=true
      else if(!person.routine)look.bag=passengerBag(id,look)
    }
    const make=(level:Detail)=>{
      const close=level===2&&detailed?sculpt:undefined
      return form(`${id} ${level} ${close?'model':quality} ${key} ${look.hat}`,()=>close?.(look,pose==='sit')??buildFigure(look,level,{},key.endsWith('s'),quality))
    }
    const body:Body={row,level,slot:build(row,level,make),make,key,look,seen:round,owner:-1,gait:gaitOf(id,look,person),footing:{},time,distance,wet}
    if(look.hat==='hood')body.hoodDelay=rainDelay(id)
    if(detailed&&!sculpt){body.pending=true;void prepareSculptor()}
    bodies.set(id,body)
    show(person,body,time,distance)
  }
  /** The weather as this person feels it. Umbrellas open one after the other when it starts to rain. */
  function weather({id,pose,aboard,hands,aid,grip,dog,cityBike,officer,watch,covered,sill}:StreetPerson,{look,wet,key}:Body,time:number){
    const outside=!aboard&&pose!=='sit'&&pose!=='cycle',since=time-turned,late=rainDelay(id)
    air.cold=outside&&key.includes('winter')?1:0
    const waiting=!!(watch||sill)&&initialLevel.deep&&!smallCrowd()
    air.stop=waiting?(covered||sill?'folded':'raised'):undefined
    const carries=outside&&!hands&&!aid&&!grip&&!dog&&!cityBike&&!officer&&umbrellaOf(id,look,waiting)
    air.umbrella=!carries?0:rain?ease((since-late)/.8):since<9?1-ease((since-late)/.9):0
    air.wet=rain&&outside&&!wet?1-air.umbrella:0
    if(rain&&outside&&air.stop)air.wet=air.stop==='folded'?0:1-.55*air.umbrella
    return air
  }
  function poseFor(person:StreetPerson,body:Body,time:number,distance:number,advance:boolean){
    const {pose,y,id}=person,{look}=body
    let {footing}=person
    if(!person.settle&&pose!=='sit'&&pose!=='cycle'&&footing?.phase===undefined){
      const {passage}=person
      if(passage)body.gait=passage.gait??=body.gait
      const {gait}=body
      if(advance)gait.follow(person,{walked:distance,time,speed:Math.abs(person.speed),run:.62*(footing?.run??0),
        chance:(id>>>3)%16/16,floor:body.slot.fit?doorFloor(person):undefined})
      footing=stepping(gait,y,body.footing)
      if(body.owner>=0&&body.level)Object.assign(body,{walker:person,time,distance})
    }
    return strike(person,look,time,distance,skins.data,skins.bones(body.row),footing,weather(person,body,time),body.slot.fit)
  }
  function show(person:StreetPerson,body:Body,time:number,distance:number,unseen=false){
    const {id,x,y,z,yaw,pose,wears,fined,singing}=person,{look}=body
    body.seen=round
    body.owner=glide?.slot??-1
    body.walker=undefined
    skins.place(body.row,x,y,z,yaw,night*(person.lamps??0),person.fade,body.slot.fit&&pose==='sit'?person.windowSide:undefined)
    // The body stays in its place and its rank. Only the limbs wait until somebody can see them.
    if(unseen)return
    if(body.hoodDelay!==undefined&&now-turned>=body.hoodDelay&&rain!==(look.hat==='hood')){
      // Fold the same coat at the neck without restarting the walk.
      look.hat=rain?'hood':'none'
      const form=body.make(body.level),{slot}=body
      slot.page.write(slot.at,body.row,form)
      slot.fit=form.fit
    }
    const at=poseFor(person,body,time,distance,true),size=look.head
    // What is not part of the body cannot fade, and comes when half of its owner is there.
    if((person.fade??1)<.5)return
    if(!person.aboard&&pose!=='sit'&&!person.sill){
      const under=shade??=footShade()
      under(standing(person),undefined,0,.026,0,0,0,0,.62,1,.62)
      // Close by, each shoe darkens the ground it comes down on.
      if(body.level)for(const {elements:e} of at.foot){
        const near=1-(e[13]-y-ANKLE*look.height)/.13
        if(near>.25)under(transform(null,e[12],y,e[14],0,yaw,0,1,1,1,ground),undefined,0,.028,-.055,0,0,0,.13*Math.min(1,near),1,.2*Math.min(1,near))
      }
    }
    if(person.cityBike==='pushing'){
      const base=standing(person).multiply(frame.makeTranslation(.47,0,-.12))
      ;(hireBike??=bicycles(part,true))(base,0xffc400,0)
    }else if(person.cityBike==='follow')(hireBike??=bicycles(part,true))(at.base,0xffc400,at.gait,person.wheel,person.steer)
    else if(pose==='cycle')(bike??=bicycles(part))(at.base,[0xdb7137,0x375983,0x9b3d41,0x202838,0x427b86,0x852f4f][(seed(id+533)>>>4)%6],at.gait,person.wheel)
    const {aid}=person
    if(person.routine)(props??=errands(part))(standing(person),person,time,at.palms)
    const pet=person.dog&&pets.get(id)?.pet
    if(pet)(lead??=leads(part))(standing(person),at.palms[1],pet,!body.level)
    if(at.stick)(helps??=aids(part)).stick(standing(person),id,...at.stick)
    if(aid==='pram')(helps??=aids(part)).pram(pushed(person),id,distance,look.skin,!body.level||smallCrowd())
    if(aid==='chair')(helps??=aids(part)).chair(standing(person),id,distance)
    if(at.phone)phone()(at.phone)
    if(at.umbrella&&air.umbrella>.42)(umbrella??=umbrellas(part,initialLevel.deep&&!smallCrowd()))(standing(person),id,at.umbrella,air.umbrella,air.stop,time)
    if(wears==='cap')(worn.cap??=part(6,kit=>studentCap(kit,.165)))(at.head)
    if(wears==='headphones')(worn.phones??=part(2,headphones))(at.head,undefined,0,0,0,0,0,0,size,size,size)
    person.worn?.(at.head,size)
    if(singing){
      const [,my,mz]=mouthOf(look)
      ;(worn.mouth??=part(4,({ball})=>ball(0x5a2320,0,0,0,1,1,1)))(at.head,undefined,0,my*size,mz*size,0,0,0,.017*size,(.004+singing*.3)*size,.006*size)
    }
    if(fined)fine()(at.head,undefined,.012,look.suit?.2:.128,look.suit?-.112:-.122,look.suit?.45:.1,0,.13)
  }
  function finish(){
    // Whoever is closer already keeps a small lead, so that two people do not take turns.
    cast.sort(byRank)
    // People who come into range far away can wait for their turn.
    const all=cast.length>0&&(!known&&(fresh||cast[0].away<SOON**2)||moved),small=smallCrowd(),most=small?FEW:MOST
    if(all)opening=true
    if(cast.length)fresh=false
    // While a scene opens, everybody gets a body before anybody gets details.
    let quota=opening?PLAIN:1,waiting=false
    let up:(()=>void)|undefined,down:(()=>void)|undefined,made=false
    // Leave one near slot free while two neighbours trade places in a group.
    const groups=cast.some(entry=>entry.grouped)
    for(let i=0;i<cast.length;i++){
      const entry=cast[i],{away,body,id,person}=entry
      const within=(k:0|1)=>i<most[k]&&away<(EDGES[k]*(body&&body.level>k?SLACK:1))**2
      // At the back of a group the plain body still carries its bags. Keep the
      // closest faces detailed without opening another page for the whole group.
      // The middle body of a dog is enough on a phone.
      const close=entry.size===undefined?within(1)&&(!groups||i<3)&&!(small&&entry.leashed):
        entry.size>0&&i<streetPortrait.count
      const level:Detail=close?2:within(0)&&(!entry.grouped||i<12)?1:0
      if(person&&!body){
        if(quota-->0){
          if(glide)glide.slot=entry.slot
          const first=opening&&!(all&&i<COMPLETE)?0:level
          if(!entry.leashed)start(id,entry.key,person,entry.time,entry.season,entry.distance,first,entry.suit)
          else if(person.dog)unleash(id,person,person.dog,entry.time,first)
        }else waiting=true
        made=true
      }else if(body&&(body.level!==level||level===2&&body.pending&&sculpt)){
        const change=()=>{
          const fit=body.slot.fit
          releasePrevious(body)
          // During the handover the two meshes draw complementary dots.
          // Reuse the pose, the umbrella and the contacts at both shoes.
          if(camera&&person&&!opening&&body.level+level===3&&(person.fade??1)>=1){
            body.previous={slot:body.slot,row:body.row,start:round}
            body.row=newRow()
            skins.copyPose(body.previous.row,body.row)
          }else free(body)
          if(sculpt)body.pending=false
          body.level=level
          body.slot=build(body.row,level,body.make)
          // The old pose has already been written this frame. A change of
          // mesh changes how the lids close and where the hands must land.
          if(person&&!!fit!==!!body.slot.fit)poseFor(person,bodies.get(id)!,entry.time,entry.distance,false)
        }
        if(level>=body.level){if(!up&&(level===body.level||available(level)))up=change}
        else down=change
      }
      entry.person=undefined
      entry.body=undefined
    }
    cast.length=0
    if(!made)(up??down)?.()
    if(!waiting)opening=false
    here.clear()
    for(const list of drawn)for(const [id,body] of list){
      if(body.previous){
        const share=(round-body.previous.start+1)/8
        if(share>=1||body.seen!==round||!skins.cross(body.row,body.previous.row,share))releasePrevious(body)
        else here.add(body.previous.row)
      }
      if(body.seen===round){here.add(body.row);continue}
      skins.hide(body.row)
      if(round-body.seen>600)forget(list,id,body)
    }
    skins.finish(here)
    if(here.size)skins.send()
  }
  return {
    begin(dark=0,wet=false,time=now,view?:Camera){
      camera=initialLevel.deep&&!smallCrowd()?view:undefined
      skins.street=!!camera
      // A new clock belongs to another visit. There is no transition
      // from its future, even when both visits have the same weather.
      if(time<now)turned=-Infinity
      else if(wet!==rain)turned=round?time:-Infinity
      now=time
      round++;night=dark;rain=wet
      known=0;moved=false
      for(let i=0;i<cast.length;i++){cast[i].body=undefined;cast[i].person=undefined}
      cast.length=0
    },
    draw,finish,
    footfalls:(id:number)=>{const gait=bodies.get(id)?.gait;return gait&&Math.floor(2*gait.cycle)},
    /** Where both shoes of somebody are, who plants each step. */
    feet:(id:number):readonly [Shoe,Shoe]|undefined=>bodies.get(id)?.gait.feet,
    /** The second half of a step, in the frame after an update. */
    step(){
      if(!glide)return
      let moved=false
      for(const body of bodies.values())if(body.seen===round&&body.owner>=0){
        const rest=glide.rest(body.owner),{walker,row}=body
        skins.shift(row,rest)
        // Close by, the legs move on over the shoes, which stay where they are.
        if(walker){
          const {x,y,z,yaw}=walker,[u,v,w,c,s]=rest,at={...walker,x:x+u,y:y+v,z:z+w,yaw:yaw+Math.atan2(s,c)}
          strike(at,body.look,body.time,body.distance,skins.data,skins.bones(row),stepping(body.gait,at.y,body.footing),weather(walker,body,body.time),body.slot.fit)
        }
        if(body.previous)skins.copyPose(row,body.previous.row,true)
        moved=true
      }
      for(const {seen,owner,row,pet} of pets.values())if(seen===round&&owner>=0){
        const rest=glide.rest(owner)
        skins.shift(row,rest)
        pet.strike(skins.data,skins.bones(row),Math.hypot(rest[0],rest[2]))
        moved=true
      }
      if(moved)skins.send()
    },
    material:skins.material,
    setShadows:(on:boolean)=>skins.setShadows(on),
    dispose:()=>{
      cast.length=castPool.length=0
      here.clear()
      skins.dispose()
    },
  }
}
