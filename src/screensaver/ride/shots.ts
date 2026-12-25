import {clamp,mix,smooth} from '../../core/route.js'

/** Chooses what the camera of the ride looks at next. Plain numbers only, so that a test can build its own street. */
export interface Place {x:number;y:number;z:number}
export interface Heading extends Place {tx:number;tz:number}
export interface Footing {
  y:number
  /** The ground has not loaded. */
  missing:boolean
  water:boolean
  /** Cars or trams use it. */
  traffic:boolean
  blocked:boolean
  /** Something to walk or drive on hangs above, such as a bridge, or a hill over a tunnel. */
  covered:boolean
}
/** The street around the vehicle. */
export interface Scenery {
  /** The place `s` metres along the line, and so far to the right of it. */
  at(s:number,lateral?:number):Heading
  /** Where along the line the vehicle will be at this time. */
  along(time:number):number
  /** Half the length of the vehicle. */
  readonly half:number
  /** Width of the picture for its height. */
  readonly aspect:number
  readonly stops:readonly number[]
  /** The long bridge that carries the line here. One with stays has cables beside the track. */
  bridge(s:number):'open'|'stayed'|undefined
  footing(p:Place):Footing
  /** Metres from a towards b before a wall or a roof. */
  reach(a:Place,b:Place):number
  /** Poles, trunks, crowns and parked cars that the line passes closer than `room`. */
  crossed(a:Place,b:Place,room:number):number
  /** Metres to the nearest track, whatever line it belongs to, or `most`. */
  rail(p:Place,most:number):number
  /** The same street at a later time, with the other trams where the timetable puts them. */
  later?(time:number):Scenery
  /** The roof of a house here, or -Infinity. */
  roof(x:number,z:number):number
}
export type Kind='cab'|'window'|'chase'|'beside'|'pass'|'behind'|'platform'|'above'|'crane'|'wide'
export const inside=(kind:Kind)=>kind==='cab'||kind==='window'
export interface View {eye:Place;aim:Place;fov:number}
export interface Shot {
  kind:Kind
  seconds:number
  /** The camera of a planned move, `t` seconds after the cut, with the vehicle at `s`. Without it the game's own camera films. */
  look?(t:number,s:number):View
  /** The side of the window, 1 for the right. */
  side?:1|-1
  score:number
}
export type Random=()=>number

const STEP=.5
const away=(a:Place,b:Place)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const up=(p:Place,y:number):Place=>({x:p.x,y:p.y+y,z:p.z})
const between=(a:Place,b:Place,t:number):Place=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)})

/** How near the lens may come to anything solid. */
const ROOM=.9
/** Metres before the lens that stay free. */
const NEAR=6.5
const ways=[0,1,2,3,4,5,6,7].map(i=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)] as const)
/** Why a camera cannot stand here, or nothing. */
export function trouble(set:Scenery,eye:Place):string|undefined{
  const ground=set.footing(eye)
  if(ground.missing)return 'not loaded'
  if(ground.covered)return 'under a roof'
  if(eye.y<ground.y+(ground.water?1.6:.55))return 'in the ground'
  if(set.roof(eye.x,eye.z)+ROOM>eye.y)return 'in a house'
  if(eye.y<ground.y+3.2&&ground.blocked&&!ground.water)return 'in a wall'
  // Cars pass below a camera at window height.
  if(eye.y<ground.y+2.2&&ground.traffic)return 'on the road'
  if(set.rail(eye,2.9)<2.9&&eye.y<ground.y+7)return 'on a track'
  for(const [x,z] of ways)if(set.reach(eye,{x:eye.x+x*ROOM*1.6,y:eye.y,z:eye.z+z*ROOM*1.6})<ROOM)return 'at a wall'
  if(set.crossed(eye,eye,ROOM))return 'in a tree'
}

