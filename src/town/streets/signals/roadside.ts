import {list,numbers,record} from '../../../core/rc.js'
import {DECK,LINK,ONEWAY,readStreets,type Section,type Street} from '../roads/record.js'
import {lanes} from '../roads/layout.js'
import type {Tile,localSurface} from '../../ground/spatial.js'
import {REAL,type TramWays} from './tracks.js'

/** Whoever looks at a face goes this way. The face itself points against them. */
interface Way {dx:number;dz:number}
interface Place {x:number;y:number;z:number}
/** `reach` metres over the road on an arm, from the post towards the left of the drivers. */
export interface Head extends Place,Way {reach?:number;/** On an island, with a sign that sends drivers past on its right. */island?:boolean}
/** Drivers who come up to a crossing from one side, and where the middle of their lanes meets the stop line. */
export interface Approach extends Place,Way {half:number;rank:number;heads:Head[]}
/** Trams have white signs of their own. `railX` and `railZ` lie on their track at the stop line. */
export interface TramHead extends Place,Way {railX:number;railZ:number;/** The post belongs to other heads too, and this one hangs beside them. */shared?:boolean}
/** A crossing with signals. `sx` and `sz` lead across the road, from one kerb to the other. */
export interface Signals extends Place {
  id:string;tx:number;tz:number;sx:number;sz:number;half:number;width:number
  approaches:Approach[]
  /** One at each end, for those who come from the other. */
  walks:Head[]
  trams:TramHead[]
}
export type SignKind='walk'|'yield'|'stop'|'parking'|'standing'
export interface Sign extends Place,Way {kind:SignKind;lean:number;/** A yield sign on the post of a crossing. */over?:'yield'|'stop'}
export interface Roadside {signals:Signals[];signs:Sign[]}
type Field=Pick<Tile,'x'|'z'|'key'|'h'|'ground'|'blocked'|'dim'|'factor'|'shift'|'props'|'plants'>&
  {crosswalks?:unknown;streets?:unknown;rails?:unknown}

// Pavements, strips and lawns can hold a post. Roads, cycle ways, tracks, platforms and water cannot.
const firm=new Set([0,1,3,5,6,9,10,11,12,14,15,19,23])
/** From the middle of a track to the nearest post. A tram takes 1.2 m, and more in a bend. */
const TRACK=2.1
const TERTIARY=4
/** Metres from the kerb to a post, and to one behind a cycle way. */
const NEAR=[.5,.8,1.2],WIDE=[...NEAR,1.9,2.7,3.5]

function onto(street:Street,x:number,z:number){
  const [x0,x1,z0,z1,w]=street.bounds
  if(x<x0-w||x>x1+w||z<z0-w||z>z1+w)return
  let s=0,best=Infinity
  const look=(q:number)=>{
    const p=street.at(q),d=(p.x-x)**2+(p.z-z)**2
    if(d<best){best=d;s=q}
  }
  for(let q=0;q<street.length+4;q+=4)look(q)
  for(let step=2;step>.2;step/=2){const from=s;look(from-step);look(from+step)}
  return {s,gap:Math.sqrt(best)}
}
/** Whether any row of so many numbers passes. */
function some(rows:Float32Array,width:number,test:(x:number,z:number)=>boolean){
  for(let i=0;i<rows.length;i+=width)if(test(rows[i],rows[i+1]))return true
  return false
}
const seedOf=(x:number,z:number)=>(Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663))>>>0

interface Zebra extends Omit<Signals,'approaches'|'walks'|'trams'|'y'> {signal:boolean;street?:Street;s:number}
function zebras(tile:Field,streets:readonly Street[]){
  const rows=record(tile.crosswalks)?tile.crosswalks:{},out:Zebra[]=[]
  for(const [kind,x,,z,yaw,length,id] of tile.props){
    if(kind!=='zebra')continue
    const row=rows[id],tx=Math.cos(yaw),tz=Math.sin(yaw)
    let sx=-tz,sz=tx,width=1.5
    const middles:[number,number][]=[]
    if(list(row)&&list(row[3]))for(const ring of row[3]){
      if(!numbers(ring)||ring.length<6)continue
      let u=0,v=0,low=Infinity,high=-Infinity
      for(let i=0;i<ring.length;i+=2){
        u+=ring[i];v+=ring[i+1]
        const along=(ring[i]*tx+ring[i+1]*tz)*.01
        low=Math.min(low,along);high=Math.max(high,along)
      }
      middles.push([u*2/ring.length*.01,v*2/ring.length*.01])
      width=Math.max(width,(high-low)/2)
    }
    // The bars follow each other along the way people walk, which need not be square to the road.
    const [a,b]=[middles[0],middles[middles.length-1]]
    if(middles.length>2){
      const u=b[0]-a[0],v=b[1]-a[1],d=Math.hypot(u,v)
      if(d>1.5&&Math.abs((u*tx+v*tz)/d)<.7){sx=u/d;sz=v/d}
    }
    let street:Street|undefined,s=0,miss=Infinity
    for(const row of streets){
      const at=onto(row,x-tile.x,z-tile.z)
      if(!at)continue
      const p=row.at(at.s),score=at.gap+(row.kind==='service'?4:0)
      if(score<miss&&at.gap<(p.left+p.right)/2+1&&Math.abs(p.nz*tx-p.nx*tz)>.8){street=row;s=at.s;miss=score}
    }
    out.push({id,x,z,tx,tz,sx,sz,half:length/2,width:Math.min(width,3.2),signal:list(row)&&row[2]===true,street,s})
  }
  return out
}

