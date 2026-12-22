import type {StreetPerson} from '../people/index.js'
import {openBerths} from '../../stations/rail/berths.js'
import {curve,towards,yieldTo,type Curve,type Spot} from '../central-passengers/paths.js'
import {seed} from '../people/kit.js'

interface Eye extends Spot {y:number}
interface Train {key?:string;s?:number;doors?:number}
interface Moment {
  dt:number;clock:number;hour:number;level:number;eye:Eye;walker?:Spot|null
  trains:readonly Train[]
  /** Long-distance trains that stand here with open doors. */
  far?:readonly {uid:string;track:number}[]
  seen(u:number,v:number,y:number):boolean
  out:(StreetPerson&{d:number})[]
  world(u:number,v:number):{x:number;z:number}
  yaw:number
  /** Lets somebody who has come down join the people who wait there. True once they have a place. */
  join?(id:number,x:number,z:number,y:number):boolean
}
/** A stop on the way: to read the board, to queue, or at the end. */
type Rest='board'|'queue'|'end'
interface Person {
  id:number;legs:Curve[];rests:Rest[];leg:number;along:number;speed:number
  until:number;yaw:number;face:number;aside:number;way:number;moving:boolean;looking:boolean;slot:number
}

// The hall and the gallery to the stairs, see stations/rail/pasila.ts.
const TOP=31.94,LOW=24.02,HEAD=-141.2,FOOT=-159
const DOORS=[1.2,45.2]
/** The stairs to tracks 11, 9–10, 7–8, 5–6, 3–4 and 1–2. */
const STAIRS=[-29.18,-14,5.8,25.7,45.3,63.7]
const stairOf=(track:number)=>track>10?0:5-Math.floor((track-1)/2)
// I and P, and the long-distance trains between them.
const SHARE=[.26,.46,.56,.66,.76,1]
// Most people use the west door, by the trams and the shops.
const WEST=.7
/** Where people come from and go to on the deck, along the pavement by Tripla. */
const STREET:readonly (readonly Spot[])[]=[
  [{u:-6,v:-47},{u:-7,v:-37},{u:-12,v:-34},{u:-21,v:-31.5},{u:-72,v:-32.5},{u:-152,v:-21}],
  [{u:52,v:-34},{u:70,v:-24},{u:79,v:-19}]
]
const KIOSK={u:24.2,v:-104.05},PLACES=6
/** People each second at the busiest hour, how that changes while nobody sees the street or
 *  while the player is on a platform, and how many a train of the timetable brings up. */