/** How much of the vehicle this camera sees: 0 when it is hidden, 1 when nothing stands before it. */
export function seen(set:Scenery,eye:Place,s:number){
  let parts=0
  for(const lead of [-.8,-.3,.3,.8]){
    const p=up(set.at(s+lead*set.half),2.1),long=away(eye,p)
    if(set.footing(p).covered)continue
    if(set.reach(eye,p)<long-1.4)continue
    // A hill or a bridge in between.
    let hidden=false
    for(let d=6;d<long-6&&!hidden;d+=Math.max(6,long/14)){
      const q=between(eye,p,d/long),at=set.footing(q)
      hidden=!at.missing&&(at.y>q.y||at.covered)
    }
    if(hidden)continue
    // One pole does no harm. A row of trees does.
    parts+=.25*clamp(1.35-.35*set.crossed(eye,p,.15),0,1)
  }
  return parts
}

/** How much a view shows beyond the vehicle: far sight is better than a wall right behind it. */
function depth(set:Scenery,{eye,aim}:View){
  const dx=aim.x-eye.x,dz=aim.z-eye.z,l=Math.hypot(dx,dz)||1
  let sum=0
  for(const turn of [-.42,-.2,0,.2,.42]){
    const c=Math.cos(turn),s=Math.sin(turn),x=(dx*c-dz*s)/l,z=(dx*s+dz*c)/l
    const free=set.reach(eye,{x:eye.x+x*140,y:eye.y+1,z:eye.z+z*140})
    // A wall this near fills a side of the picture.
    if(free<5)return 0
    sum+=clamp(free/140,0,1)/5
  }
  return sum
}

/** The middle half of the picture is free of poles, crowns and houses right before the lens. A soft crown at the edge does no harm. */
export function cluttered(set:Scenery,{eye,aim}:View){
  const dx=aim.x-eye.x,dy=aim.y-eye.y,dz=aim.z-eye.z,l=Math.hypot(dx,dz)||1
  let houses=0
  for(const turn of [-.34,-.17,0,.17,.34]){
    const c=Math.cos(turn),s=Math.sin(turn),x=(dx*c-dz*s)/l,z=(dx*s+dz*c)/l
    for(const slope of [dy/l-.2,dy/l,dy/l+.28]){
      const p={x:eye.x+x*NEAR,y:eye.y+slope*NEAR,z:eye.z+z*NEAR}
      if(set.crossed(eye,p,.2)||set.reach(eye,p)<away(eye,p)-1e-3)return true
    }
    // The street between the lens and the vehicle, which fills the lower half.
    const foot={x:eye.x+x*l*.5,y:aim.y-1,z:eye.z+z*l*.5}
    if(eye.y-aim.y>5&&set.reach(eye,foot)<away(eye,foot)*.92)houses++
  }
  return houses>1
}

/** A tree or another wide thing stands before the vehicle in the middle of the picture. A pole does not. */
export function screened(set:Scenery,{eye,aim}:View){
  const dx=aim.x-eye.x,dz=aim.z-eye.z,l=Math.hypot(dx,dz),k=Math.min(1,Math.max(0,l-4)/l,26/l)
  let rays=0
  for(const turn of [-.12,-.06,0,.06,.12]){
    const c=Math.cos(turn)*k,s=Math.sin(turn)*k
    if(set.crossed(eye,{x:eye.x+dx*c-dz*s,y:mix(eye.y,aim.y,k),z:eye.z+dx*s+dz*c},.05))rays++
  }
  return rays>3
}

