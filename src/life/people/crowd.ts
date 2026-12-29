import {errands,purchase} from './errands.js'
import {dogs} from './dog.js'
import {Float32BufferAttribute,Matrix4,PlaneGeometry,type Group} from 'three'
import type {Position} from '../../vehicles/saloon/index.js'
import {ease,type Form} from './body/clay.js'
import {ANKLE,buildFigure,type Detail} from './body/figure.js'
import {mouthOf} from './body/head.js'
import {lookOf,type Look} from './body/look.js'
import {pramFrame,strike,type Air} from './body/pose.js'
import {aids} from './aid.js'
import {gaitOf,stepping} from './steps.js'
import type {Gait} from '../../core/gait.js'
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
const KEEP=3e6,KEEP_FEW=4e5
/** Of a new scene, this many people are complete at once, and this many get a plain body in each update. */
const COMPLETE=3,PLAIN=24
/** Without a jump of the camera, people farther than this many metres are made one by one. */
const SOON=60

interface Body {
  row:number;level:Detail;slot:Slot;key:string;look:Look;seen:number
  /** How somebody on their own feet walks, and what the pose reads of it. */
  gait:Gait;footing:Partial<Footing>
  /** Who was drawn with their own steps, for the frame after an update. */
  walker?:StreetPerson;time:number;distance:number
  /** Whether they dressed for rain before they came. */
  wet:boolean
  /** The half step that is still to come, or -1. */
  owner:number
}

const ground=new Matrix4(),frame=new Matrix4()
/** Where somebody stands, in metres. */
const standing=({x,y,z,yaw}:StreetPerson)=>transform(null,x,y,z,0,yaw,0,1,1,1,ground)
/** A pram follows the slope, and it can stand beside its owner. */
const pushed=(p:StreetPerson)=>standing(p).multiply(pramFrame(p,frame))

/** Pre-cached keys for ordinary pedestrians without special flags, avoiding per-person string concatenation. */
const plainKeys=new Map<string,readonly [string,string,string,string]>()
const rainKeys=new Map<string,readonly [string,string,string,string]>()
function personKey(season:string,person:StreetPerson,suit:boolean,sitting:boolean,rain:boolean){
  // Dismounting changes the pose, not the person wearing the helmet.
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
  away:number;body?:Body;id:number;grouped?:boolean
  person?:StreetPerson;time:number;season:string;distance:number;suit:boolean;slot:number;key:string
}
const rankOf=(c:CastEntry)=>c.away/(c.body?.level?SLACK**2:1)
const byRank=(a:CastEntry,b:CastEntry)=>rankOf(a)-rankOf(b)

/** People of any number and kind. Call `begin`, then `draw` for each, then `finish`.
 * A new scene starts with plain bodies and gets its details in the next updates. After that one body is made
 * in an update, the closest first, so that a full tram that comes into sight does not hold up a frame. */
