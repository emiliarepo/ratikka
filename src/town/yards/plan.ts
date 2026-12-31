import {drift,random} from '../../core/random.js'
import {streetsOf} from '../streets/roads/record.js'
import {classifyDistrict,described} from '../buildings/residential/districts.js'
import type {Building,Tile} from '../ground/spatial.js'
import {ASPHALT,HARD,LAWN,SAND,SOFT,Survey,WALK,type Plot,type YardTile} from './survey.js'

import {sizes,type Thing} from './sizes.js'

type Prop=Tile['props'][number]
interface Room {wall?:number;rise?:number;road?:number;margin?:number;turn?:boolean}
const YARD=new Set([...HARD,...LAWN,3,14,15]),STAND=new Set([6,7,9,19]),COURT=new Set([...LAWN,6,9,14,15])
const homes=new Set(['apartment','modern','functional','timber','small'])

interface House {b:Building;ring:[number,number][];area:number;x:number;z:number;tx:number;tz:number;long:number;wide:number;floors:number;year:number;seed:number}
/** The longest wall gives the way a house runs. */
function houseOf(b:Building):House|undefined{
  const ring=b.rings[0]?.[0]
  if(!ring||b.landmark||typeof b.seed!=='number')return
  let area=0,best=0,tx=1,tz=0
  ring.forEach(([x,z],i)=>{
    const [u,v]=ring[(i+1)%ring.length],l=Math.hypot(u-x,v-z)
    area+=x*v-z*u
    if(l>best){best=l;tx=(u-x)/l;tz=(v-z)/l}
  })
  let l=Infinity,r=-Infinity,f=Infinity,k=-Infinity
  for(const [x,z] of ring){
    const u=x*tx+z*tz,v=z*tx-x*tz
    l=Math.min(l,u);r=Math.max(r,u);f=Math.min(f,v);k=Math.max(k,v)
  }
  const u=(l+r)/2,v=(f+k)/2
  const height=Number(b.top)-Number(b.base)
  return {b,ring,area:Math.abs(area/2),x:u*tx-v*tz,z:u*tz+v*tx,tx,tz,long:(r-l)/2,wide:(k-f)/2,
    floors:typeof b.floors==='number'&&b.floors||Math.max(1,Math.round(height/3)),year:typeof b.year==='number'?b.year:0,seed:b.seed}
}