/** The height of the picture in degrees. An upright phone shows less to each side, so it sees more of the height. */
export const height=(fov:number,aspect:number)=>aspect<1?fov*1.35:fov
/** The share of the picture's width that the vehicle fills. */
export function share(set:Scenery,{eye,aim,fov}:View,s:number){
  const wide=Math.atan(Math.tan(height(fov,set.aspect)*Math.PI/360)*set.aspect),to=Math.atan2(aim.x-eye.x,aim.z-eye.z)
  let lo=wide,hi=-wide
  for(const lead of [-set.half,0,set.half])for(const side of [-1.25,1.25]){
    const p=set.at(s+lead,side),turn=Math.atan2(p.x-eye.x,p.z-eye.z)-to
    const angle=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-wide,wide)
    lo=Math.min(lo,angle)
    hi=Math.max(hi,angle)
  }
  return {fills:Math.max(0,hi-lo)/(2*wide),
    /** The front or the back is in the picture, so that it is a vehicle and not a wall. */
    ends:lo>-wide*.93||hi<wide*.93}
}

/** What a view is worth now, or 0 for a picture nobody should see. */
export function worth(set:Scenery,view:View,s:number,near=true){
  if(trouble(set,view.eye))return 0
  const far=away(view.eye,set.at(s))
  if(far<4.2||far>(near?95:260))return 0
  return seen(set,view.eye,s)
}

type Look=NonNullable<Shot['look']>
interface Idea {kind:Kind;seconds:number;look:Look;bonus:number}

/** Follow every frame of a shot in advance. Yields between samples, so that the planning never costs a frame. */
export function *rate(set:Scenery,{kind,seconds,look,bonus}:Idea,start:number):Generator<void,number>{
  let sum=0,open=0,hidden=0,size=0,largest=0,walls=0,n=0,last:Place|undefined
  for(let t=0;t<=seconds+1e-6;t+=STEP){
    const s=set.along(start+t),view=look(t,s),value=worth(set.later?.(start+t)??set,view,s,kind!=='wide')
    // The first picture must show what the shot is about, and so must nearly all of the others.
    if(!value&&trouble(set,view.eye)||t<STEP&&value<.5)return 0
    if(last&&away(last,view.eye)>.05&&(set.crossed(last,view.eye,.5)||set.reach(last,view.eye)<away(last,view.eye)-1e-3))return 0
    hidden=value<.5||screened(set,view)?hidden+1:0
    if(hidden>1)return 0
    if(cluttered(set,view))return 0
    const {fills,ends}=share(set,view,s)
    size+=fills
    largest=Math.max(largest,fills)
    if(!ends)walls++
    last=view.eye
    sum+=value
    open+=depth(set,view)
    n++
    yield
  }
  open/=n
  // The vehicle is what the picture is about. Only a wide view over water may keep it small.
  const fit=clamp((size/n+largest)/2/.36,kind==='wide'&&bonus>1?.8:0,1)
  // A tram that passes may fill the picture for a moment.
  if(walls>n*(kind==='beside'?.45:.75))return 0
  return open<.12?0:(sum/n*.6+open*.55)*bonus*fit
}

