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
  /** The roof of a house here, or -Infinity. */
  roof(x:number,z:number):number
}
export type Kind='cab'|'window'|'chase'|'beside'|'pass'|'above'|'crane'|'wide'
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
const ways=[0,1,2,3,4,5,6,7].map(i=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)] as const)
/** Why a camera cannot stand here, or nothing. */
export function trouble(set:Scenery,eye:Place):string|undefined{
  const ground=set.footing(eye)
  if(ground.missing)return 'not loaded'
  if(ground.covered)return 'under a roof'
  if(eye.y<ground.y+(ground.water?1.6:.55))return 'in the ground'
  if(set.roof(eye.x,eye.z)+ROOM>eye.y)return 'in a house'
  if(eye.y<ground.y+3.2){
    if(ground.blocked&&!ground.water)return 'in a wall'
    if(ground.traffic)return 'on the road'
  }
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

/** A pole, a crown or a house right before the lens takes the picture over, even when the vehicle can be seen past it. */
export function cluttered(set:Scenery,{eye,aim}:View){
  const dx=aim.x-eye.x,dy=aim.y-eye.y,dz=aim.z-eye.z,l=Math.hypot(dx,dz)||1
  let houses=0
  for(const turn of [-.36,-.18,0,.18,.36]){
    const c=Math.cos(turn),s=Math.sin(turn),x=(dx*c-dz*s)/l,z=(dx*s+dz*c)/l
    for(const slope of [dy/l,dy/l+.3])if(set.crossed(eye,{x:eye.x+x*9,y:eye.y+slope*9,z:eye.z+z*9},.2))return true
    // The street between the lens and the vehicle, which fills the lower half.
    const foot={x:eye.x+x*l*.5,y:aim.y-1,z:eye.z+z*l*.5}
    if(eye.y-aim.y>5&&set.reach(eye,foot)<away(eye,foot)*.92)houses++
  }
  return houses>1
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
  let sum=0,open=0,hidden=0,crowded=0,n=0,last:Place|undefined
  for(let t=0;t<=seconds+1e-6;t+=STEP){
    const s=set.along(start+t),view=look(t,s),value=worth(set,view,s,kind!=='wide')
    // The first picture must show what the shot is about, and so must nearly all of the others.
    if(!value&&trouble(set,view.eye)||t<STEP&&value<.5)return 0
    if(last&&away(last,view.eye)>.05&&(set.crossed(last,view.eye,.5)||set.reach(last,view.eye)<away(last,view.eye)-1e-3))return 0
    hidden=value<.5?hidden+1:0
    if(hidden>1)return 0
    // A camera that moves may pass one pole.
    if(cluttered(set,view)&&++crowded>1)return 0
    last=view.eye
    sum+=value
    open+=depth(set,view)
    n++
    yield
  }
  open/=n
  return open<.12?0:(sum/n*.6+open*.7)*bonus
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
  }else if(kind==='above'){
    // Cables leave no room for a camera beside the track.
    if([0,4,8,12].some(t=>set.bridge(set.along(start+t))==='stayed'))return
    for(const side of [first,-first])for(const [back,high,aside] of [[30,13,9],[24,17,4],[36,20,14],[-34,15,10]]){
      const seconds=11+Math.round(random()*3),level0=set.at(s0).y
      const rise=random()<.5?1:-1,waits=set.along(start+seconds)-s0<12
      yield {kind,seconds,bonus:waits?.7:1,look:(t,s)=>{
        const k=smooth(t/seconds),p=set.at(s-back-Math.sign(back)*set.half*.5,side*mix(aside,aside*.35,k)),own=set.at(s)
        return {eye:{...p,y:mix(level0,own.y,.8)+high+rise*mix(-2.5,2.5,k)},aim:aimAt(s,Math.sign(back)*7,1.5),fov:46}
      }}
    }
  }else if(kind==='crane'){
    for(const stop of set.stops){
      if(stop<s0-4||stop>s0+90)continue
      const seconds=12
      // It must stand here for a part of the shot.
      if(Math.abs(set.along(start+seconds)-stop)>45&&Math.abs(set.along(start+seconds/2)-stop)>6)continue
      for(const side of [first,-first])for(const [ahead,lateral] of [[22,8],[26,12],[-20,9],[14,14],[30,6]]){
        const foot=level(set.at(stop+ahead,side*lateral),1.6),{tx,tz}=set.at(stop)
        yield {kind,seconds,bonus:1.15,look:(t,s)=>{
          const k=smooth(t/seconds)
          return {eye:{x:foot.x+tx*k*3,y:foot.y+k*6.2,z:foot.z+tz*k*3},aim:aimAt(s,Math.sign(ahead)*3,mix(2,1.2,k)),fov:50}
        }}
      }
    }
  }else if(kind==='wide'){
    // A tram that waits is no wide view.
    if(set.along(start+13)-s0<25)return
    const middle=set.along(start+6),bridge=!!set.bridge(middle)
    for(const side of [first,-first])for(const [lateral,high,ahead] of bridge?[[95,16,60],[140,34,40],[70,9,75]]:[[60,30,45],[85,42,30],[48,24,60]]){
      const seconds=13,eye=set.at(middle+ahead,side*lateral),{tx,tz,y}=set.at(middle),drift=random()<.5?9:-9
      yield {kind,seconds,bonus:bridge?1.5:.95,look:(t,s)=>{
        const k=t/seconds-.5
        return {eye:{x:eye.x+tx*k*drift,y:y+high+k*3,z:eye.z+tz*k*drift},aim:aimAt(s,4,2),fov:bridge?34:38}
      }}
    }
  }
}