/** Where the line of a street meets the lines of others, as stations and the half width of the wider road there. */
function junctions(street:Street,streets:readonly Street[]){
  const out:{s:number;half:number;rank:number}[]=[],[x0,x1,z0,z1]=street.bounds
  const line=(row:Street)=>{
    const p:Section[]=[],n=Math.max(1,Math.ceil(row.length/6))
    for(let i=0;i<=n;i++)p.push(row.at(row.length*i/n))
    return p
  }
  let own:Section[]|undefined
  for(const other of streets){
    if(other===street||other.kind==='service'||(other.flags^street.flags)&DECK)continue
    const [a0,a1,b0,b1]=other.bounds
    if(a0>x1+3||a1<x0-3||b0>z1+3||b1<z0-3)continue
    own??=line(street)
    const theirs=line(other)
    for(let i=1;i<own.length;i++)for(let j=1;j<theirs.length;j++){
      const a=own[i-1],b=own[i],c=theirs[j-1],d=theirs[j]
      const ux=b.x-a.x,uz=b.z-a.z,vx=d.x-c.x,vz=d.z-c.z,det=ux*vz-uz*vx,l=Math.hypot(ux,uz),m=Math.hypot(vx,vz)
      const sine=Math.abs(det)/(l*m||1)
      if(sine<.45)continue
      const wx=c.x-a.x,wz=c.z-a.z,t=(wx*vz-wz*vx)/det,u=(wx*uz-wz*ux)/det
      // A street that ends at another one stops short of its line by the odd metre.
      if(t<-(i===1?2:0)/l||t>1+(i===own.length-1?2:0)/l||u<-(j===1?2:0)/m||u>1+(j===theirs.length-1?2:0)/m)continue
      out.push({s:street.length*(i-1+t)/(own.length-1),half:(c.left+c.right)/2/sine,rank:other.rank})
    }
  }
  return out
}

/** Signals and signs beside the streets of a tile, from the crossings, lanes and stop lines that the map knows.
 * Every post stands on firm ground, clear of the trams, of parked cars and of the way over each crossing. The
 * tracks come from a trackFinder, as the map only has those that no line uses. */
