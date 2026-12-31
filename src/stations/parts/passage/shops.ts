import {Mesh,ShapeUtils,Vector2,type Group,type Material} from 'three'
import {batchArtwork} from '../platforms/finishes.js'
import {Batch,type Point} from '../platforms/frame.js'
import {stocked} from './goods.js'
import {complete,type Steps} from '../../../core/works.js'
import {add,dist,mix,normal,sub,unit,type Plan} from '../access/passage.js'

/** Lit rooms behind glass, for shops that nobody enters. */
export type Trade='sweets'|'cafe'|'bakery'|'juice'|'sushi'|'clothes'|'flowers'|'phones'|'pharmacy'|'beauty'|'cobbler'|'kiosk'|'grocer'
export interface ShopRoom {
  /** On the lit sign. No real company. */
  name:string
  trade:Trade
  /** The colour of the sign and of the counter. */
  tone:number
  /** The glass, from one end to the other. */
  front:readonly Plan[]
  /** The inner walls, on from the last point of the glass back to its first. */
  back:readonly Plan[]
  /** Fewer and larger goods, for a room that is one of many. */
  simple?:boolean
  open?:boolean
}
interface Look {wall:number;floor:number;lamp:number;goods:readonly number[]}
const wood=0x8a6243,pale=0xd9d2c4,ink=0x17181b,steel=0xb9bcbc
const looks:Record<Trade,Look>={
  sweets:{wall:0xffe6ae,floor:0xdfbd8b,lamp:0xfff6dc,goods:[0xf6bf17,0xe6462d,0xf887ab,0x94b644,0x85355e,0xff8224]},
  cafe:{wall:0x7d5a43,floor:0x6d4c38,lamp:0xffd9a0,goods:[0xe9e2d2,0xb98a56,0x7a4a2c]},
  bakery:{wall:0xb58d63,floor:0x7a5a41,lamp:0xffd596,goods:[0xc98a45,0xe0ae66,0xa8672f,0xd99b52]},
  juice:{wall:0xe3d9a8,floor:0xb9b3a3,lamp:0xfff2c9,goods:[0xe8902c,0xd23f2e,0x7eb13c,0xf0c838]},
  sushi:{wall:0x4a3b33,floor:0x3d3733,lamp:0xffdba8,goods:[0xe9e4da,0xe07a4b,0x3c4a35]},
  clothes:{wall:0xd8d3ca,floor:0xa08a72,lamp:0xfff1da,goods:[0x2d3645,0x8c3b3b,0xcdbf9f,0x4e6350,0x777b84,0xb98a3f,0xe4e0d6]},
  flowers:{wall:0x9fae92,floor:0x8d8a82,lamp:0xfff0d2,goods:[0xd9466b,0xf0c545,0xf3eee4,0x9b5bb0,0xe8763a,0xc62d3a]},
  phones:{wall:0xe6e7e8,floor:0x9c9b98,lamp:0xf4f8ff,goods:[0x22252b,0x3d6fa8,0xb9bec6,0xd8653f]},
  pharmacy:{wall:0xe9efe9,floor:0xb9bcb8,lamp:0xf6fbff,goods:[0xf3f3f0,0x3f9a72,0xd9e4ec,0x4d86b8,0xe2b84a]},
  beauty:{wall:0xe6dcda,floor:0xa89a92,lamp:0xfff0e2,goods:[0xe7c3c0,0x2f2c33,0xc9a45d,0xf4efe8,0x9d6a83]},
  cobbler:{wall:0x8b6b4c,floor:0x6b5a4a,lamp:0xffe2b0,goods:[0x4a2f20,0x1f1c1c,0xc9a45d,0x8b8d90,0x7a4a2c]},
  kiosk:{wall:0xdfe3e6,floor:0xa9a7a2,lamp:0xf8fbff,goods:[0xd83a34,0xf1c232,0x2f74b5,0xf2efe6,0x3f9a54,0xe8812e]},
  grocer:{wall:0xe6e6df,floor:0xb0ada5,lamp:0xfbfcff,goods:[0xc9392f,0xf0b429,0x4b8f45,0x2f6cab,0xefe9da,0x8a4b2c,0xe57e2c]},
}
const SIGN=.44,BAY=1.45