/** Metres from a place to the walls of a house, as if it were a plain box. */
const beside=(h:House,x:number,z:number)=>Math.hypot(Math.max(0,Math.abs((x-h.x)*h.tx+(z-h.z)*h.tz)-h.long),Math.max(0,Math.abs((z-h.z)*h.tx-(x-h.x)*h.tz)-h.wide))
/** What belongs to the houses of a tile and is on no map. Everything follows from the plots themselves, as a gardener would lay them out. */
export function yards(tile:YardTile):Prop[]{
  if(classifyDistrict({x:tile.x+96,z:tile.z+96})==='central')return []
  const houses=tile.buildings.map(houseOf).filter(h=>h!==undefined)
  if(!houses.length)return []
  const s=new Survey(tile),out:Prop[]=[]
  const add:Add=(kind,x,z,yaw,size=1,seed=Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663))=>{out.push([kind,x,s.height(x,z),z,yaw,size,`${kind} ${seed>>>0} ${Math.round(x*10)} ${Math.round(z*10)}`])}
  /** Set a thing down if there is room for it. */
  function put(kind:Thing,x:number,z:number,tx:number,tz:number,on:ReadonlySet<number>=COURT,o?:Room){
    const [long,wide]=sizes[kind],plot={x,z,tx,tz,long,wide}
    if(!s.fits(plot,on,o))return false
    // On paving somebody has to get past, on wheels too.
    if(HARD.has(s.ground(x,z))&&kind!=='shed'&&!s.fits({...plot,long:long+1.5,wide:wide+1.5},YARD,{...o,wall:Math.min(o?.wall??2.3,1),rise:1}))return false
    s.stamp(plot,o?.margin??.4)
    // The front of a shed looks at the drive, and that of anything else at the open yard.
    const open=(way:number)=>kind==='shed'?-s.to(s.drive,x-tz*way*(wide+2),z+tx*way*(wide+2)):s.to(s.house,x-tz*way*(wide+2),z+tx*way*(wide+2)),turn=open(-1)>open(1)?-1:1
    add(kind,x,z,Math.atan2(tz*turn,tx*turn))
    // Nothing grows where feet brake a swing.
    if(kind==='swing')for(const d of [-.8,.8])add('trod',x+tx*d,z+tz*d,Math.atan2(tz,tx),.62)
    return true
  }
  /** The best of many places in the yard of a house, by what it costs. */
  function seek(h:House,kind:Thing,side:number,from:number,to:number,on:ReadonlySet<number>,cost:(x:number,z:number,u:number,v:number)=>number,o?:Room,shared=h.floors>=3){
    const spots:[number,number,number][]=[]
    for(let v=from;v<=to;v+=1)for(let u=-h.long-4;u<=h.long+4;u+=1.5){
      const d=side*(h.wide+v),x=h.x+h.tx*u-h.tz*d,z=h.z+h.tz*u+h.tx*d
      if(!on.has(s.about(x,z))||!s.free(x,z))continue
      const c=cost(x,z,u,v)
      if(c===Infinity)continue
      const foot=Math.max(-h.long,Math.min(h.long,u)),e=side*h.wide
      if(s.same(h.x+h.tx*foot-h.tz*e,h.z+h.tz*foot+h.tx*e,x,z,shared))spots.push([c,x,z])
    }
    spots.sort((a,b)=>a[0]-b[0])
    for(const [,x,z] of spots.slice(0,60)){
      if(put(kind,x,z,h.tx,h.tz,on,o))return {x,z}
      if(o?.turn&&put(kind,x,z,-h.tz,h.tx,on,o))return {x,z}
    }
  }
  /** The side of a house that looks away from the street. */
  const quiet=(h:House)=>{
    let score=0
    for(const side of [-1,1])for(let u=-h.long;u<=h.long;u+=4)for(const v of [6,12]){
      const d=side*(h.wide+v),x=h.x+h.tx*u-h.tz*d,z=h.z+h.tz*u+h.tx*d
      if(s.inside(x,z,0))score+=side*(Math.min(20,s.to(s.lane,x,z))+(SOFT.has(s.ground(x,z))?4:0)-(s.to(s.house,x,z)<3?6:0))
    }
    return score<0?-1:1
  }

  const huts=houses.filter(h=>h.area<=55)
  /** Metres from a garden to where that of the neighbours begins, or a way. */
  const rim=(h:House,x:number,z:number)=>{
    let d=Math.min(s.to(s.walk,x,z),s.to(s.drive,x,z),s.to(s.lane,x,z))
    const own=beside(h,x,z)
    for(const n of houses)if(n!==h&&n.area>55&&Math.abs(n.x-x)+Math.abs(n.z-z)<70)d=Math.min(d,(beside(n,x,z)-own)/2)
    return d
  }
  carParks(tile,s,houses,out,add)
  kerbside(tile,s,houses,add)
  const sheds:{x:number;z:number}[]=[],pits:{x:number;z:number}[]=[]
  const apart=(list:readonly {x:number;z:number}[],h:House,far:number)=>!list.some(p=>Math.hypot(p.x-h.x,p.z-h.z)<h.long+far)
  for(const h of houses){
    const rand=random(h.seed),kind=String(h.b.kind)
    if(!homes.has(kind)&&kind!=='works'&&kind!=='office')continue
    const side=quiet(h)
    if(kind==='works'||kind==='office'){
      if(rand()<.6)seek(h,'skip',side,1.6,9,new Set([7,6,9]),(x,z,u,v)=>v+Math.abs(Math.abs(u)-h.long)*.2,{wall:1.3})
      for(let i=0;i<1+rand()*4;i++){const at=rand()*2-1;seek(h,'pallets',side,1,7,new Set([7,6,9]),(x,z,u,v)=>v+Math.abs(u-at*h.long)*.4,{wall:.9,margin:.05})}
      continue
    }
    if(h.floors>=3&&h.area>140)court(h,side,rand)
    else if(h.area>55&&h.area<420)garden(h,side,rand)
  }

  /** The yard that a block shares. */
  function court(h:House,side:number,rand:()=>number){
    const flats=h.area*h.floors/75
    if(apart(sheds,h,18)){
      // The lorry has to reach the bins, and nobody wants them below the window.
      const at=seek(h,'shed',side,4,24,YARD,(x,z,u,v)=>{
        const drive=s.to(s.drive,x,z)
        return drive>7?Infinity:Math.abs(drive-2)*1.5+Math.abs(v-9)*.4+(h.long-Math.min(h.long,Math.abs(u)))*.25
      },{wall:3.2,road:4,turn:true})
      if(at)sheds.push(at)
    }
    // Bicycles stand by the way to the doors, in one row.
    const door=(rand()*2-1)*h.long*.7
    for(let i=0,row=Math.min(5,2+Math.floor(flats/14));i<row;i++){
      for(const v of [3.4,4.4,5.6,7]){
        const u=door+(i-row/2)*2.35,d=side*(h.wide+v),x=h.x+h.tx*u-h.tz*d,z=h.z+h.tz*u+h.tx*d,plot={x,z,tx:h.tx,tz:h.tz,long:.95,wide:.95}
        if(!s.fits(plot,COURT,{road:4.5}))continue
        s.stamp(plot,.1)
        add('rack',x,z,Math.atan2(h.tz,h.tx))
        break
      }
    }
    tread(h,side,door,rand)
    const from=(x:number,z:number)=>Math.min(8,Math.abs(s.to(s.walk,x,z)-1.6))
    if(flats>8)seek(h,'beater',side,6,24,LAWN,(x,z,u,v)=>from(x,z)*2+Math.abs(v-11)*.3,{turn:rand()<.4})
    if(rand()<.55)seek(h,'drier',side,7,24,LAWN,(x,z,u,v)=>from(x,z)+Math.abs(v-13)*.3+Math.abs(u-door)*.1)
    // Children play where the map has sand, or on the widest lawn.
    if(flats>10&&apart(pits,h,16)){
      const pit=seek(h,'sandpit',side,7,30,new Set([SAND,...LAWN]),(x,z,u,v)=>(s.ground(x,z)===SAND?-20:0)+from(x,z)+Math.abs(v-15)*.4)
      if(pit){
        pits.push(pit)
        const close=(x:number,z:number)=>Math.abs(Math.hypot(x-pit.x,z-pit.z)-5)
        seek(h,'swing',side,6,34,new Set([SAND,...LAWN]),close,{turn:true})
        seek(h,'rocker',side,6,34,new Set([SAND,...LAWN]),(x,z)=>close(x,z)+1)
        bench(pit.x,pit.z,h)
      }
    }
    for(let i=0;i<2;i++)if(rand()<.7)seek(h,'vent',i?side:-side,2.6,14,SOFT,(x,z,u,v)=>v+Math.abs(u-h.long*(rand()-.5)))
  }
  /** People take the short way over the lawn, year after year, until nothing grows there. */
  function tread(h:House,side:number,door:number,rand:()=>number){
    let best:readonly number[]|undefined,most=0
    for(let i=0;i<50;i++){
      const u=door+(rand()-.5)*h.long,v=side*(h.wide+2.4+rand()*4),a=rand()*Math.PI*2,l=8+rand()*18
      const x=h.x+h.tx*u-h.tz*v,z=h.z+h.tz*u+h.tx*v,X=x+Math.cos(a)*l,Z=z+Math.sin(a)*l
      if(!s.inside(X,Z)||!s.inside(x,z)||!WALK.has(s.about(x,z))||!WALK.has(s.about(X,Z)))continue
      let lawn=0,clear=true
      const n=Math.ceil(l/.5)
      for(let j=0;j<=n&&clear;j++){
        const p=x+(X-x)*j/n,q=z+(Z-z)*j/n
        if(LAWN.has(s.about(p,q)))lawn++
        clear=s.free(p,q)&&s.to(s.house,p,q)>1.2&&s.to(s.lane,p,q)>.3
      }
      if(clear&&lawn/n>.7&&lawn>most){most=lawn;best=[x,z,X,Z]}
    }
    if(!best)return
    const [x,z,X,Z]=best,l=Math.hypot(X-x,Z-z),n=Math.ceil(l/.5),bend=(rand()-.5)*l*.12,yaw=Math.atan2(Z-z,X-x)
    for(let j=0;j<=n;j++){
      const d=bend*Math.sin(j/n*Math.PI),p=x+(X-x)*j/n-(Z-z)/l*d,q=z+(Z-z)*j/n+(X-x)/l*d
      if(!SOFT.has(s.ground(p,q)))continue
      add('trod',p,q,yaw,.26+rand()*.1)
      s.disc(p,q,.7)
    }
  }
  function bench(x:number,z:number,h:House){
    for(const [u,v] of [[0,2.9],[0,-2.9],[2.9,0],[-2.9,0]]){
      const X=x+h.tx*u-h.tz*v,Z=z+h.tz*u+h.tx*v,yaw=Math.atan2(z-Z,x-X)
      // The seat looks along its own x.
      const tx=Math.sin(yaw),tz=-Math.cos(yaw),plot={x:X,z:Z,tx,tz,long:1,wide:.45}
      if(!s.fits(plot,YARD))continue
      s.stamp(plot)
      add('seat',X,Z,Math.atan2(tz,tx))
      return
    }
  }
  /** The plot of a house of its own. */
  function garden(h:House,side:number,rand:()=>number){
    // Things stand along the edges and by the outbuildings. The middle stays free to play in and to mow.
    const roll=(p:number)=>rand()<p,by=(far:number,here=rand()*2-1)=>(x:number,z:number,u:number)=>Math.abs(rim(h,x,z)-far)+Math.abs(u-here*h.long)*.12
    const stack=(x:number,z:number,u:number)=>Math.min(...huts.map(b=>Math.abs(beside(b,x,z)-.75)),by(.9,0)(x,z,u)+.8)
    drive(h,rand)
    if(roll(.28))seek(h,'trampoline',side,3.5,13,LAWN,by(2.4))
    if(roll(.55))seek(h,'table',side,2.6,9,COURT,(x,z,u,v)=>v+Math.abs(u)*.2)
    if(roll(.4))seek(h,'grill',side,2.4,8,COURT,(x,z,u,v)=>v)
    if(roll(.2))seek(h,'swing',side,3.5,13,LAWN,by(1.9),{turn:true})
    if(roll(.35))seek(h,'drier',side,2.6,10,LAWN,(x,z,u,v)=>v*.4+by(2.2,Math.sign(u)||1)(x,z,u)*.6)
    if(roll(.3))seek(h,'flagpole',-side,3,9,LAWN,(x,z,u,v)=>Math.abs(rim(h,x,z)-2.5)+Math.abs(v-6)*.3)
    if(roll(.45))seek(h,'compost',side,5,12,SOFT,(x,z,u,v)=>Math.abs(rim(h,x,z)-.8)*2-v*.3-Math.abs(u)*.2)
    if(roll(.13))seek(h,'greenhouse',side,3.5,13,LAWN,by(1.6))
    if(roll(.09))seek(h,'boat',side,3,14,new Set([...LAWN,9,6]),(x,z,u,v)=>v+4-Math.abs(u)*.2,{turn:true})
    if(roll(.8))seek(h,'porch',rand()<.5?side:-side,.45,1.4,COURT,(x,z,u,v)=>v*2+Math.abs(Math.abs(u)-h.long*.6),{wall:.3,road:1})
    if(roll(.45))seek(h,'woodpile',side,1.6,13,COURT,stack,{wall:.42,turn:true})
    if(roll(.25))seek(h,'barrow',side,2.4,12,LAWN,by(1.2))
    if(roll(.35))seek(h,'sandpit',side,2.6,10,LAWN,(x,z,u,v)=>v*.5+by(2.4)(x,z,u)*.5)
  }
  /** The car of a house stands on the drive, not on the lawn. */
  function drive(h:House,rand:()=>number){
    const cars=rand()<.75?rand()<.3?2:1:0
    let left=cars
    const at:[number,number,number,number,number][]=[]
    for(let u=-h.long-9;u<=h.long+9;u+=1)for(let v=-h.wide-10;v<=h.wide+10;v+=1){
      if(Math.abs(u)<h.long+1.2&&Math.abs(v)<h.wide+1.2)continue
      const x=h.x+h.tx*u-h.tz*v,z=h.z+h.tz*u+h.tx*v
      if(!STAND.has(s.about(x,z))||!s.free(x,z))continue
      const c=Math.max(Math.abs(u)-h.long,Math.abs(v)-h.wide)+rand()
      at.push([c,x,z,h.tx,h.tz],[c+.3,x,z,-h.tz,h.tx])
    }
    at.sort((a,b)=>a[0]-b[0])
    for(const [,x,z,tx,tz] of at){
      if(!left)break
      const plot={x,z,tx,tz,long:2.43,wide:.95}
      if(!s.fits(plot,STAND,{wall:1,road:2.4})||!s.same(h.x,h.z,x,z,true))continue
      // Nobody parks where others have to get past.
      if(s.ground(x,z)===ASPHALT&&(s.meets(x,z)||s.cuts(plot)))continue
      s.stamp(plot,.5)
      add('parked_car',x,z,Math.atan2(tz,tx))
      left--
    }
  }
  borders(tile,s,houses,out,add)
  return out
}

