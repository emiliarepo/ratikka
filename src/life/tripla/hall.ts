import type {StreetPerson} from '../people/index.js'
import {openBerths} from '../../stations/rail/berths.js'
import {escalatorHeight,escalatorSpeed} from '../../stations/parts/escalator/index.js'
import {PASILA_DOORS as DOORS,DOORWAY,KIOSK_ROUND,PASILA_ARMS as ARMS,PASILA_BALCONY as BALCONY,PASILA_FRONT as GLASS,PASILA_LOW as LOW,PASILA_RUN as RUN,PASILA_TOP as TOP,PASILA_SOUTH as STAIR,pasilaSouth,southHeight,doorsOf,footOf,pasilaBenches,pasilaFloor,pasilaKiosks,pasilaTubes} from '../../stations/rail/pasila-plan.js'
import {pasilaShops} from '../../stations/rail/pasila-shops.js'
import {shopPlaces} from '../../stations/parts/passage/shops.js'
import {pasilaLanes} from '../../stations/rail/pasila-stairs.js'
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
  /** Somebody walks here, and automatic doors open for them. */
  approach?(x:number,z:number,y:number):void
}
/** A stop on the way: to read the board, to look into a shop, to queue, or at the end. */
type Rest='board'|'window'|'queue'|'end'
interface Person {
  id:number;legs:Curve[];rests:Rest[];leg:number;along:number;speed:number
  until:number;yaw:number;face:number;aside:number;way:number;moving:boolean;looking:boolean;slot:number
  /** The stairs this person comes up. */
  climbs:number
  /** Metres along the last leg at the head and at the foot of a southern stair. */
  south?:{head:number;foot:number}
}

/** People come out of the lobby behind a street door before they turn. */
const LOBBY=-73.8
/** The covered ways to tracks 11, 9–10, 7–8, 5–6, 3–4 and 1–2. An escalator runs up, and people walk down beside it. */
const STAIRS=pasilaTubes.map(tube=>({u:tube.step,half:tube.width/2,foot:footOf(tube),head:tube.head,doors:doorsOf(tube),...pasilaLanes(tube)}))
/** The stair in the south that leads to the same platform as each of those ways. Track 11 has none. */
const SOUTH=pasilaTubes.map(({tracks})=>pasilaSouth.find(q=>q.tracks===tracks))
/** Where people pass the covered ways on the platforms, on their way between the southern stairs and the trains. */
const PASSAGE=[NaN,-9.9,5.2,25.2,44.7,59.7]
/** The platforms fall slowly towards the south. */
const deckHeight=(v:number)=>23.56-.003*v
const RISE=TOP-LOW,BELT=escalatorSpeed(RUN,RISE)
/** Metres between people who come up one after the other. */
const APART=.78
/** The arms of the building over the tracks, north of its glass front. */
const inArm=(u:number)=>u<-9||u>58.9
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
const [,[KIOSK_U,KIOSK_V]]=pasilaKiosks,KIOSK={u:KIOSK_U,v:KIOSK_V+KIOSK_ROUND+.4},PLACES=6
/** People each second at the busiest hour, how that changes while nobody sees the street or
 *  while the player is on a platform, and how many a train of the timetable brings up. */