/** Moves that suit the place, best guesses first. */
function *ideas(set:Scenery,kind:Kind,start:number,random:Random):Generator<Idea>{
  const s0=set.along(start),first=random()<.5?1:-1
  const level=(p:Place,y:number)=>up({...p,y:set.footing(up(p,1)).y},y)
  const aimAt=(s:number,ahead:number,y:number)=>up(set.at(s+ahead),y)
  if(kind==='pass'){
    for(const seconds of [8,10,7])for(const side of [first,-first])for(const lateral of [6.5,9,4.6,12]){
      // The vehicle comes up to the camera and leaves it behind.
      const travel=set.along(start+seconds)-s0
      if(travel<set.half*2+12)break
      const at=s0+Math.min(62,travel*.62),base=level(set.at(at,side*lateral),1.05+random()*.5)
      const slide=set.at(at)
      yield {kind,seconds,bonus:1.12,look:(t,s)=>{
        const past=s-at,near=clamp(1-Math.abs(past)/60,0,1),push=(t/seconds-.5)*1.4
        return {eye:{x:base.x+slide.tx*push,y:base.y,z:base.z+slide.tz*push},
          // First its face, then its side, then its tail, so that the turn stays slow.
          aim:aimAt(s,-clamp(past,-set.half,set.half)*.85,1.9),fov:mix(34,58,smooth(near))}
      }}
    }
  }else if(kind==='behind'){
    // Between trunks and people, from the other side of the street.
    for(const seconds of [8,7])for(const side of [first,-first])for(const lateral of [17,21,14,25]){
      const travel=set.along(start+seconds)-s0
      if(travel<set.half+10)break
      const at=s0+travel*.5,eye=level(set.at(at+4,side*lateral),1.6)
      const between=[-12,0,12].reduce((n,d)=>n+set.crossed(eye,up(set.at(at+d),2),.1),0)
      if(between<1||between>8)continue
      yield {kind,seconds,bonus:1.1,look:(t,s)=>({eye,aim:aimAt(mix(at,s,.75),0,2.1),fov:40})}
    }
  }else if(kind==='platform'){
    for(const stop of set.stops){
      if(stop<s0+12||stop>s0+75)continue
      const seconds=11
      for(const side of [first,-first])for(const [ahead,lateral] of [[5,3.3],[9,3.8],[-4,3.2],[3,4.6]]){
        const lead=stop+set.half+ahead,eye=level(set.at(lead,side*lateral),1.62)
        // Its face as it comes, then along its side when it stands here.
        yield {kind,seconds,bonus:1.2,look:(t,s)=>({eye,aim:up(set.at(Math.min(s+set.half*.8,lead-7)),1.8),fov:46})}
      }
    }
  }else if(kind==='beside'){
    const seconds=10+Math.round(random()*3)
    if(set.along(start+seconds)-s0<35)return
    // At window height, a little ahead or behind, and slowly along it.
    for(const lateral of set.aspect<1?[12,16,9.5,20]:[8,10,6.8,12.5])for(const side of [first,-first])for(const lead of [1.15,-1.05]){
      // Better over a pavement or a park than between the cars.
      const road=[0,.5,1].some(k=>set.footing(set.at(mix(s0,set.along(start+seconds),k)+lead*set.half,side*lateral)).traffic)
      yield {kind,seconds,bonus:road?.85:1.15,look:(t,s)=>{
        const p=set.at(s+lead*set.half+mix(-2.5,2.5,smooth(t/seconds)),side*lateral)
        return {eye:up(p,road?3.3:2.6),aim:aimAt(s,lead*set.half*(set.aspect<1?.8:.3),1.9),fov:50}
      }}
    }
  }else if(kind==='above'){
    // Cables leave no room for a camera beside the track.
    if([0,4,8,12].some(t=>set.bridge(set.along(start+t))==='stayed'))return
    for(const side of [first,-first])for(const [back,high,aside] of [[17,7,7],[14,9.5,4.5],[21,9,9],[-19,8,8]]){
      const seconds=11+Math.round(random()*3),level0=set.at(s0).y
      const rise=random()<.5?1:-1,waits=set.along(start+seconds)-s0<12
      yield {kind,seconds,bonus:waits?.7:1,look:(t,s)=>{
        const k=smooth(t/seconds),p=set.at(s-back-Math.sign(back)*set.half*.35,side*mix(aside,aside*.35,k)),own=set.at(s)
        return {eye:{...p,y:mix(level0,own.y,.8)+high+rise*mix(-1.6,1.6,k)},aim:aimAt(s,Math.sign(back)*7,1.5),fov:46}
      }}
    }
  }else if(kind==='crane'){
    for(const stop of set.stops){
      if(stop<s0-4||stop>s0+60)continue
      const seconds=12
      // It must stand here for a part of the shot.
      if(Math.abs(set.along(start+seconds)-stop)>45&&Math.abs(set.along(start+seconds/2)-stop)>6)continue
      for(const side of [first,-first])for(const [ahead,lateral] of [[17,6.5],[21,9],[-15,8],[9,11],[24,5]]){
        const foot=level(set.at(stop+ahead,side*lateral),1.6),{tx,tz}=set.at(stop)
        yield {kind,seconds,bonus:1.15,look:(t,s)=>{
          const k=smooth(t/seconds)
          return {eye:{x:foot.x+tx*k*3,y:foot.y+k*3.6,z:foot.z+tz*k*3},aim:aimAt(s,Math.sign(ahead)*3,mix(2,1.2,k)),fov:50}
        }}
      }
    }
  }else if(kind==='wide'){
    // A tram that waits is no wide view.
    if(set.along(start+13)-s0<25)return
    const middle=set.along(start+6),bridge=!!set.bridge(middle)
    for(const side of [first,-first])for(const [lateral,high,ahead] of bridge?[[48,7,26],[75,14,30],[36,4.5,20]]:[[26,6,12],[34,11,18],[22,9,-10]]){
      const seconds=13,eye=set.at(middle+ahead,side*lateral),{tx,tz,y}=set.at(middle),drift=random()<.5?9:-9
      yield {kind,seconds,bonus:bridge?1.45:.95,look:(t,s)=>{
        const k=t/seconds-.5
        return {eye:{x:eye.x+tx*k*drift,y:y+high+k*3,z:eye.z+tz*k*drift},aim:aimAt(s,4,2),fov:bridge?36:44}
      }}
    }
  }
}