const THROUGH=.62,INSIDE=1.12,BELOW=.35,KIOSKS=.062,ARRIVING=12,ARRIVING_FAR=20,MOST=130
const random=(id:number)=>seed(id)/4294967296
interface Place extends Spot {yaw:number;sits?:boolean}
/** People who stay: on the four long benches, at the shop windows, and in twos where they have met. */
const PLACES_TO_STAY:Place[]=[
  ...[10,38].flatMap(u=>[-82,-101].flatMap(v=>[1,-1].flatMap(face=>[-1.75,-.6,.6,1.75].map(d=>
    ({u:u+d,v:v+face*.12,yaw:face>0?Math.PI:0,sits:true}))))),
  ...[-7.3,55.7].flatMap(u=>[-68.4,-73.2,-81.9,-86.1,-94.4,-99.6,-107.8,-112].map(v=>({u,v,yaw:u<0?Math.PI/2:-Math.PI/2}))),
  ...[[19,-73],[30.5,-71.5],[14,-93],[34.5,-93.5],[22.5,-119],[9,-122],[37,-120.5],[17,-112],[31.5,-113.5],[52,-121],[-3,-119.5]].flatMap(([u,v],i)=>{
    const turn=random(i+40)*Math.PI,du=.46*Math.sin(turn),dv=.46*Math.cos(turn)
    return [{u:u+du,v:v+dv,yaw:turn+.25},{u:u-du,v:v-dv,yaw:turn+Math.PI-.2}]
  })
]
/** People who pass through the hall of Pasila between the street and the trains. */
export function createHall(paths:unknown,deck:(x:number,z:number)=>number|undefined){
  const berths=openBerths(paths).filter(b=>b.name==='Pasila')
  const open=new Set<string>(),coming:number[]=Array(STAIRS.length).fill(0)
  const people:Person[]=[],line:Person[]=[]
  // Two who have met come and go together.
  const staying=PLACES_TO_STAY.map((place,i)=>({...place,id:13_799_900+i,rank:.12+1.9*random(13_799_900+(i<32?i:i&~1)),here:false}))
  let serial=0,through=0,kiosk=0,last=NaN,fresh=true

  const height=(u:number,v:number,{world}:Moment)=>{
    if(v<FOOT)return LOW
    if(v<HEAD)return LOW+(TOP-LOW)*(v-FOOT)/(HEAD-FOOT)
    if(v< -61)return TOP
    const {x,z}=world(u,v)
    return deck(x,z)??TOP
  }
  /** Nobody sees this place: it is behind the camera, far away, or on another floor. */
  function hidden({u,v}:Spot,now:Moment){
    const {eye}=now,y=height(u,v,now)
    if(eye.y>29&&v<FOOT||eye.y<28&&y>30)return true
    return walled({u,v},eye)||Math.hypot(eye.u-u,eye.v-v)>120||!now.seen(u,v,y)
  }
  /** The hall and the deck see each other only through the two doors. */
  function walled({u,v}:Spot,eye:Eye){
    if(!(eye.v< -64&&v> -60||eye.v> -60&&v< -64))return false
    const at=eye.u+(u-eye.u)*(-62-eye.v)/(v-eye.v)
    return DOORS.every(door=>Math.abs(at-door)>2.8)
  }
  function add(legs:Curve[],rests:Rest[],id:number){
    const p:Person={id,legs,rests,leg:0,along:0,speed:1.1+.45*random(id+1),until:0,yaw:legs[0].at(0).yaw,
      face:0,aside:0,way:0,moving:true,looking:false,slot:-1}
    people.push(p)
    return p
  }
  const next=()=>13_800_000+serial++%4096

  function streetSide(id:number){
    const door=random(id+2)<WEST?0:1,way=random(id+3)<.6?door:1-door,wide=random(id+4)*1.8-.9
    // Keep right on both ways through the door.
    const pavement=!door||way?STREET[way]:[{u:8,v:-33.5},...STREET[0].slice(3)]
    const at=(v:number,out:number):Spot=>({u:DOORS[door]+out*.55+wide*.45,v})
    return {door,inward:[...pavement.map(q=>({u:q.u+wide,v:q.v+wide*.9})).reverse(),at(-58,1),at(-66,1)],
      outward:[at(-66,-1),at(-58,-1),...pavement.map(q=>({u:q.u-wide,v:q.v-wide*.9-.4}))]}
  }
  function stairSide(id:number,stair:number){
    const u=STAIRS[stair],wide=random(id+5)-.5
    const gallery=-128+random(id+6)*7-3.5
    return (down:boolean):Spot[]=>{
      const lane=u+(down?-.55:.55)+wide*.5
      return [{u:lane,v:gallery},{u:lane,v:HEAD+1},{u:lane,v:FOOT-1.5},
        // Beside the stairs, where the platform is clear.
        {u:u+(down&&stair?-1:1)*(1.9+.4*wide),v:-164.2-random(id+7)*2}]
    }
  }
  const pick=(id:number)=>SHARE.findIndex(q=>random(id+8)<q)
  const aisle=(door:number,id:number,down:boolean):Spot=>({u:DOORS[door]+(down?.7:-.7)*(1+random(id+9)),v:-116})

  /** Street to trains, sometimes by way of the departure board. */
  function leaving(id=next()){
    const {door,inward}=streetSide(id),down=stairSide(id,pick(id))(true),pass=aisle(door,id,true)
    if(random(id+10)>.55)return add([curve([...inward,pass,{u:pass.u,v:down[0].v},...down])],['end'],id)
    const spot={u:15.5+17*random(id+11),v:-86.5+7*random(id+12)}
    return add([curve([...inward,{u:DOORS[door],v:-71},{u:door?36:12.4,v:-77.5},spot]),
      curve([spot,{u:door?36:12.4,v:-88},{u:DOORS[door]+(door?-.8:.8),v:-94},pass,{u:pass.u,v:down[0].v},...down])],['board','end'],id)
  }
  function arriving(stair:number,id=next()){
    const {door,outward}=streetSide(id),up=stairSide(id,stair)(false).reverse(),pass=aisle(door,id,false)
    return add([curve([...up,{u:pass.u,v:up[3].v},pass,...outward])],['end'],id)
  }
  const slot=(i:number):Spot=>({u:KIOSK.u,v:KIOSK.v+i*.95})
  /** To the round kiosk for a coffee, and on to a train. */
  function hungry(id=next()){
    const {door,inward}=streetSide(id),down=stairSide(id,pick(id))(true),pass=aisle(door,id,true),side=door?1:-1
    const tail=slot(PLACES)
    return add([curve([...inward,{u:DOORS[door]-side*.6,v:-90},{u:DOORS[door]-side*2,v:tail.v},tail]),
      curve([slot(0),{u:KIOSK.u+side*1.2,v:KIOSK.v+.2},{u:KIOSK.u+side*4.2,v:-104.8},{u:KIOSK.u+side*5,v:-114},
        {u:pass.u,v:-119},{u:pass.u,v:down[0].v},...down])],['queue','end'],id)
  }

  /** Start somebody, unless the player would see it. Skip the part of the street that nobody sees. */
  function start(p:Person,now:Moment){
    const path=p.legs[0]
    if(!hidden(path.at(0),now)){people.pop();return}
    for(let along=0;along<path.length;along+=3){
      const at=path.at(along)
      if(at.v< -58||at.v<HEAD||!hidden(at,now))break
      p.along=along
    }
    p.yaw=path.at(p.along).yaw
  }
  function fill({level,hour}:Moment){
    people.length=line.length=0
    coming.fill(0)
    for(let i=THROUGH*level*150;i>0;i--){
      const id=next()
      if(i<1&&random(id+20)>i)break
      const p=random(id+21)<.5?leaving(id):arriving(pick(id),id)
      p.leg=p.legs.length-1
      p.along=p.legs[p.leg].length*random(id+22)
      p.yaw=p.legs[p.leg].at(p.along).yaw
    }
    if(hour<6||hour>22)return
    for(let i=0;i<Math.round(3*level);i++){
      const p=hungry()
      p.along=p.legs[0].length
      join(p)
      p.until=8+random(p.id+23)*10
    }
  }
  function join(p:Person){
    p.slot=PLACES
    line.push(p)
  }

  function step(p:Person,now:Moment):boolean{
    const {dt,walker}=now,path=p.legs[p.leg],rest=p.rests[p.leg]
    if(p.along<path.length){
      const at=path.at(p.along),near=walker&&Math.hypot(at.u-walker.u,at.v-walker.v)<5?walker:null
      // Nobody steps aside through the rail of the stairs.
      const stop=near||p.aside?yieldTo(p,at,near,dt,(u,v)=>v>HEAD+1&&!(Math.abs(u-24.2)<3.2&&Math.abs(v+107.5)<3.2)):false
      p.moving=!stop
      if(!stop)p.along=Math.min(path.length,p.along+p.speed*dt)
      p.yaw=towards(p.yaw,path.at(p.along).yaw,Math.min(1,dt*7))
      // Out on the street, nobody walks on where nobody looks.
      if(at.v> -57&&path.at(path.length).v> -57&&hidden(at,now))return false
      if(p.along<path.length)return true
      p.until=rest==='board'?8+random(p.id+13)*20:rest==='queue'?9+random(p.id+14)*12:0
      if(rest==='queue')join(p)
      p.face=rest==='board'?Math.atan2(p.legs[0].at(p.along).u-24.2,8):rest==='queue'?0:p.yaw
      return true
    }
    p.moving=false
    if(rest==='queue'){
      const place=line.indexOf(p),ahead=line[place-1]
      const goal=Math.max(place,ahead?ahead.slot+.85:0)
      if(p.slot>goal){p.slot=Math.max(goal,p.slot-.9*dt);p.moving=p.slot>goal}
      p.yaw=towards(p.yaw,0,Math.min(1,dt*5))
      if(p.slot>.01||(p.until-=dt)>0)return true
      line.shift()
    }else{
      p.yaw=towards(p.yaw,p.face,Math.min(1,dt*3))
      p.looking=rest==='board'
      if(rest==='end'){
        const end=path.at(p.along)
        if(hidden(end,now))return false
        if(end.v>FOOT||(p.until-=dt)>0)return true
        p.until=2
        const {x,z}=now.world(end.u,end.v)
        return !now.join?.(p.id,x,z,LOW)
      }
      if((p.until-=dt)>0)return true
    }
    p.looking=false
    p.leg++
    p.along=0
    return true
  }

  function update(now:Moment){
    const {dt,clock,level,hour,trains,eye}=now
    const reset=!(dt>=0&&dt<=1)||fresh||!(Math.abs(clock-last)<=2)
    if(reset){
      fill(now)
      open.clear()
      fresh=false
    }
    last=clock
    const step_=Math.min(dt,1)>0?dt:0,serves=hour>=6&&hour<=22,rate=THROUGH*level*(eye.y<28?BELOW:eye.v< -64?INSIDE:1)
    // A train of the timetable opens its doors, and people come up its stairs.
    for(const {track,key,marks,stop} of berths){
      const here=trains.some(t=>t.key!==undefined&&Object.hasOwn(marks,t.key)&&Math.abs((t.s??NaN)-marks[t.key])<6&&(t.doors??0)>.6)
      const id=key+stop
      if(!here)open.delete(id)
      else if(!open.has(id)){open.add(id);coming[stairOf(Number(track))]+=ARRIVING*level}
    }
    for(const {uid,track} of now.far??[])if(!open.has(uid)){
      open.add(uid)
      coming[stairOf(track)]+=ARRIVING_FAR*level
    }
    if(step_>0&&people.length<MOST){
      if((through+=rate*step_)>=1){
        through--
        const id=next()
        start(random(id+21)<.6?leaving(id):arriving(pick(id),id),now)
      }
      coming.forEach((n,stair)=>{
        if(n<.5||random(Math.floor(clock*2)*8+stair)>.35*2*step_)return
        coming[stair]--
        start(arriving(stair),now)
      })
      if(serves&&(kiosk+=KIOSKS*level*step_)>=1){
        kiosk--
        if(people.filter(p=>p.rests[0]==='queue'&&p.leg===0).length<PLACES)start(hungry(),now)
      }
    }
    if(step_>0)for(let i=people.length-1;i>=0;i--)if(!step(people[i],now))people.splice(i,1)

    function show(id:number,u:number,v:number,yaw:number,speed:number,looking=false,sits=false){
      const y=height(u,v,now),d=(eye.u-u)**2+(eye.v-v)**2
      // Floors hide each other, except along the stairs, and so do the walls between the hall and the deck.
      if(walled({u,v},eye)||d>120**2||eye.y<28&&y>30.5&&v>HEAD+4||eye.y>29&&v<FOOT-3||!now.seen(u,v,y))return
      const {x,z}=now.world(u,v)
      now.out.push({id,x,y,z,lamps:.5,yaw:yaw+now.yaw,speed,d,pose:sits?'sit':speed?'walk':'wait',...(looking?{look:[0,.32] as const}:{})})
    }
    for(const p of people){
      if(p.slot>=0&&p.leg===0&&p.along>=p.legs[0].length){
        const {u,v}=slot(p.slot)
        show(p.id,u,v,p.yaw,p.moving?.9:0)
        continue
      }
      const at=p.legs[p.leg].at(p.along),cos=Math.cos(at.yaw),sin=Math.sin(at.yaw)
      show(p.id,at.u+cos*p.aside,at.v-sin*p.aside,p.yaw,p.moving?p.speed:0,p.looking)
    }
    for(const p of staying){
      if(p.here!==p.rank<level&&(reset||hidden(p,now)))p.here=!p.here
      if(p.here)show(p.id,p.u,p.v,p.yaw,0,false,p.sits)
    }
    // Somebody sells the coffee.
    if(serves)show(13_799_999,24.2,-105.75,Math.PI,0)
  }
  return {update,people}
}