/** The game's own cameras keep clear of walls by themselves. What they show can still be dull. */
function *own(set:Scenery,kind:'cab'|'window'|'chase'|'beside',start:number,random:Random):Generator<void,Shot|undefined>{
  const seconds=9+Math.round(random()*4),from=set.along(start),travel=set.along(start+seconds)-from
  let covered=0,n=0
  const open={'1':0,'-1':0}
  for(let t=0;t<=seconds;t+=1){
    const s=set.along(start+t),p=up(set.at(s),2.4)
    if(set.footing(p).covered)covered++
    for(const side of [1,-1] as const){
      const free=set.reach(up(set.at(s+2,side*1.7),2.2),up(set.at(s+18,side*70),2.8))
      open[side]+=clamp((free-5)/50,0,1)
    }
    n++
    yield
  }
  if(kind==='window'){
    // The better side, unless a wall runs along it.
    const side=open[1]>=open[-1]?1:-1,view=open[side]/n
    if(covered||view<.2||travel<25)return
    return {kind,seconds,side,score:.55+view*.6}
  }
  if(kind==='cab')return {kind,seconds,score:covered>n/2?.55:travel<30?.3:.85}
  if(covered)return
  const width=(open[1]+open[-1])/n/2
  if(kind==='beside'&&(open[1]/n<.12||travel<25))return
  return {kind,seconds,score:(travel<15?.35:.62)+width*.35}
}

/** Mostly from outside, and never the same picture twice in a row. */
export function order(past:readonly Kind[],random:Random):Kind[]{
  const all:Kind[]=['pass','above','crane','wide','cab','window','chase','beside']
  const weight:Record<Kind,number>={pass:1.25,above:1.1,crane:1.1,wide:1.05,cab:.95,window:.9,chase:.6,beside:.75}
  const last=past.at(-1)
  return all.filter(kind=>kind!==last).map(kind=>{
    const ago=[...past].reverse().indexOf(kind)
    let w=weight[kind]*(ago<0?1:ago<2?.35:.75)
    // After a view from inside, step out. After two from outside, get in.
    if(last&&inside(last)&&inside(kind))w*=.3
    if(past.length>1&&past.slice(-2).every(k=>!inside(k))&&inside(kind))w*=1.7
    if(!past.length&&inside(kind))w*=.4
    return {kind,w:w*(.7+random()*.6)}
  }).sort((a,b)=>b.w-a.w).map(({kind})=>kind)
}

/** Good enough to stop looking for something better. */
const GOOD=.72
/** Find the next shot from `start` on. It always finds one: the cab is there even in a tunnel. */
export function *plan(set:Scenery,start:number,past:readonly Kind[],random:Random):Generator<void,Shot>{
  // When the street offers nothing, the view from the cab goes on.
  let best:Shot={kind:'cab',seconds:7,score:.35}
  for(const [n,kind] of order(past,random).entries()){
    // Later choices must be better to win, so that the order keeps its say.
    const late=1-.05*n
    if(kind==='cab'||kind==='window'||kind==='chase'||kind==='beside'){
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

/** Gives a shot up when the street turns out other than planned: a tram stops in front, or the vehicle waits out of sight. */
export function createWatch(){
  let bad=0,since=0
  return {
    reset(){bad=0;since=0},
    /** True when it is time to cut. `value` is what the picture is worth. */
    poor(value:number,seconds:number){
      since+=seconds
      if(since<.25)return false
      bad=value<.4?bad+since:0
      since=0
      return bad>1.2
    },
  }
}