/** The game's own cameras keep clear of walls by themselves. What they show can still be dull. */
function *own(set:Scenery,kind:'cab'|'window'|'chase',start:number,random:Random):Generator<void,Shot|undefined>{
  const seconds=9+Math.round(random()*4),from=set.along(start),travel=set.along(start+seconds)-from
  let covered=0,n=0
  const open={'1':0,'-1':0},wall={'1':0,'-1':0},until={'1':seconds,'-1':seconds}
  for(let t=0;t<=seconds;t+=1){
    const s=set.along(start+t),p=up(set.at(s),2.4)
    if(set.footing(p).covered)covered++
    for(const side of [1,-1] as const){
      const free=set.reach(up(set.at(s+2,side*1.7),2.2),up(set.at(s+18,side*70),2.8))
      open[side]+=clamp((free-5)/50,0,1)
      // Two seconds of a wall right outside are enough.
      wall[side]=free<12?wall[side]+1:0
      // Nor does a shot begin with one.
      if(t<2&&free<12)until[side]=0
      if(wall[side]===2)until[side]=Math.min(until[side],t)
    }
    n++
    yield
  }
  if(kind==='window'){
    // The better side, unless a wall runs along it.
    const value=(side:1|-1)=>until[side]<5?0:open[side]/n*(until[side]<seconds?.8:1)
    const side=value(1)>=value(-1)?1:-1,view=value(side)
    if(covered||view<.25||travel<25)return
    return {kind,seconds:until[side],side,score:.5+view*.65}
  }
  if(kind==='cab')return {kind,seconds,score:covered>n/2?.55:travel<30?.3:.85}
  if(covered)return
  const width=(open[1]+open[-1])/n/2
  return {kind,seconds,score:(travel<15?.3:.45)+width*.3}
}

/** The cab comes at most once a minute, which is about six shots. */
export const cabWasLately=(past:readonly Kind[])=>past.slice(-6).includes('cab')
/** When the street offers nothing: the cab, or the camera behind the vehicle when the cab was there lately.
 * A window could face a wall. */
export const spare=(set:Scenery,time:number,past:readonly Kind[]):Kind=>
  cabWasLately(past)&&past.at(-1)!=='chase'&&!set.footing(up(set.at(set.along(time)),2.4)).covered?'chase':'cab'