export function roadside(tile:Field,surface:typeof localSurface,{tracks,heads}:TramWays={tracks:new Float32Array(),heads:new Float32Array()}):Roadside{
  const streets=readStreets(tile.streets),out:Roadside={signals:[],signs:[]}
  if(!streets.length)return out
  const all=zebras(tile,streets),rails:number[]=[]
  if(list(tile.rails))for(const row of tile.rails)if(list(row)&&list(row[1])){
    for(let i=0;i<row[1].length;i+=3){const p=row[1][i];if(numbers(p))rails.push(p[0],p[2])}
  }
  const offTrack=(x:number,z:number,far=TRACK)=>{
    if(some(tracks,4,(u,v)=>(u-x)**2+(v-z)**2<far*far))return false
    for(let i=0;i<rails.length;i+=2)if((rails[i]-x)**2+(rails[i+1]-z)**2<far*far)return false
    return true
  }
  const posts:{x:number;z:number}[]=[]
  /** The height of a place where a post can stand. */
  function stand(x:number,z:number,apart=.6){
    const foot=surface(tile,x,z)
    if(some(heads,2,(u,v)=>Math.hypot(u-x,v-z)<.9)||!firm.has(foot.id)||foot.blocked||Math.max(tile.x-x,x-tile.x-192,tile.z-z,z-tile.z-192)>1.5)return
    if(posts.some(p=>Math.hypot(p.x-x,p.z-z)<apart)||!offTrack(x,z))return
    if(all.some(c=>Math.abs((x-c.x)*c.tx+(z-c.z)*c.tz)<c.width+.2&&Math.abs((x-c.x)*c.sx+(z-c.z)*c.sz)<c.half+1.8))return
    for(const [kind,u,,v,yaw] of tile.props){
      if(kind==='zebra')continue
      const a=u-x,b=v-z
      if(kind==='parked_car'?Math.abs(a*Math.cos(yaw)+b*Math.sin(yaw))<2.7&&Math.abs(b*Math.cos(yaw)-a*Math.sin(yaw))<1.2:Math.hypot(a,b)<.6)return
    }
    if(tile.plants.some(([u,,v,height])=>height>1.5&&Math.hypot(u-x,v-z)<.6))return
    return foot.y
  }
  /** The nearest free place beside the road, towards the drivers or, with `on`, past them. `reach` goes over a cycle way. */
  function post(x:number,z:number,ox:number,oz:number,way:Way,most=2,on=-1,reach:readonly number[]=NEAR){
    for(let back=0;back<=most;back+=.5)for(const out of reach){
      const u=x+ox*out+way.dx*back*on,v=z+oz*out+way.dz*back*on,y=stand(u,v)
      if(y===undefined)continue
      posts.push({x:u,z:v})
      return {x:u,y,z:v,...way}
    }
  }
  /** Drivers who go along the street or against it, and their lanes at a place on it. */
  function lanesOf(street:Street,s:number,sign:number){
    const p=street.at(s),{lines,centre}=lanes(street,p),last=lines.length-1
    const [a,b]=street.flags&ONEWAY?[0,last]:centre===undefined?sign>0?[NaN,last]:[0,NaN]:sign>0?[centre,last]:[0,centre]
    const middle=(lines[0]+lines[last])/2,low=Number.isNaN(a)?middle:lines[a],high=Number.isNaN(b)?middle:lines[b]
    return {p,mid:(low+high)/2,half:(high-low)/2,count:Number.isNaN(a+b)?1:b-a}
  }
  const wayOf=(p:Section,sign:number):Way=>({dx:p.nz*sign,dz:-p.nx*sign})
  const ends=streets.map(s=>junctions(s,streets))
  const endsOf=(street:Street)=>ends[streets.indexOf(street)]

  for(const c of all){
    const {street,s}=c
    if(!street||street.flags&DECK)continue
    const p=street.at(s),{width}=c,both=!(street.flags&ONEWAY)
    const met=endsOf(street).filter(j=>Math.abs(j.s-s)>j.half*.5)
    // Out of one of its ends, a post serves the drivers who have it on their right.
    const corner=(way:Way,right:number)=>{
      const e=Math.sign(-c.sx*way.dz+c.sz*way.dx)*right
      // Sooner on this side of the strip. Where a lane, a track or a cycle way takes the room, on the other side of it.
      const at=(on:number,reach:readonly number[])=>
        post(c.x+c.sx*c.half*e+way.dx*(width+.45)*on,c.z+c.sz*c.half*e+way.dz*(width+.45)*on,c.sx*e,c.sz*e,way,2,on,reach)
      return {at:at(-1,NEAR)??(c.signal?at(1,NEAR)??at(-1,WIDE)??at(1,WIDE):undefined),e}
    }
    if(!c.signal){
      if(street.rank<2||width*2>7)continue
      for(const sign of both?[1,-1]:[1]){
        const way=wayOf(p,sign)
        for(const right of both||p.left+p.right<6?[1]:[1,-1]){
          const {at}=corner(way,right)
          if(at)out.signs.push({...at,kind:'walk',lean:(seedOf(at.x,at.z)%100/50-1)*.06})
        }
      }
      continue
    }
    const signals:Signals={id:c.id,x:c.x,y:surface(tile,c.x,c.z).y,z:c.z,tx:c.tx,tz:c.tz,sx:c.sx,sz:c.sz,half:c.half,width,approaches:[],walks:[],trams:[]}
    for(const sign of both?[1,-1]:[1]){
      const way=wayOf(p,sign)
      // Drivers who have just left a junction go on over the crossing without a signal of their own.
      const ahead=met.some(j=>(j.s-s)*sign>0&&(j.s-s)*sign<34),behind=met.some(j=>(s-j.s)*sign>0&&(s-j.s)*sign<34)
      const line=street.marks.some(([kind,at])=>!both&&!kind&&at-s<3&&s-at<14)
      const drives=ahead||line||!behind
      const {mid,half,count}=lanesOf(street,s,sign),q=street.at(s-sign*(width+1.4))
      const approach:Approach={...way,x:q.x+q.nx*mid+tile.x,y:signals.y,z:q.z+q.nz*mid+tile.z,half,rank:street.rank,heads:[]}
      for(const right of both?[1]:[1,-1]){
        const {at,e}=corner(way,right)
        if(!at)continue
        signals.walks.push({...at,dx:c.sx*e,dz:c.sz*e})
        if(!drives||right<0&&half<2.4)continue
        // The arm hangs its head between the two lanes beside the kerb, where no wire of the trams runs.
        const reach=right>0&&count>1&&street.rank>=TERTIARY?Math.min(5.4,half*2/count+.7):0
        const over=(d:number)=>offTrack(at.x+way.dz*d,at.z-way.dx*d,2.4)
        approach.heads.push(right<0?{...at,island:true}:at)
        if(reach&&over(reach)&&over(reach/2))approach.heads.push({...at,reach})
      }
      if(approach.heads.length)signals.approaches.push(approach)
    }
    if(!signals.walks.length)continue
    out.signals.push(signals)
  }

  tramHeads(out.signals,tracks,(x,z)=>!some(heads,2,(u,v)=>Math.hypot(u-x,v-z)<REAL),post)

  // Traffic can also stop where nobody walks across.
  for(const street of streets)if(!(street.flags&DECK))for(const [kind,s,sign] of street.marks){
    if(kind||s<0||s>street.length)continue
    const {p,mid,half}=lanesOf(street,s,sign),way=wayOf(p,sign),x=p.x+p.nx*mid+tile.x,z=p.z+p.nz*mid+tile.z
    if(out.signals.some(c=>c.approaches.some(a=>Math.hypot(a.x-x,a.z-z)<17&&a.dx*way.dx+a.dz*way.dz>.8)))continue
    const side=sign>0?p.right:-p.left,o=Math.sign(side)
    const at=post(p.x+p.nx*side+tile.x,p.z+p.nz*side+tile.z,p.nx*o,p.nz*o,way)
    if(!at)continue
    const y=surface(tile,x,z).y
    out.signals.push({id:'m'+seedOf(x,z),x:x+way.dx*2,y,z:z+way.dz*2,tx:way.dx,tz:way.dz,sx:p.nx,sz:p.nz,half:0,width:1,
      approaches:[{...way,x,y,z,half,rank:street.rank,heads:[at]}],walks:[],trams:[]})
  }

  // Whoever comes out of a lesser street gives way, just as the drivers here do.
  const minor=(street:Street,s:number,sign:number,kind:'yield'|'stop')=>{
    if(s<1||s>street.length-1)return
    // Before the crossing, where there is one.
    for(const c of all)if(c.street===street&&(s-c.s)*sign>-c.width-1&&(s-c.s)*sign<9)s=Math.min(s*sign,c.s*sign-c.width-.5)*sign
    const p=street.at(s),way=wayOf(p,sign),side=sign>0?p.right:-p.left,o=Math.sign(side)
    const x=p.x+p.nx*side+tile.x,z=p.z+p.nz*side+tile.z
    if(out.signals.some(c=>Math.hypot(c.x-x,c.z-z)<26))return
    const near=out.signs.filter(q=>q.dx*way.dx+q.dz*way.dz>.8&&Math.hypot(q.x-x,q.z-z)<9)
    if(near.some(q=>q.over||q.kind!=='walk'))return
    const shared=near.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]
    if(shared&&Math.hypot(shared.x-x,shared.z-z)<3.5){shared.over=kind;return}
    const at=post(x,z,p.nx*o,p.nz*o,way)
    if(at)out.signs.push({...at,kind,lean:(seedOf(at.x,at.z)%100/50-1)*.05})
  }
  streets.forEach((street,i)=>{
    if(street.flags&DECK)return
    for(const [kind,s,sign] of street.marks)if(kind)minor(street,s,sign,kind===1?'stop':'yield')
    if(street.flags&LINK||street.rank<1||street.kind==='busway')return
    for(const j of ends[i])if(j.rank>=TERTIARY&&j.rank>street.rank)for(const sign of street.flags&ONEWAY?[1]:[1,-1])
      minor(street,j.s-sign*(j.half+1),sign,'yield')
  })
  parking(tile,streets,ends,post,out)
  return out
}