const centre=(ring:readonly Plan[]):Plan=>[ring.reduce((n,p)=>n+p[0],0)/ring.length,ring.reduce((n,p)=>n+p[1],0)/ring.length]
const facing=(a:Plan,b:Plan,to:Plan):Plan=>{
  const n=normal(unit(a,b)),m=sub(to,mix(a,b,.5))
  return n[0]*m[0]+n[1]*m[1]<0?[-n[0],-n[1]]:n
}
const edges=(line:readonly Plan[])=>line.slice(1).map((b,i)=>[line[i],b] as const)
const longest=(list:readonly (readonly [Plan,Plan])[])=>list.reduce((m,e)=>dist(...e)>dist(...m)?e:m)
const within=(ring:readonly Plan[],[x,z]:Plan)=>ring.reduce((state,[a,b],i)=>{
  const [c,d]=ring[(i+ring.length-1)%ring.length]
  return (b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a?!state:state
},false)
/** Where the furniture of a shop stands. */
function layout({front,back,trade,open}:ShopRoom){
  const ring=[...front,...back],mid=centre(ring),walls=edges([front.at(-1)!,...back,front[0]])
  const main=longest(walls),show=longest(edges(front)),n=dist(...main),inward=facing(...main,mid)
  const food=trade==='cafe'||trade==='bakery'||trade==='juice'||trade==='sushi'
  /** Places in the room at a distance from the glass. */
  const spots=(gap:number,d:number)=>{
    const list:Plan[]=[]
    for(const e of edges(front)){
      const long=dist(...e),along=unit(...e),into=facing(...e,mid)
      for(let s=Math.min(gap*.6,long/2);s<Math.max(long-gap*.4,long*.51);s+=gap){
        const p=add(add(e[0],along,s),into,d)
        if(within(ring,p)&&!list.some(q=>dist(q,p)<gap*.85))list.push(p)
      }
    }
    return list
  }
  const start=Math.max(.3,n*.12),till=Math.min(2.4,n*.45)
  /** The counter along the main wall, and its distance from that wall. */
  const counter=food?{from:start,to:Math.min(n-.3,start+4.6),d:1}
    :trade==='flowers'?{from:n*.3,to:Math.min(n-.3,n*.3+2.2),d:.9}
    :trade==='clothes'||trade==='phones'?undefined:{from:n-till-.3,to:n-.3,d:1.1}
  // Guests need room to sit and pass between a table and the counter.
  const free=(p:Plan)=>{
    if(open&&dist(p,mix(...show,.5))<1.9)return false
    const [x,z]=sub(p,main[0]),[u,v]=unit(...main),along=x*u+z*v,off=x*inward[0]+z*inward[1]
    return !counter||off>counter.d+1.5||along<counter.from-.9||along>counter.to+.9
  }
  return {ring,mid,walls,main,show,inward,food,spots,counter,tables:food&&trade!=='juice'?spots(1.9,1.05).filter(free):[]}
}
const STOOL=.62,SEAT=.48
/** Somebody stands behind the counter, and guests sit at the tables. */
export function shopPlaces(room:ShopRoom){
  const {main,inward,counter,tables}=layout(room)
  return {
    staff:counter?[{at:add(add(main[0],unit(...main),counter.to-.7),inward,counter.d-.32),yaw:Math.atan2(-inward[0],-inward[1])}]:[],
    seats:tables.flatMap(p=>[{at:add(p,[0,1],STOOL),yaw:0,seat:SEAT},{at:add(p,[0,1],-STOOL),yaw:Math.PI,seat:SEAT}]),
  }
}

/** `base` is the floor and `top` the ceiling of the passage, above `base`. `frame` is the colour of the metal round the glass, and `pane` a glass that mirrors the hall before it. */
export function shopRooms(base:number,top:number,rich=true,glass=2.5,frame=ink,pane?:Material){
  let fine=rich
  const GLASS=glass,INSIDE=glass+.36
  const rooms:ShopRoom[]=[]
  let last=1
  const chance=()=>(last=last*48271%2147483647)/2147483647
  const pick=<T,>(from:readonly T[])=>from[Math.floor(chance()*from.length)]
  /** Draws in metres along an edge, away from the walkway or a wall, and up. */
  function framed(batch:Batch,a:Plan,b:Plan,inward:Plan){
    const along=unit(a,b),at=(s:number,h:number,d:number):Point=>{
      const p=add(add(a,along,s),inward,d)
      return [p[0],base+h,p[1]]
    }
    const quad=(s:number,t:number,l:number,h:number,d:number,colour:number,light=[1,1,1,1])=>
      batch.quad(at(s,l,d),at(t,l,d),at(t,h,d),at(s,h,d),colour,light)
    const flat=(s:number,t:number,h:number,d:number,e:number,colour:number,shade=1)=>
      batch.quad(at(s,h,d),at(t,h,d),at(t,h,e),at(s,h,e),colour,[shade,shade,shade,shade])
    /** A block without the side against the wall. */
    const block=(s:number,t:number,l:number,h:number,d:number,e:number,colour:number)=>{
      quad(s,t,l,h,d,colour,[.74,.74,.95,.95])
      quad(s,t,l,h,e,colour,[.66,.66,.88,.88])
      for(const u of [s,t])batch.quad(at(u,l,d),at(u,l,e),at(u,h,e),at(u,h,d),colour,[.55,.55,.78,.78])
      flat(s,t,h,d,e,colour,1.06)
      if(l>.4)flat(s,t,l,d,e,colour,.5)
    }
    return {at,quad,flat,block,length:dist(a,b)}
  }
  type Frame=ReturnType<typeof framed>
  /** Rows of the same thing, as shops put them. */
  function shelves(f:Frame,look:Look,levels:readonly number[],depth=.34,from=.12,to=f.length-.12){
    if(to-from<.5)return
    f.block(from,to,0,.1,0,depth,0x4a4744)
    f.quad(from,to,.1,(levels.at(-1)??1)+.36,.025,look.wall,[.5,.5,.72,.72])
    for(const [i,y] of levels.entries()){
      f.block(from,to,y-.03,y,0,depth,steel)
      const room=(levels[i+1]??y+.42)-y-.1
      const {goods,prices}=stocked(from+.02,to-.02,room,look.goods,chance,!fine)
      for(const {kind,x,wide,tall,deep,back,colour,label,lies} of goods){
        const front=depth-back,w=lies?tall:wide,t=lies?wide:tall,l=x-w/2,r=x+w/2
        if(!fine){f.quad(l,r,y,y+t,front,colour,[.78,.78,1.08,1.08]);continue}
        if(kind==='bottle'&&!lies){
          // A round body is brightest a little beside its middle.
          f.quad(l,x,y,y+t*.62,front,colour,[.55,1.1,1.15,.6]);f.quad(x,r,y,y+t*.62,front,colour,[1.1,.5,.55,1.15])
          f.quad(x-wide*.17,x+wide*.17,y+t*.62,y+t,front-.01,colour,[.7,.95,.95,.7])
          f.quad(x-wide*.19,x+wide*.19,y+t*.93,y+t,front-.006,label)
          f.quad(l+.004,r-.004,y+t*.16,y+t*.42,front+.003,label,[.7,.7,.95,.95])
          continue
        }
        const round=kind==='jar'||kind==='tin'
        f.quad(l,r,y,y+t,front,colour,round?[.6,1,1.06,.66]:[.74,.74,1.06,1.06])
        if(kind==='jar'&&!lies)f.quad(l-.002,r+.002,y+t*.84,y+t,front+.004,label,[.7,1,1,.7])
        else if(!lies)f.quad(l+w*.1,r-w*.1,y+t*.32,y+t*.62,front+.004,label,[.8,.8,.95,.95])
        if(y+t<1.6)f.flat(l,r,y+t,Math.max(.03,front-deep),front,colour,.9)
      }
      // The strip with the prices runs along the edge.
      f.quad(from,to,y-.034,y+.004,depth+.004,0xe9e8e2,[.8,.8,1,1])
      if(fine)for(const {x,wide,sale} of prices)f.quad(x-wide/2,x+wide/2,y-.032,y+.002,depth+.007,sale?0xe8c52a:0xfdfdfb)
    }
    for(const s of [from,to])f.block(s-.02,s+.02,0,(levels.at(-1)??1)+.36,0,depth,0x8d9091)
  }
  function counter(f:Frame,look:Look,tone:number,from:number,to:number,d:number,food:boolean){
    f.block(from,to,0,.9,d,d+.62,tone)
    f.block(from-.03,to+.03,.9,.95,d-.03,d+.66,wood)
    if(food){
      const end=from+(to-from)*.62
      // A lit case with trays.
      f.flat(from+.06,end,.99,d+.08,d+.6,0xfff0cd)
      f.quad(from+.06,end,.95,1.32,d+.06,0xe8d3ab)
      f.flat(from+.04,end+.02,1.33,d+.04,d+.6,0xcfd6d8)
      for(let s=from+.12;s<end-.12;s+=.15)for(const e of [.24,.42]){
        const c=pick(look.goods)
        f.block(s,s+.11,.99,1.05+.05*chance(),d+e,d+e+.1,c)
      }
    }
    // The till.
    f.block(to-.52,to-.2,.95,1.24,d+.2,d+.26,ink)
    f.quad(to-.5,to-.22,.98,1.22,d+.265,0x7fb0cf)
  }
  function boards(f:Frame,from:number,to:number,tone:number){
    for(let s=from;s<to-.9;s+=1){
      f.quad(s,s+.92,1.85,2.5,.03,ink)
      f.quad(s+.06,s+.5,2.36,2.43,.04,0xffd98f)
      for(let k=0;k<5;k++){
        const y=2.24-k*.075
        f.quad(s+.06,s+.36+.2*chance(),y,y+.022,.04,0xe9e2d2)
        f.quad(s+.76,s+.86,y,y+.022,.04,0xe9e2d2)
      }
    }
    f.quad(from,to,1.78,1.83,.04,tone)
  }
  const cone=(batch:Batch,[x,z]:Plan,low:number,high:number,r:number,q:number,colour:number,shade=1,n=fine?10:6)=>{
    for(let i=0;i<n;i++){
      const at=(k:number,s:number,y:number):Point=>[x+s*Math.cos(k*2*Math.PI/n),base+y,z+s*Math.sin(k*2*Math.PI/n)]
      const l=(k:number)=>shade*(.8+.2*Math.cos(k*2*Math.PI/n+.7))
      batch.quad(at(i,r,low),at(i+1,r,low),at(i+1,q,high),at(i,q,high),colour,[l(i),l(i+1),l(i+1),l(i)])
    }
  }
  function figure(batch:Batch,p:Plan,look:Look){
    const skin=0xe6ded2,coat=pick(look.goods),below=pick(look.goods)
    cone(batch,p,.15,.17,.2,.2,0x55524e)
    for(const [low,high,r,q,colour] of [[.17,.95,.1,.16,below],[.95,1.12,.17,.14,coat],[1.12,1.42,.14,.21,coat],[1.42,1.52,.21,.06,coat],
      [1.52,1.58,.06,.055,skin],[1.58,1.585,.055,0,wood]] as const)cone(batch,p,low,high,r,q,colour,1,fine?16:8)
  }
  function table(batch:Batch,p:Plan){
    cone(batch,p,0,.03,.22,.2,0x3b3a39)
    cone(batch,p,.03,.72,.035,.035,0x55524e)
    cone(batch,p,.72,.75,.34,.34,wood)
    cone(batch,p,.75,.751,.34,0,0xa9805a)
    cone(batch,add(p,[1,0],.1),.751,.84,.03,.04,0xf2ede2)
    for(const way of [[0,1],[0,-1]] as const){
      const q=add(p,way,STOOL)
      cone(batch,q,0,.44,.03,.03,0x3b3a39)
      cone(batch,q,.44,SEAT,.19,.19,0x2d2b2a)
      cone(batch,q,SEAT,SEAT+.001,.19,0,0x4a4541)
    }
  }
  function bouquet(batch:Batch,p:Plan,h:number,look:Look){
    cone(batch,p,h,h+.3,.11,.15,pick([0x9aa3a5,0x4a5157,0xb8854a]))
    cone(batch,p,h+.3,h+.46,.1,.2,0x3f6b3a)
    const colour=pick(look.goods)
    for(let i=0;i<(fine?9:4);i++){
      const a=i*2.4,r=.055*Math.sqrt(i)
      cone(batch,add(p,[Math.cos(a),Math.sin(a)],r),h+.46+.07*chance(),h+.58,.055,.02,i%4===3?0xf3eee4:colour,1,5)
    }
  }
  function pendant(batch:Batch,p:Plan,look:Look){
    cone(batch,p,2.12,INSIDE,.008,.008,ink,1,3)
    cone(batch,p,1.96,2.14,.17,.05,0x2a2726)
    cone(batch,p,1.955,1.96,.16,0,look.lamp,1.2)
  }

  function furnish(room:ShopRoom,batch:Batch){
    const {trade,tone}=room,look=looks[trade],{mid,walls,main,show,inward,food,spots,counter:desk,tables}=layout(room)
    const f=framed(batch,...main,inward),n=f.length,rest=walls.filter(e=>e!==main)
    const window=framed(batch,...show,facing(...show,mid)),wide=window.length
    const serve=()=>{if(desk)counter(f,look,tone,desk.from,desk.to,desk.d,food)}
    const around=(levels:readonly number[])=>{
      for(const e of rest)if(dist(...e)>1.1)shelves(framed(batch,...e,facing(...e,mid)),look,levels,.32,.4,dist(...e)-.1)
    }
    if(food&&desk){
      const {from,to}=desk
      if(room.open){
        // The seating bay has a lit wooden dado and a recessed drinks cabinet.
        f.quad(to+.18,n-.1,.1,1.08,.04,wood,[.52,.62,1,.96])
        for(let x=to+.21;x<n-.2;x+=.19)f.quad(x,x+.02,.1,1.08,.05,ink)
        f.quad(to+.18,n-.1,1.08,1.13,.05,look.lamp)
        shelves(f,look,[.28,.6,.92,1.24,1.56,1.88],.37,to+.25,Math.min(to+1.85,n-.1))
      }
      boards(f,from,to,tone)
      serve()
      shelves(f,look,[1.1,1.45],.24,from,from+Math.min(1.6,(to-from)/2))
      for(let s=from+.5;s<to;s+=1.1){const [x,,z]=f.at(s,0,1.3);pendant(batch,[x,z],look)}
      if(trade!=='juice')for(const p of tables){table(batch,p);pendant(batch,p,look)}
      else shelves(window,look,[.5],.3,.4,Math.min(wide-.4,2.2))
    }else if(trade==='clothes'){
      for(const e of [main,...rest]){
        const w=framed(batch,...e,facing(...e,mid))
        if(w.length<1.2)continue
        shelves(w,look,[1.95],.36,.3,w.length-.3)
        w.block(.3,w.length-.3,1.6,1.63,.3,.33,steel)
        for(let s=.4;s<w.length-.4;s+=fine?.07:.16){
          const long=.62+.3*chance()
          w.block(s,s+(fine?.035:.1),1.58-long,1.58,.12,.5,pick(look.goods))
        }
      }
      for(const p of spots(1.5,.5))figure(batch,p,look)
    }else if(trade==='flowers'){
      around([.5,1,1.5])
      for(const [h,d] of [[.02,.42],[.3,.78],[.62,1.12]] as const){
        window.block(.3,wide-.3,0,h,d-.17,d+.17,wood)
        for(const p of spots(.42,d))bouquet(batch,p,h,look)
      }
      serve()
    }else if(trade==='phones'){
      shelves(f,look,[.9,1.3,1.7],.2)
      for(const p of spots(2.1,1.1)){
        const q=framed(batch,add(p,[1,0],-.7),add(p,[1,0],.7),[0,1])
        q.block(0,1.4,.76,.82,-.35,.35,0xf0eee8)
        for(const s of [.08,1.32])q.block(s-.03,s+.03,0,.76,-.3,.3,0xd4d1c9)
        for(let s=.12;s<1.25;s+=.2)q.block(s,s+.075,.86,1.01,-.02,0,ink)
      }
    }else{
      const levels=trade==='beauty'?[.5,.85,1.2,1.55,1.9]:[.3,.72,1.14,1.56,1.98]
      shelves(f,look,levels)
      around(levels)
      serve()
      // Low shelves between the glass and the back wall.
      if(trade==='sweets'){
        for(const [a,b] of [[.14,wide*.31],[wide*.69,wide-.14]]){
          window.block(a,b,.02,.54,.12,.58,0xf6c223)
          for(let x=a;x<b-.22;x+=.25)for(let i=0;i<4;i++){
            const y=.54+i*.19,d=.13+i*.13
            window.block(x,x+.24,y,y+.13,d,d+.2,pick(look.goods))
            window.quad(x,x+.24,y+.11,y+.14,d-.005,0xf5ecd1)
            window.quad(x+.06,x+.18,y+.04,y+.095,d-.006,0x402c30)
            window.quad(x+.07,x+.15,y+.06,y+.076,d-.007,0xf6d688)
            window.flat(x,x+.24,y+.135,d+.01,d+.14,steel,.74)
          }
        }
      }else if(trade!=='cobbler')for(const p of spots(2.6,1.25)){
        const [u,v]=facing(...show,mid),low=framed(batch,add(p,unit(...show),-.8),add(p,unit(...show),.8),[-u,-v])
        shelves(low,look,[.2,.55,.9],.26,0,1.6)
        low.quad(0,1.6,.1,1.3,-.01,0xdad7cf)
      }
    }
  }

  /** The frames and signs go into `art`. Call `solid` before the walls are measured and `finish` after it. */
  function solid(art:Batch,group:Group){
    const panes=new Batch(p=>p)
    for(const {front,back,open} of rooms){
      const mid=centre([...front,...back]),bays=edges(front),show=longest(bays)
      for(const e of bays){
        const f=framed(art,...e,facing(...e,mid)),pane=framed(panes,...e,facing(...e,mid)),n=Math.max(1,Math.round(f.length/BAY)),w=f.length/n
        // Two leaves with handles stand in the middle of the longest side.
        const door=e===show&&n>1?Math.floor((n-1)/2):-9
        f.block(0,f.length,0,.02,-.03,.1,0x6d6a66)
        for(let i=0;i<n;i++){
          const leaf=i===door||(i===door+1&&(!open||n%2===0)),s=i*w,t=s+w
          if(open&&leaf){
            if(i===door)f.block(s-.025,s+.025,0,GLASS,-.03,.07,frame)
            continue
          }
          if(!leaf)f.block(s,t,.02,.16,-.02,.06,frame)
          f.block(s-.025,s+.025,0,GLASS,-.03,.07,frame)
          if(leaf){
            f.block(s+.03,t-.03,2.16,2.21,-.01,.05,frame)
            const h=i===door?t-.12:s+.12
            f.block(h-.018,h+.018,.8,1.5,-.09,-.05,0xd3d6d6)
          }
          pane.quad(s,t,leaf?.02:.16,GLASS,0,0x9db4bd,[.7,.9,1.25,1.05])
        }
        f.block(f.length-.025,f.length+.025,0,GLASS,-.03,.07,frame)
        f.block(-.02,f.length+.02,GLASS,GLASS+SIGN+.06,-.07,.1,frame)
        f.quad(0,f.length,GLASS+SIGN+.06,top,0,0xb4aa9c,[1.1,1.1,.72,.72])
      }
      for(const e of edges([front.at(-1)!,...back,front[0]]))framed(art,...e,facing(...e,mid)).quad(0,dist(...e),INSIDE,top,.02,ink)
    }
    const release=panes.finish(group,.07)
    const sheets=pane&&group.children.at(-1)
    if(pane&&sheets instanceof Mesh){(sheets.material as Material).dispose();sheets.material=pane}
    return release
  }
  /** The rooms behind the glass, one by one. */
  function* finishing(group:Group):Steps<()=>void>{
    const inside=new Batch(p=>p)
    for(const room of rooms){
      last=[...room.name].reduce((n,c)=>n*31+c.charCodeAt(0)&0x7fffffff,7)||1
      fine=rich&&!room.simple
      const {front,back,trade}=room,look=looks[trade],ring=[...front,...back],mid=centre(ring)
      const flat=(y:number,colour:number,shade:number)=>{
        for(const [a,b,c] of ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[])){
          const at=(i:number):Point=>[ring[i][0],base+y,ring[i][1]]
          inside.quad(at(a),at(b),at(c),at(c),colour,[shade,shade,shade,shade])
        }
      }
      flat(.008,look.floor,1)
      flat(INSIDE,0xe8e3d8,.86)
      for(const e of edges([front.at(-1)!,...back,front[0]])){
        const f=framed(inside,...e,facing(...e,mid))
        f.quad(0,f.length,0,INSIDE,.012,look.wall,[.72,.72,1.05,1.05])
        f.quad(0,f.length,0,.09,.02,0x3a3735)
      }
      const show=longest(edges(front)),w=framed(inside,...show,facing(...show,mid))
      for(let d=.75;d<6;d+=1.5)for(let s=.7;s<w.length;s+=1.5){
        const [x,,z]=w.at(s,0,d)
        if(within(ring,[x,z]))cone(inside,[x,z],INSIDE-.012,INSIDE-.01,.14,0,look.lamp,1.25)
      }
      furnish(room,inside)
      yield
    }
    const release=[yield* inside.finishing(group)]
    if(typeof document!=='undefined'){
      const width=1024,row=64,map=batchArtwork(width,row*rooms.length,c=>{
        for(const [i,{name,tone}] of rooms.entries()){
          c.fillStyle='#'+tone.toString(16).padStart(6,'0')
          c.fillRect(0,i*row,width,row)
          c.fillStyle='#fffaf0'
          c.textAlign='center'
          c.textBaseline='middle'
          c.font='600 42px Manrope,Arial,sans-serif'
          c.fillText(name,width/2,i*row+34)
        }
      })
      const lit=new Batch(p=>p,map)
      for(const [i,{front,back}] of rooms.entries()){
        const mid=centre([...front,...back])
        for(const e of edges(front)){
          const length=dist(...e)
          if(length<2.2)continue
          // On a long front the name comes back every eight metres.
          const n=Math.max(1,Math.round(length/8)),inward=facing(...e,mid),along=unit(...e)
          for(let k=0;k<n;k++){
            const w=Math.min(length/n-.1,5.6),middle=add(add(e[0],along,length*(k+.5)/n),inward,-.078)
            // Read from the walkway, from left to right.
            const right=inward[0]*along[1]-inward[1]*along[0]>0?1:-1
            const p=add(middle,along,-right*w/2),q=add(middle,along,right*w/2),y=base+GLASS+.03,use=w/7
            lit.quad([p[0],y,p[1]],[q[0],y,q[1]],[q[0],y+SIGN,q[1]],[p[0],y+SIGN,p[1]],0xffffff,[1,1,1,1],
              .5+use/2,1/rooms.length,1-(i+1)/rooms.length,.5-use/2)
          }
        }
      }
      release.push(yield* lit.finishing(group),()=>map.dispose())
    }
    return ()=>release.forEach(f=>f())
  }
  return {add:(room:ShopRoom)=>{rooms.push(room)},solid,finishing,finish:(group:Group)=>complete(finishing(group))}
}