type Add=(kind:string,x:number,z:number,yaw:number,size?:number,seed?:number)=>void
/** Where blocks of flats stand along a quiet street, cars stand at its kerb, in one street more than in the next. */
function kerbside(tile:YardTile,s:Survey,houses:readonly House[],add:Add){
  const flats=houses.filter(h=>h.floors>1&&homes.has(String(h.b.kind)))
  // In the town the city has counted its bays.
  if(!flats.length||described(tile.x+96,tile.z+96)||tile.props.some(([kind])=>kind==='parked_car'))return
  for(let k=8;k<184;k++)for(let i=8;i<184;i++){
    const x=tile.x+i+.5,z=tile.z+k+.5
    if(!s.free(x,z))continue
    const plot=s.kerb(i,k)
    if(!plot||!s.fits(plot,new Set([ASPHALT]),{wall:2,road:0,rise:.6}))continue
    s.stamp(plot,.45)
    if(!flats.some(h=>Math.hypot(h.x-x,h.z-z)<h.long+26))continue
    const full=.3+.65*drift(x/70,z/70),rand=random(Math.round(x*31+z*57))
    rand()
    if(rand()<full)add('parked_car',plot.x,plot.z,Math.atan2(plot.tz,plot.tx)+(rand()<.12?Math.PI:0))
  }
}
/** At the end of a row the paving may be the footway alongside the drive.
 * Look one more car length ahead, and 40 cm past the side of the bay. */