/** Most tracks lie between two carriageways, and people walk over them from one crossing to the next. So the signal of
 * the trams belongs to a crossing whose line meets their track. */
function tramHeads(rows:readonly Signals[],tracks:Float32Array,free:(x:number,z:number)=>boolean,
  post:(x:number,z:number,ox:number,oz:number,way:Way,most?:number)=>(Place&Way)|undefined){
  const lines:(Way&{c:Signals;railX:number;railZ:number})[]=[]
  for(const c of rows)for(let i=0;i<tracks.length;i+=4){
    const u=tracks[i]-c.x,v=tracks[i+1]-c.z,dx=tracks[i+2],dz=tracks[i+3],on=c.width+1.1+u*dx+v*dz
    // The sample just before the stop line, moved up to it.
    if(!free(tracks[i],tracks[i+1])||on>0||on<-1.6||Math.abs(dx*c.tx+dz*c.tz)<.9||Math.abs(v*dx-u*dz)>c.half+13)continue
    lines.push({c,dx,dz,railX:tracks[i]-dx*on,railZ:tracks[i+1]-dz*on})
  }
  lines.forEach((a,i)=>{
    // One at each junction, on the side that the tram comes from.
    if(lines.some((b,j)=>{
      const x=a.railX-b.railX,z=a.railZ-b.railZ,on=x*a.dx+z*a.dz
      return a.dx*b.dx+a.dz*b.dz>.8&&Math.abs(z*a.dx-x*a.dz)<2&&(on>3&&on<34||Math.abs(on)<=3&&j<i)
    }))return
    const {c,railX,railZ,...way}=a
    // Share the post of others where one stands close by, and sooner one farther away than none.
    const beside=(far:number)=>rows.flatMap(r=>[...r.approaches.flatMap(q=>q.heads),...r.walks]).find(h=>{
      const right=(h.z-railZ)*way.dx-(h.x-railX)*way.dz
      return right>1.9&&right<far&&Math.abs((h.x-railX)*way.dx+(h.z-railZ)*way.dz)<2.5
    })
    const close=beside(3.6),own=close?undefined:post(railX-way.dz*1.65,railZ+way.dx*1.65,-way.dz,way.dx,way,1.5),other=close??beside(7)
    if(own)c.trams.push({...own,railX,railZ})
    else if(other)c.trams.push({x:other.x,y:other.y,z:other.z,...way,railX,railZ,shared:true})
  })
}