export function createPeople(group:Group,part:Part,glide?:Glide,light?:Shape){
  const skins=new Skins(group,light),bodies=new Map<number,Body>(),spare:number[]=[]
  const last={x:0,y:0,z:0},here=new Set<number>()
  let hasLast=false
  /** Since when it rains, or since when it is dry. Before the first look at the street it was already so. */
  let turned=-Infinity,now=0
  const air:Air={cold:0,wet:0,umbrella:0}
  let night=0,rain=false,round=0,rows=0,known=0,moved=false,opening=false,fresh=true
  let props:ReturnType<typeof errands>|undefined
  let dog:ReturnType<typeof dogs>|undefined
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
  function form(name:string,look:Look,level:Detail,seated:boolean){
    let made=kept.get(name)
    // The latest is the last to go.
    if(made)kept.delete(name)
    else{
      made=buildFigure(look,level,{},seated)
      bytes+=weight(made)
    }
    kept.set(name,made)
    for(const [old,f] of kept){
      if(bytes<=(smallCrowd()?KEEP_FEW:KEEP))break
      kept.delete(old)
      bytes-=weight(f)
    }
    return made
  }
  function free({slot:{page,at}}:Body){page.clear(at)}
  function forget(id:number,body:Body){
    free(body)
    spare.push(body.row)
    bodies.delete(id)
  }
  // A full shelf may still contain neighbours from a previous street.
  // build() can reclaim their slots without growing the crowd.
  function available(level:Detail){
    if(skins.shelves[level].open)return true
    for(const body of bodies.values())if(body.level===level&&body.seen<round-1)return true
    return false
  }
  function build(id:number,key:string,row:number,look:Look,level:Detail){
    const shelf=skins.shelves[level]
    let slot=shelf.take(false)
    // Rather take the place of somebody who left than ask for more memory.
    if(!slot)for(const [other,body] of bodies)if(body.level===level&&body.seen<round-1){
      skins.hide(body.row)
      forget(other,body)
      slot=shelf.take(false)
      break
    }
    slot??=shelf.take(true)!
    slot.page.write(slot.at,row,form(`${id} ${level} ${key}`,look,level,key.endsWith('s')))
    return slot
  }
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
    const suit=costumesEnabled()&&!robe&&!towel&&!wears&&!cycling
    const appearance=(person.sunbath?'sun ':person.routine==='school'?'school ':person.routine==='shopping'?'shopping ':'')+personKey(season,person,suit,sitting,bodies.get(id)?.wet??rain)
    const key=person.windowSide===undefined?appearance:'carriage '+appearance
    let body=bodies.get(id)
    const slot=glide?.slot??-1
    if(body&&body.seen>=round-1)known++
    if(body&&body.key!==key){
      // Who sits down or puts on something else changes at once.
      const {level}=body
      forget(id,body)
      start(id,key,person,time,season,distance,level,suit)
      body=bodies.get(id)
    }else if(body)show(person,body,time,distance,unseen)
    const idx=cast.length
    let entry=castPool[idx]
    if(!entry)entry=castPool[idx]={away,body,id,time,season,distance,suit,slot,key}
    else{entry.away=away;entry.body=body;entry.id=id}
    entry.grouped=person.routine==='school'||person.routine==='shopping'
    if(!body){
      entry.person=person;entry.time=time;entry.season=season;entry.distance=distance
      entry.suit=suit;entry.slot=slot;entry.key=key
    }else entry.person=undefined
    cast.push(entry)
  }
  function start(id:number,key:string,person:StreetPerson,time:number,season:string,distance:number,level:Detail,suited:boolean){
    const {officer,robe,towel,wears,pose,tall,dress,stage}=person
    const wet=key.includes(' rain'),look=lookOf(id,person.sunbath?'winter':season,{rain:wet,officer,robe,towel,cycling:pose==='cycle'||!!person.cityBike,wears,tall,dress,stage,...(suited?{suit:suitOf(id)}:{})})
    if(person.sunbath)look.eyesClosed=true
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
    const row=spare.pop()??rows++
    skins.reserve(rows)
    const body:Body={row,level,slot:build(id,key,row,look,level),key,look,seen:round,owner:-1,gait:gaitOf(id,look,person),footing:{},time,distance,wet}
    bodies.set(id,body)
    show(person,body,time,distance)
  }
  /** The weather as this person feels it. Umbrellas open one after the other when it starts to rain. */
  function weather({id,pose,aboard,hands,aid,grip,dog,cityBike,officer}:StreetPerson,{look,wet,key}:Body,time:number){
    const outside=!aboard&&pose!=='sit'&&pose!=='cycle',since=time-turned,late=.6+seed(id+71)%32/9
    air.cold=outside&&key.includes('winter')?1:0
    air.umbrella=outside&&!hands&&!aid&&!grip&&!dog&&!cityBike&&!officer&&umbrellaOf(id,look)?rain?ease((since-late)/.8):since<9?1-ease((since-late)/.9):0:0
    air.wet=rain&&outside&&!wet?1-air.umbrella:0
    return air
  }
  function show(person:StreetPerson,body:Body,time:number,distance:number,unseen=false){
    const {id,x,y,z,yaw,pose,wears,fined,singing}=person,{look}=body
    now=time
    body.seen=round
    body.owner=glide?.slot??-1
    body.walker=undefined
    skins.place(body.row,x,y,z,yaw,night*(person.lamps??0),person.fade)
    // The body stays in its place and its rank. Only the limbs wait until somebody can see them.
    if(unseen)return
    let {footing}=person
    if(pose!=='sit'&&pose!=='cycle'&&footing?.phase===undefined){
      const {gait}=body
      gait.follow(person,{walked:distance,time,speed:Math.abs(person.speed),run:.62*(footing?.run??0),chance:(id>>>3)%16/16})
      footing=stepping(gait,y,body.footing)
      if(body.owner>=0&&body.level)Object.assign(body,{walker:person,time,distance})
    }
    const at=strike(person,look,time,distance,skins.data,skins.bones(body.row),footing,weather(person,body,time)),size=look.head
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
    if(person.dog)(dog??=dogs(part,shade??=footShade()))(standing(person),id,person.dog,distance,!person.speed,at.palms[1],body.level===0)
    if(at.stick)(helps??=aids(part)).stick(standing(person),id,...at.stick)
    if(aid==='pram')(helps??=aids(part)).pram(pushed(person),id,distance,look.skin)
    if(aid==='chair')(helps??=aids(part)).chair(standing(person),id,distance)
    if(at.phone)phone()(at.phone)
    if(at.umbrella&&air.umbrella>.42)(umbrella??=umbrellas(part))(standing(person),id,at.umbrella,air.umbrella)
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
    const all=cast.length>0&&(!known&&(fresh||cast[0].away<SOON**2)||moved),most=smallCrowd()?FEW:MOST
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
      const level:Detail=within(1)&&(!groups||i<3)?2:within(0)&&(!entry.grouped||i<12)?1:0
      if(person){
        if(quota-->0){
          if(glide)glide.slot=entry.slot
          start(id,entry.key,person,entry.time,entry.season,entry.distance,opening&&!(all&&i<COMPLETE)?0:level,entry.suit)
        }else waiting=true
        made=true
      }else if(body&&body.level!==level){
        const change=()=>{
          free(body)
          body.level=level
          body.slot=build(id,body.key,body.row,body.look,level)
        }
        if(level>body.level){if(!up&&available(level))up=change}
        else down=change
      }
      entry.person=undefined
      entry.body=undefined
    }
    cast.length=0
    if(!made)(up??down)?.()
    if(!waiting)opening=false
    for(const [id,body] of bodies)if(body.seen!==round){
      skins.hide(body.row)
      if(round-body.seen>600)forget(id,body)
    }
    here.clear()
    for(const body of bodies.values())if(body.seen===round)here.add(body.row)
    skins.finish(here)
    if(here.size)skins.send()
  }
  return {
    begin(dark=0,wet=false){
      if(wet!==rain)turned=round?now:-Infinity
      round++;night=dark;rain=wet
      known=0;moved=false
      for(let i=0;i<cast.length;i++){cast[i].body=undefined;cast[i].person=undefined}
      cast.length=0
    },
    draw,finish,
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
          strike(at,body.look,body.time,body.distance,skins.data,skins.bones(row),stepping(body.gait,at.y,body.footing),weather(walker,body,body.time))
        }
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