export function besideDrive({x,z,tx,tz,long,wide}:Plot,ground:(x:number,z:number)=>number){
  const at=(u:number,v:number)=>ground(x+tx*u-tz*v,z+tz*u+tx*v)
  if(at(0,0)!==6)return false
  if(![-1,1].some(side=>[-1,0,1].every(u=>at(u,side*(wide+.4))===ASPHALT)))return false
  for(let d=.5;d<=3*long;d+=.5)if(!WALK.has(at(d,0)))return false
  return true
}

/** Rows of bays along a driveway, and over asphalt that belongs to no street. */
function carParks(tile:YardTile,s:Survey,houses:readonly House[],out:Prop[],add:Add){
  /** A row of bays side by side. Only those that hold together become a car park. */
  function row(bays:readonly (Plot|undefined)[],least:number,full:number,heated:boolean,rand:()=>number){
    for(let i=0;i<bays.length;){
      let j=i
      while(j<bays.length&&bays[j])j++
      if(j-i<least){i=j+1;continue}
      const path=(b:Plot)=>besideDrive(b,(x,z)=>s.inside(x,z,0)?s.ground(x,z):255)
      const first=path(bays[i]!)?i+1:i,last=path(bays[j-1]!)?j-2:j-1
      for(let k=i;k<j;k++){
        const b=bays[k]!
        // Keep the footway clear of later yard furniture too.
        s.stamp(b,.05)
        // Draw the same cars even when one has to be left out.
        const car=rand()<full?{x:b.x+b.tx*(rand()-.5)*.3,z:b.z+b.tz*(rand()-.5)*.3,turn:rand()<.4?Math.PI:0}:null
        if(k<first||k>last)continue
        const yaw=Math.atan2(b.tz,b.tx)
        add('bay',b.x,b.z,yaw,k===last?2:1)
        // Between two cars stands a post with a socket for the heater of the engine.
        if(heated&&(k-i)%2===0&&k<last)add('post',b.x+b.tx*2.75-b.tz*1.27,b.z+b.tz*2.75+b.tx*1.27,yaw)
        if(car)add('parked_car',car.x,car.z,yaw+car.turn)
      }
      i=Math.max(j,i+1)
    }
  }
  // Along the drives of a yard cars stand on the paving, with their noses to the wall or to the lawn.
  const BAY=2.55,kerb=new Set([6,9,19])
  for(const h of houses){
    if(h.floors<2||h.area<120)continue
    const rand=random(h.seed^0x71c)
    for(const [tx,tz,long,wide] of [[h.tx,h.tz,h.long,h.wide],[-h.tz,h.tx,h.wide,h.long]])for(const side of [-1,1]){
      let best:(Plot|undefined)[]=[],most=2
      for(let v=5;v<26;v+=.75)for(const way of [-1,1]){
        const bays:(Plot|undefined)[]=[]
        let count=0
        for(let u=-long-6;u<=long+6;u+=BAY){
          const d=side*(wide+v),x=h.x+tx*u-tz*d,z=h.z+tz*u+tx*d,nx=-tz*way,nz=tx*way,at=(r:number)=>s.about(x+nx*r,z+nz*r)===ASPHALT
          const plot={x,z,tx:-nx,tz:-nz,long:2.4,wide:1.2}
          // The drive lies before the bay, wide enough to back out.
          const ok=kerb.has(s.about(x,z))&&at(3.4)&&at(5.4)&&s.fits(plot,STAND,{wall:2.4,road:4,rise:.5})
          bays.push(ok?plot:undefined)
          if(ok)count++
        }
        if(count>most){most=count;best=bays}
      }
      row(best,3,h.floors>2?.6:.45,h.floors>2,rand)
    }
  }
  for(const lot of s.lots){
    const mx=tile.x+lot.x,mz=tile.z+lot.z,beside=[...houses].sort((a,b)=>Math.hypot(a.x-mx,a.z-mz)-Math.hypot(b.x-mx,b.z-mz))[0],rand=random(Math.round(mx*3+mz*5))
    const near=new Set(lot.cells.map(c=>Math.floor(c%192/8)+24*Math.floor(c/192/8))),far=Math.max(...lot.cells.map(c=>Math.hypot(c%192-lot.x,Math.floor(c/192)-lot.z)))+10
    let best:Plot[][]=[],most=0
    for(const [tx,tz] of [[beside.tx,beside.tz],[-beside.tz,beside.tx]])for(let shift=0;shift<16;shift+=2){
      const rows:Plot[][]=[]
      let count=0
      // Two rows share an aisle of six metres and stand back to back with the next pair.
      for(let v=-Math.ceil(far/16)*16+shift;v<far;v+=16)for(const [d,way] of [[2.5,-1],[13.5,1]]){
        const line:Plot[]=[]
        for(let u=-far;u<far;u+=BAY){
          const x=mx+tx*u-tz*(v+d),z=mz+tz*u+tx*(v+d),i=Math.floor((x-tile.x)/8),k=Math.floor((z-tile.z)/8)
          if(s.about(x,z)!==ASPHALT||![-1,0,1].some(a=>[-1,0,1].some(b=>near.has(i+a+24*(k+b)))))continue
          const plot={x,z,tx:-tz*way,tz:tx*way,long:2.45,wide:1.2}
          if(s.fits(plot,new Set([ASPHALT]),{wall:2.5,road:4,rise:.6})){line.push(plot);count++}
        }
        rows.push(line)
      }
      if(count>most){most=count;best=rows}
    }
    for(const line of best){
      const held:(Plot|undefined)[]=[]
      line.forEach((p,i)=>{
        if(i&&Math.hypot(p.x-line[i-1].x,p.z-line[i-1].z)>2.7)held.push(undefined)
        held.push(p)
      })
      row(held,3,.55,false,rand)
    }
  }
}