/** Kerbs with bays get a parking sign, and the others forbid it, once in each block. */
function parking(tile:Field,streets:readonly Street[],ends:readonly (readonly {s:number;half:number}[])[],
  post:(x:number,z:number,ox:number,oz:number,way:Way,most?:number)=>(Place&Way)|undefined,out:Roadside){
  const bays=tile.props.filter(([kind])=>kind==='parked_car')
  streets.forEach((street,i)=>{
    if(street.flags&(DECK|LINK)||street.rank<2||street.rank>6||street.speed>50||street.length<28)return
    const cars=bays.flatMap(([,x,,z])=>{
      const at=onto(street,x-tile.x,z-tile.z)
      if(!at)return []
      const p=street.at(at.s),side=(x-tile.x-p.x)*p.nx+(z-tile.z-p.z)*p.nz
      return at.gap<(side>0?p.right:p.left)+5?[{s:at.s,side:Math.sign(side)}]:[]
    })
    for(const side of [1,-1]){
      const sign=street.flags&ONEWAY?1:side
      for(let block=0;block*70<street.length-14;block++){
        const s=Math.min(street.length-6,block*70+(seedOf(street.bounds[0]+block,street.bounds[2]+side)%18)+12)
        if(ends[i].some(j=>Math.abs(j.s-s)<j.half+7))continue
        const p=street.at(s),edge=side>0?p.right:-p.left,x=p.x+p.nx*edge+tile.x,z=p.z+p.nz*edge+tile.z
        if(out.signs.some(q=>Math.hypot(q.x-x,q.z-z)<12)||out.signals.some(q=>Math.hypot(q.x-x,q.z-z)<14))continue
        const at=post(x,z,p.nx*side,p.nz*side,{dx:p.nz*sign,dz:-p.nx*sign},6)
        if(at)out.signs.push({...at,kind:cars.some(c=>c.side===side&&Math.abs(c.s-s)<22)?'parking':'standing',
          lean:(seedOf(at.x,at.z)%100/50-1)*.05})
      }
    }
  })
}