const THROUGH=.95,INSIDE=1.45,BELOW=.35,KIOSKS=.062,ARRIVING=12,ARRIVING_FAR=20,MOST=190
const random=(id:number)=>seed(id)/4294967296
interface Place extends Spot {yaw:number;sits?:boolean;h?:number}
/** Facing away from the tracks in the west, and towards them. */
const WESTWARD=Math.PI/2,EASTWARD=-Math.PI/2
const ALONE:Place[]=[
  ...pasilaBenches.flatMap(([u,v])=>(u>60?[WESTWARD]:[WESTWARD,EASTWARD]).flatMap(yaw=>[-1.75,-.6,.6,1.75].map(d=>
    ({u:u+(yaw>0?-.12:.12),v:v+d,yaw,sits:true})))),
  ...[-7.3,55.7].flatMap(u=>[-68.4,-72.2,-83.6,-88.1,-94.6,-99.9].map(v=>({u,v,yaw:u<0?WESTWARD:EASTWARD})))
]
const SHOPS=pasilaShops.map(shopPlaces),STAFF=SHOPS.flatMap(q=>q.staff)
/** People who stay: on the long benches and in the cafés, at the shop windows, in twos where they have met, and at the rail of the balcony. */
const PLACES_TO_STAY:Place[]=[...ALONE,
  ...[[21,-75.6],[33.4,-75],[24.6,-94.9],[-3,-92],[50,-94.4],[7.8,-83.2],[39.6,-81],[-28,-138.2],[60.6,-128],[33.2,-103.4]].flatMap(([u,v],i)=>{
    const turn=random(i+40)*Math.PI,du=.46*Math.sin(turn),dv=.46*Math.cos(turn)
    return [{u:u+du,v:v+dv,yaw:turn+.25},{u:u-du,v:v-dv,yaw:turn+Math.PI-.2}]
  }),
  ...[-4,12,31,50.5].flatMap(u=>[0,.72].map(d=>({u:u+d,v:-101.55,yaw:Math.PI,h:BALCONY}))),
  ...[-87,-86.2].flatMap(v=>[{u:-7.95,v,yaw:EASTWARD,h:BALCONY},{u:56.35,v:v+4,yaw:WESTWARD,h:BALCONY}]),
  ...SHOPS.flatMap(q=>q.seats).map(({at:[u,v],yaw})=>({u,v,yaw,sits:true}))
]
/** Shop windows that people stop at on the way through, from the west door and from the east one. */
const WINDOWS:readonly {way:readonly Spot[];yaw:number}[][]=[
  [{way:[{u:-7,v:-69.6}],yaw:WESTWARD},{way:[{u:-.9,v:-77},{u:-.9,v:-92},{u:-7,v:-97.2}],yaw:WESTWARD},{way:[{u:14.4,v:-85},{u:14.2,v:-94.6},{u:11.4,v:-97.4}],yaw:0},{way:[{u:14.4,v:-85},{u:14.6,v:-94.8},{u:19.2,v:-97.4}],yaw:0},{way:[{u:1,v:-75.6},{u:6.1,v:-73.8}],yaw:Math.PI}],
  [{way:[{u:55.4,v:-69.6}],yaw:EASTWARD},{way:[{u:49.4,v:-77},{u:49.4,v:-92},{u:55.4,v:-97.2}],yaw:EASTWARD},{way:[{u:35,v:-85},{u:34.8,v:-94.6},{u:30.2,v:-97.4}],yaw:0},{way:[{u:35,v:-85},{u:35.2,v:-94.6},{u:38,v:-97.4}],yaw:0},{way:[{u:47,v:-75.6},{u:41,v:-73.8}],yaw:Math.PI}]
]
/** People who pass through the hall of Pasila between the street and the trains. */
export function createHall(paths:unknown,deck:(x:number,z:number)=>number|undefined){
  const berths=openBerths(paths).filter(b=>b.name==='Pasila')
  const open=new Set<string>(),coming:number[]=Array(STAIRS.length).fill(0)
  const people:Person[]=[],line:Person[]=[]
  // Two who have met come and go together.
  const staying=PLACES_TO_STAY.map((place,i)=>({...place,id:13_799_500+i,rank:.12+1.9*random(13_799_500+(i<ALONE.length?i:ALONE.length+(i-ALONE.length&~1))),here:false}))
  let serial=0,through=0,kiosk=0,last=NaN,fresh=true

  const height=(u:number,v:number,{world}:Moment)=>{
    if(v<GLASS){
      const stair=STAIRS.find(s=>Math.abs(u-s.u)<s.half+.3),along=stair&&v<stair.head?v-stair.foot:undefined
      if(along!==undefined&&stair)return along<0?LOW:LOW+(Math.abs(u-stair.up)<.5?escalatorHeight(along,RUN,RISE):RISE*along/RUN)
      return v<ARMS||!inArm(u)?LOW:TOP
    }
    if(v< -61)return TOP
    const {x,z}=world(u,v)
    return deck(x,z)??TOP
  }
  /** The height of somebody at this place of their walk. The southern stairs and the platforms at their foot lie under the hall. */
  function levelOf(p:Person,{u,v}:Spot,now:Moment){
    const {south}=p
    if(!south||p.leg<p.legs.length-1)return height(u,v,now)
    const t=(p.along-south.head)/(south.foot-south.head)
    return t<=0?height(u,v,now):t<1?southHeight(v):deckHeight(v)
  }
  /** Nobody sees this place: it is behind the camera, far away, or on another floor. */
  function hidden({u,v,h}:Spot&{h?:number},now:Moment){
    const {eye}=now,y=h??height(u,v,now)
    if(eye.y>29&&y<LOW+.01||eye.y<28&&y>30)return true
    return walled({u,v},eye)||Math.hypot(eye.u-u,eye.v-v)>120||!now.seen(u,v,y)
  }
  /** The hall and the deck see each other only through the two doors. */
  function walled({u,v}:Spot,eye:Eye){
    if(!(eye.v< -64&&v> -60||eye.v> -60&&v< -64))return false
    const at=eye.u+(u-eye.u)*(-62-eye.v)/(v-eye.v)
    return DOORS.every(door=>Math.abs(at-door)>DOORWAY+1.35)
  }
  function add(legs:Curve[],rests:Rest[],id:number){
    const p:Person={id,legs,rests,leg:0,along:0,speed:1.1+.45*random(id+1),until:0,yaw:legs[0].at(0).yaw,
      face:0,aside:0,way:0,moving:true,looking:false,slot:-1,climbs:-1}
    people.push(p)
    return p
  }
  const next=()=>13_800_000+serial++%4096

  function streetSide(id:number,door=random(id+2)<WEST?0:1){
    const way=random(id+3)<.6?door:1-door,wide=random(id+4)*1.8-.9
    // Keep right on both ways through the door.
    const pavement=!door||way?STREET[way]:[{u:8,v:-33.5},...STREET[0].slice(3)]
    const at=(v:number,out:number):Spot=>({u:DOORS[door]+out*.55+wide*.45,v})
    return {door,inward:[...pavement.map(q=>({u:q.u+wide,v:q.v+wide*.9})).reverse(),at(-58,1),at(-66,1)],
      outward:[at(-66,-1),at(-58,-1),...pavement.map(q=>({u:q.u-wide,v:q.v-wide*.9-.4}))]}
  }
  /** From the hall to a stair: straight through the glass front, or along a corridor to the window at its end. */
  function stairSide(id:number,stair:number){
    const way=STAIRS[stair],wide=random(id+5)-.5,spread=random(id+6)*2-1
    return (down:boolean):Spot[]=>{
      const lane=down?way.down+wide*Math.min(.7,way.stairs-.9):way.up+wide*.2,keep=down?1:-1
      const hall:Spot[]=way.head===GLASS?[{u:lane,v:-109.4},{u:lane,v:-113.6}]:
        way.u<0?[{u:-8,v:-109-keep*1.3},{u:-17.5,v:-108.6-keep*1.3},{u:-19.4+keep*1.7+spread*.6,v:-113},{u:-19.4+keep*1.7+spread*.6,v:-134.5},{u:lane,v:ARMS+2.6}]:
        [{u:56.5,v:-109-keep*1.3},{u:62,v:-109.5-keep*1.3},{u:lane+spread*.2,v:-115},{u:lane,v:ARMS+2.6}]
      return [...hall,{u:lane,v:way.head+1.2},{u:lane,v:way.foot},{u:lane,v:way.doors-1.2},
        // Beside the doors, where the platform is clear.
        {u:way.u+(down?1:-1)*(1.5+.8*wide),v:way.doors-3.45-random(id+7)*2}]
    }
  }
  const pick=(id:number)=>SHARE.findIndex(q=>random(id+8)<q)
  /** From the passage under the balcony down a southern stair, and along the platform to the trains. */
  function southSide(id:number,stair:number,down:boolean):Spot[]|undefined{
    const q=SOUTH[stair]
    if(!q||random(id+30)>.34)return undefined
    const u=q.u+(down?-.5:.5),spread=random(id+31),aside=PASSAGE[stair]
    return [{u,v:-107.6+.8*spread},{u,v:STAIR.head-.6},{u,v:STAIR.foot},{u,v:STAIR.foot+1.7},{u:q.u+(aside<q.u?-1:1)*2.2,v:STAIR.foot+2.2},
      {u:q.u+(aside<q.u?-1:1)*2.2,v:STAIR.foot-2},{u:aside+.3*spread,v:-104},{u:aside+.3*spread,v:-109-7*spread}]
  }
  /** Mark where the last leg of a walk goes through the stair. */
  function onStair(p:Person,stair:number,down:boolean){
    const path=p.legs[p.legs.length-1],u=(SOUTH[stair]?.u??NaN)+(down?-.5:.5),place=(d:number)=>down?d:path.length-d
    const meets=(v:number,from:number)=>{
      for(let d=from;d<=path.length;d+=.05){
        const at=path.at(place(d)),before=path.at(place(d-.05)).v
        if(Math.abs(at.u-u)<.02&&at.v>=v&&before<v)return d-.05*(at.v-v)/(at.v-before)
      }
      return NaN
    }
    const head=meets(STAIR.head,.05)
    p.south={head:place(head),foot:place(meets(STAIR.foot-.02,head))}
    return p
  }
  /** From the hall past the shops, by one of the two wide ways under the balcony. */
  function aisle(door:number,id:number,down:boolean):Spot[]{
    const u=(door?35:14.4)+(down?.65:-.65)*(1+random(id+9))
    return [{u,v:-85},{u,v:-97},{u,v:-105.6}]
  }

  /** Street to trains, sometimes by way of the departure board. */
  function leaving(id=next()){
    const {door,inward}=streetSide(id),stair=pick(id),south=southSide(id,stair,true),down=south??stairSide(id,stair)(true),pass=aisle(door,id,true)
    const mark=(p:Person)=>south?onStair(p,stair,true):p
    if(random(id+10)>.55)return mark(add([curve([...inward,{u:DOORS[door],v:LOBBY},...pass,...down])],['end'],id))
    const spot={u:14+13*random(id+11),v:-79.6+4*random(id+12)}
    return mark(add([curve([...inward,{u:DOORS[door],v:LOBBY},spot]),
      curve([spot,...pass,...down])],['board','end'],id))
  }
  function arriving(stair:number,id=next()){
    const {door,outward}=streetSide(id),south=southSide(id,stair,false),up=(south??stairSide(id,stair)(false)).reverse(),pass=aisle(door,id,false)
    const p=add([curve([...up,...pass.reverse(),{u:DOORS[door],v:LOBBY},...outward])],['end'],id)
    if(south)return onStair(p,stair,false)
    p.climbs=stair
    return p
  }
  /** In by one street door, past a shop window, and out by either door. */
  function strolling(id=next()){
    const {door,inward}=streetSide(id),windows=WINDOWS[door],{way,yaw}=windows[Math.floor(random(id+32)*windows.length)]
    const near=(q:Spot,k:number):Spot=>({u:q.u+(random(id+33+k)-.5)*.5,v:q.v+(random(id+40+k)-.5)*.5}),there=way.map(near)
    const exit=random(id+34)<.6?1-door:door
    const p=add([curve([...inward,{u:DOORS[door],v:LOBBY},...there]),
      curve([...yaw===Math.PI?there.slice(-1):there.reverse(),...exit===door?[]:[...way[0].v>LOBBY?[{u:DOORS[door],v:LOBBY}]:[],{u:24.5,v:-75.8}],{u:DOORS[exit],v:LOBBY},...streetSide(id,exit).outward])],['window','end'],id)
    p.face=yaw
    return p
  }
  const slot=(i:number):Spot=>({u:KIOSK.u,v:KIOSK.v+i*.95})
  /** To the round kiosk for a coffee, and on to a train. */
  function hungry(id=next()){
    const {door,inward}=streetSide(id),down=stairSide(id,pick(id))(true),pass=aisle(1,id,true),side=door?1:-1
    const tail=slot(PLACES)
    return add([curve([...inward,{u:DOORS[door],v:LOBBY},{u:tail.u+side*3,v:-76.6},tail]),
      curve([slot(0),{u:KIOSK.u+2.3,v:KIOSK.v+.5},...pass.slice(1),...down])],['queue','end'],id)
  }

  /** Start somebody, unless the player would see it. Skip the part of the street that nobody sees. */
  function start(p:Person,now:Moment){
    const path=p.legs[0]
    if(!hidden({...path.at(0),h:levelOf(p,path.at(0),now)},now)){people.pop();return}
    for(let along=0;along<path.length;along+=3){
      const at=path.at(along)
      if(at.v< -58||!hidden(at,now))break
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
      const p=random(id+35)<.2?strolling(id):random(id+21)<.5?leaving(id):arriving(pick(id),id)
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
      const stop=near||p.aside?yieldTo(p,at,near,dt,(u,v)=>pasilaFloor(u,v)!=='wall'&&levelOf(p,{u,v},now)>TOP-.01):false
      const up=p.climbs>=0?STAIRS[p.climbs]:undefined,rides=!!up&&at.v>up.foot&&at.v<up.head
      const held=!!up&&at.v>up.doors-4&&at.v<up.head&&people.some(q=>{
        if(q===p||q.climbs!==p.climbs||q.leg)return false
        const ahead=q.legs[0].at(q.along).v-at.v
        return ahead<APART&&(ahead>0||ahead===0&&q.id<p.id)
      })
      p.moving=!stop&&!held&&!rides
      if(rides){
        // Nobody steps off a moving stair, so it carries them whatever is ahead.
        p.along=Math.min(path.length,p.along+BELT*dt)
      }else if(!stop&&!held)p.along=Math.min(path.length,p.along+p.speed*dt)
      p.yaw=towards(p.yaw,path.at(p.along).yaw,Math.min(1,dt*7))
      // Out on the street, nobody walks on where nobody looks.
      if(at.v> -57&&path.at(path.length).v> -57&&hidden(at,now))return false
      if(p.along<path.length)return true
      p.until=rest==='board'||rest==='window'?8+random(p.id+13)*20:rest==='queue'?9+random(p.id+14)*12:0
      if(rest==='queue')join(p)
      p.face=rest==='board'?Math.atan2(at.u-24.2,at.v+100.6):rest==='queue'?0:rest==='window'?p.face:p.yaw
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
        const end=path.at(p.along),y=levelOf(p,end,now)
        if(hidden({...end,h:y},now))return false
        if(end.v>GLASS-10&&!p.south||(p.until-=dt)>0)return true
        p.until=2
        const {x,z}=now.world(end.u,end.v)
        return !now.join?.(p.id,x,z,p.south?y:LOW)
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
        start(random(id+35)<.2?strolling(id):random(id+21)<.6?leaving(id):arriving(pick(id),id),now)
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

    function show(id:number,u:number,v:number,yaw:number,speed:number,looking=false,sits=false,h?:number){
      const y=h??height(u,v,now),d=(eye.u-u)**2+(eye.v-v)**2
      // Floors hide each other, except along the stairs, and so do the walls between the hall and the deck.
      if(walled({u,v},eye)||d>120**2||eye.y<28&&y>TOP-.01||eye.y>29&&y<LOW+.01&&Math.hypot(eye.u-u,eye.v-v)>30||!now.seen(u,v,y))return
      const {x,z}=now.world(u,v)
      if(y<LOW+.01&&speed&&STAIRS.some(s=>Math.abs(u-s.u)<s.half+.6&&Math.abs(v-s.doors)<3))now.approach?.(x,z,y)
      now.out.push({id,x,y,z,lamps:.5,yaw:yaw+now.yaw,speed,d,pose:sits?'sit':speed?'walk':'wait',...(looking?{look:[0,.32] as const}:{})})
    }
    for(const p of people){
      if(p.slot>=0&&p.leg===0&&p.along>=p.legs[0].length){
        const {u,v}=slot(p.slot)
        show(p.id,u,v,p.yaw,p.moving?.9:0)
        continue
      }
      const at=p.legs[p.leg].at(p.along),cos=Math.cos(at.yaw),sin=Math.sin(at.yaw)
      show(p.id,at.u+cos*p.aside,at.v-sin*p.aside,p.yaw,p.moving?p.speed:0,p.looking,false,levelOf(p,at,now))
    }
    for(const p of staying){
      if(p.here!==p.rank<level&&(reset||hidden(p,now)))p.here=!p.here
      if(p.here)show(p.id,p.u,p.v,p.yaw,0,false,p.sits,p.h)
    }
    // Somebody sells the coffee, and somebody stands in every shop.
    if(serves){
      pasilaKiosks.forEach(([u,v],i)=>show(13_799_999-i,u,v+1.3,Math.PI,0))
      STAFF.forEach(({at:[u,v],yaw},i)=>show(13_799_400+i,u,v,yaw,0))
    }
  }
  return {update,people}
}