/** Hedges and fences where a plot meets the street, and the paths that people tread across a lawn. */
function borders(tile:YardTile,s:Survey,houses:readonly House[],out:Prop[],add:Add){
  const small=houses.filter(h=>h.floors<3&&h.area>55&&h.area<420&&homes.has(String(h.b.kind)))
  const nearest=(x:number,z:number)=>{
    let best:House|undefined,d=13
    for(const h of small){
      const l=beside(h,x,z)
      if(l<d){d=l;best=h}
    }
    return best
  }
  const gates:[Thing,number,number,number,number][]=[],met=new Set<House>()
  const held:[Thing,number,number,number,number,number][]=[]
  for(const street of streetsOf(tile.streets)){
    if(street.rank>5)continue
    // The boxes of the electricity company stand at the back of the pavement, one for a few houses.
    if(street.rank>0)for(let t=25+street.length*37%60;t<street.length-12;t+=130){
      const p=street.at(t),side=Math.round(t+street.length)%2?1:-1,kerb=side<0?p.left:p.right
      for(let d=kerb+1;d<kerb+8;d+=.4){
        const x=tile.x+p.x+p.nx*side*d,z=tile.z+p.z+p.nz*side*d,plot={x,z,tx:-p.nz,tz:p.nx,long:.5,wide:.3}
        if(!SOFT.has(s.about(x,z)))continue
        if(s.fits(plot,SOFT,{wall:.8,road:.8})){
          s.stamp(plot,.5)
          add('cabinet',x,z,Math.atan2(p.nx*side,-p.nz*side))
        }
        break
      }
    }
    for(const side of [-1,1]){
      const step=1.5,edge:number[]=[]
      for(let t=1;t<street.length;t+=step){
        const p=street.at(t),kerb=side<0?p.left:p.right
        // From the kerb outwards to where the lawn of somebody begins.
        let at=NaN
        for(let d=kerb+.3;d<kerb+7;d+=.4){
          const x=tile.x+p.x+p.nx*side*d,z=tile.z+p.z+p.nz*side*d
          if(!s.inside(x,z))break
          if(SOFT.has(s.ground(x,z))){at=d;break}
        }
        edge.push(at)
      }
      edge.forEach((own,i)=>{
        if(!(own>0))return
        // A gardener stretches a string: the line keeps clear of every step in the edge nearby.
        const around=edge.slice(Math.max(0,i-4),i+5).filter(v=>Math.abs(v-own)<1.6),at=Math.max(...around)+.65
        const p=street.at(1+i*step),nx=p.nx*side,nz=p.nz*side,x=tile.x+p.x+nx*at,z=tile.z+p.z+nz*at,h=nearest(x,z)
        if(!h||!s.same(h.x,h.z,x,z,false))return
        // The first metre of a plot along the street is by the gate: the letterbox looks at the street, the bin waits beside it.
        if(!met.has(h)){
          met.add(h)
          const mine=random(h.seed^0x2e1),yaw=Math.atan2(nx,-nz)
          if(mine()<.6)gates.push(['mail',x-nx*.15,z-nz*.15,yaw,h.seed])
          if(mine()<.55)gates.push(['can',x+nz*1.3+nx*.3,z-nx*1.3+nz*.3,yaw,h.seed])
        }
        const luck=random(h.seed^0x5bd1),kind=luck()<.5?'hedge':luck()<.45?'fence':undefined
        if(!kind)return
        const [long,wide]=sizes[kind],high=.85+luck()*.6
        if(s.fits({x,z,tx:nz,tz:-nx,long:long*.9,wide},SOFT,{wall:1.8,road:.6,rise:.6})&&!s.fenced(x,z))held.push([kind,x,z,Math.atan2(-nx,nz),high,h.seed])
      })
    }
  }
  // Neighbours agree on a hedge or a fence between them, or on nothing.
  small.forEach((h,i)=>{
    for(const n of small.slice(i+1)){
      if(Math.abs(n.x-h.x)+Math.abs(n.z-h.z)>55)continue
      const luck=random(h.seed^n.seed^0x3c6f),type=luck(),kind=type<.5?'hedge':type<.72?'fence':undefined
      if(!kind)continue
      const u=(n.x-h.x)*h.tx+(n.z-h.z)*h.tz,v=(n.z-h.z)*h.tx-(n.x-h.x)*h.tz,ends=Math.abs(u)-h.long>Math.abs(v)-h.wide
      // The line runs across the way from one house to the other, halfway between their walls.
      const [ax,az]=ends?[h.tx*Math.sign(u),h.tz*Math.sign(u)]:[-h.tz*Math.sign(v),h.tx*Math.sign(v)],own=ends?h.long:h.wide,length=(ends?h.wide:h.long)+9
      let far=own
      while(far<40&&beside(n,h.x+ax*far,h.z+az*far)>far-own)far+=.5
      if(far-own<2.6||far>=40)continue
      const high=.85+luck()*.6,[long,wide]=sizes[kind]
      for(let t=-length;t<=length;t+=1.5){
        const x=h.x+ax*far-az*t,z=h.z+az*far+ax*t,a=beside(h,x,z),b=beside(n,x,z)
        if(Math.abs(a-b)>5||small.some(o=>o!==h&&o!==n&&beside(o,x,z)<Math.min(a,b)))continue
        if(s.fits({x,z,tx:-az,tz:ax,long:long*.9,wide},SOFT,{wall:2,road:.8,rise:.5})&&!s.fenced(x,z))held.push([kind,x,z,Math.atan2(ax,-az),high,h.seed^n.seed])
      }
    }
  })
  for(const [kind,x,z,yaw,seed] of gates)if(s.fits({x,z,tx:Math.cos(yaw),tz:Math.sin(yaw),long:sizes[kind][0],wide:sizes[kind][1]},YARD,{wall:1.2,road:.5})){
    add(kind,x,z,yaw,1,seed)
    s.stamp({x,z,tx:Math.cos(yaw),tz:Math.sin(yaw),long:sizes[kind][0],wide:sizes[kind][1]},.2)
  }
  for(const [kind,x,z,yaw,high,seed] of held){
    add(kind,x,z,yaw,high,seed)
    s.stamp({x,z,tx:Math.cos(yaw),tz:Math.sin(yaw),long:.7,wide:.3},0)
  }
}