/** Mostly from outside, and never the same picture twice in a row. */
/** Pictures that show the place, for the beginning of a ride. */
const openings=new Set<Kind>(['platform','pass','wide','crane','behind','above'])
export function order(past:readonly Kind[],random:Random,opening=!past.length):Kind[]{
  const all:Kind[]=['pass','beside','platform','behind','window','crane','cab','wide','above','chase']
  const weight:Record<Kind,number>={pass:1.25,beside:1.2,platform:1.25,behind:1.1,window:1.1,crane:1,cab:.95,wide:.9,above:.75,chase:.3}
  const last=past.at(-1)
  // Far pictures are rare: at most one in five from above, and one in five over the street.
  const rare=(kind:Kind)=>(kind==='above'||kind==='wide')&&past.slice(-4).includes(kind)
  const fits=(kind:Kind)=>opening?openings.has(kind):!(kind==='cab'&&cabWasLately(past))
  return all.filter(kind=>kind!==last&&!rare(kind)&&fits(kind)).map(kind=>{
    const ago=[...past].reverse().indexOf(kind)
    let w=weight[kind]*(ago<0?1:ago<2?.35:.75)
    // After a view from inside, step out. After two from outside, get in.
    if(last&&inside(last)&&inside(kind))w*=.3
    if(past.length>1&&past.slice(-2).every(k=>!inside(k))&&inside(kind))w*=1.7
    return {kind,w:w*(.7+random()*.6)}
  }).sort((a,b)=>b.w-a.w).map(({kind})=>kind)
}

/** Good enough to stop looking for something better. */
const GOOD=.72
/** Find the next shot from `start` on. It always finds one: the cab is there even in a tunnel. */
export function *plan(set:Scenery,start:number,past:readonly Kind[],random:Random,opening=!past.length):Generator<void,Shot>{
  const shot=yield* search(set,start,past,random,opening)
  return {...shot,seconds:ending(set,start,shot.seconds)}
}
/** Seconds that a film leaves out, because the vehicle stands still from here on. */
export function pause(set:Scenery,time:number){
  const s=set.along(time)
  for(let t=1;t<=90;t+=.5)if(set.along(time+t)-s>.5)return t>4?t-2:0
  return 0
}
/** A shot ends soon after its vehicle has stopped. */
function ending(set:Scenery,start:number,seconds:number){
  let stood=0
  for(let t=0;t<seconds;t+=.5){
    stood=set.along(start+t+.5)-set.along(start+t)<.05?stood+.5:0
    if(stood>=3.5)return Math.max(5,t)
  }
  return seconds
}
function *search(set:Scenery,start:number,past:readonly Kind[],random:Random,opening:boolean):Generator<void,Shot>{
  let best:Shot={kind:spare(set,start,past),seconds:7,score:.35}
  for(const [n,kind] of order(past,random,opening).entries()){
    // Later choices must be better to win, so that the order keeps its say.
    const late=1-.05*n
    if(kind==='cab'||kind==='window'||kind==='chase'){
      const shot=yield* own(set,kind,start,random)
      if(shot&&shot.score*late>best.score)best={...shot,score:shot.score*late}
    }else for(const idea of ideas(set,kind,start,random)){
      const score=(yield* rate(set,idea,start))*late
      if(score>best.score)best={kind,seconds:idea.seconds,look:idea.look,score}
      if(score>GOOD)break
      yield
    }
    if(best.score>GOOD)return best
  }
  return best
}

/** Seconds that a shot lasts at least, unless its picture is blocked. */
const LEAST=4
/** Gives a shot up when the street turns out other than planned: a tram stops in front, or the vehicle waits out of sight. */
export function createWatch(){
  let bad=0,since=0,age=0
  return {
    reset(){bad=0;since=0;age=0},
    /** True when it is time to cut. `value` is what the picture is worth. */
    poor(value:number,seconds:number){
      since+=seconds
      age+=seconds
      if(since<.25)return false
      bad=value<(age<LEAST?.15:.4)?bad+since:0
      since=0
      return bad>1.2
    },
  }
}
