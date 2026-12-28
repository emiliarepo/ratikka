import {Box3,BufferAttribute,BufferGeometry,CanvasTexture,InstancedMesh,Mesh,MeshBasicMaterial,SRGBColorSpace,Triangle,Vector3,type Object3D} from 'three'
import {Batch,group,xyz,type LinePose,type Point} from '../../render/mesh.js'
import {inLobbyApproach} from './kivisto-plan.js'
import type {Berth} from './berths.js'
import type {Canopy} from './canopy.js'
import {LIST,ROW,WIDTH,drawBoard,drawDial,drawList,listed,status,type Departures} from './departures.js'
import type {Work} from './ground-cuts.js'
import type {Clock} from './stair-vault.js'
import {StationBatch,glowing} from './station-batch.js'

type Surface=(x:number,z:number,y:number)=>{y:number,blocked?:boolean,kind?:string}|null|undefined
interface Style {post:number,seat:number
  /** Lamp posts stand on round concrete. */
  foot?:true}
/** A place where something may stand, with the lowest roof above it. */
export interface Spot {berth:Berth,r:number,s:number,at:Point,box:Box3,hanging:Box3,blocked:boolean,crowded:boolean,roof:number
  /** The way the platform runs, for a spot whose board people read from both sides. */
  board?:{tx:number,tz:number,supports:[number,number]}
  /** A pillar stands between the board and somebody who reads it. */
  hidden?:boolean
  /** Metres from where the board hangs best. */
  aside?:number}

const wood=0x935e3b,red=0x9c3733,steel=0x8b9092
// Steel and seats from the station surveys listed in docs/ring-stations.md.
const styles:Partial<Record<string,Partial<Style>>>={
  Ilmala:{post:0x5b6b7c},Huopalahti:{post:0x3c6a58},'Pohjois-Haaga':{post:0x236e70,seat:red},
  Kannelmäki:{post:0x244882,seat:red},Pukinmäki:{post:0x48776b},Hiekkaharju:{post:0x9c9b96},
  Käpylä:{post:0x245893},Oulunkylä:{post:0x455158},Malmi:{post:0x2b5c93},Tapanila:{post:0x244e8a},Puistola:{post:0x203960},
  Kilo:{post:0x262b30,foot:true},Kauniainen:{post:0x262b30,foot:true},
  Koivuhovi:{post:0x262b30,foot:true},Tuomarila:{post:0x262b30,foot:true},
  Kera:{post:0x262b30,foot:true}
}
const styleOf=(name:string):Style=>({post:0x46525b,seat:wood,...styles[name]})

// Metres along a platform within which its own seats count.
const OWN=160
// Metres along the platform from the middle of the train, and how far each may move to find room.
const boards=[-34,-11,13,36],seats=[-46,-24,0,24,46],shifts=[0,1.5,-1.5,3,-3,4.5,-4.5,6,-6]
/** Metres between a departure board and the name boards. */
const APART=9
// Across the board, one support on the display and one on the clock.
const rods=[-.95,.78] as const
/** What a reader looks through: metres from a board, to each side of its middle, and between their eyes and the board. */
const READ=[-5,5] as const,ACROSS=.9,EYES=[1.7,2.65] as const
/** How far a board may move towards an edge of the platform when pillars stand along the middle. */
const ASIDE=[0,1.4,-1.4]
const REACH=150,POSTS=21,LIT=11,WAY=5

function lampPost(m:StationBatch,q:LinePose,{post,foot}:Style){
  const at:Point=[q.x,q.y,q.z]
  m.solid.whole(()=>{
    if(foot)m.solid.post(at,.27,.36,0xaba79e,.27,14)
    m.solid.post(at,.085,4.75,post,.055)
  })
  m.axis(q,0,4.8,0,1.5,.07,.2,post)
  m.glow.axis(q,0,4.745,0,1.36,.04,.15,glowing)
  m.lamp([q.x,q.y+4.6,q.z],15,85)
}

/** Lamp posts along the open ends of a platform where no train with passengers stops yet. Other platforms get theirs from `furnish`. */
export function openLamps({axis:[a,b],name}:Pick<Canopy,'axis'|'name'>,surface:(x:number,z:number,y:number)=>{y:number}|null|undefined,ways:readonly Point[],m:StationBatch){
  const length=Math.hypot(b[0]-a[0],b[2]-a[2]),p={x:a[0],y:a[1],z:a[2],tx:(b[0]-a[0])/length,tz:(b[2]-a[2])/length}
  for(const [from,step] of [[0,-1],[length,1]])for(let d=LIT;d<REACH;d++){
    const s=from+step*d,width=[]
    for(let r=-9;r<=9;r+=.5){
      const [x,,z]=xyz(p,r,0,s)
      if(surface(x,z,p.y))width.push(r)
    }
    if(width.length<7)continue
    const [x,,z]=xyz(p,(width[0]+width[width.length-1])/2,0,s),hit=surface(x,z,p.y)
    if(!hit||ways.some(w=>Math.hypot(w[0]-x,w[2]-z)<WAY)||m.lamps.some(l=>Math.abs(l[1]-hit.y)<7&&Math.hypot(l[0]-x,l[2]-z)<(l[1]>hit.y+4.4?POSTS-.5:LIT)))continue
    lampPost(m,{...p,x,y:hit.y,z},styleOf(name))
  }
}

/** Metres from the track to both edges of the deck beside it, or nothing where nobody can stand. */
type Strip=readonly [edge:number,far:number]
function stripOf(berth:Berth,s:number,surface:Surface):Strip|undefined{
  const pose=berth.at(s)
  const deck=(r:number)=>{
    const [x,y,z]=xyz(pose,berth.side*r),hit=surface(x,z,y+.5)
    return hit?.kind==='platform'&&Math.abs(hit.y-y-.5)<1.1?hit:undefined
  }
  let edge=1.3
  while(edge<3.4&&!deck(edge))edge+=.1
  if(edge>=3.4)return
  // Leave out the strip behind a screen.
  let far=edge
  for(let at=edge;at<edge+18;at+=.25){
    const hit=deck(at)
    if(!hit)break
    if(!hit.blocked)far=at
  }
  return [edge,far]
}
/** The line on a strip along which furniture stands, in metres from the track. */
function lineOn([edge,far]:Strip,back:number,aside=0){
  const width=far-edge
  if(width<(back>1?1.9:2.4))return
  const middle=width>5.2?(edge+far)/2:Math.max(far-back,edge+1.3),r=middle+aside
  return aside&&(r<edge+1.55||r>far-1.55)?undefined:r
}

/** One picture for a whole station: a row for each track, the clock face, and the list for the ways in. */
function picture(berths:readonly Berth[],list:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=WIDTH;canvas.height=ROW*(berths.length+1)+(list?LIST:0)
  const c=canvas.getContext('2d')
  if(!c)throw Error('Departure displays require a 2D canvas context')
  drawDial(c,0,berths.length*ROW)
  const map=new CanvasTexture(canvas),shown=[...berths.map(()=>''),'']
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return {map,height:canvas.height,show(departures:Departures|undefined,time:number){
    berths.forEach((berth,i)=>{
      const train=departures?.(berth,time)[0],key=train?JSON.stringify([train,status(train)]):'-'
      if(key===shown[i])return
      shown[i]=key
      drawBoard(c,i*ROW,berth,train)
      map.needsUpdate=true
    })
    if(!list)return
    const trains=departures?listed(berths,departures,time):[],key=JSON.stringify(trains.map(t=>[t,status(t)]))
    if(key===shown[berths.length])return
    shown[berths.length]=key
    drawList(c,(berths.length+1)*ROW,trains)
    map.needsUpdate=true
  }}
}

// The spots are sorted into squares of the ground this many metres wide.
const CELL=4
/** Spots and triangles to look at before others get their turn. */
const TURN=60000
/** Strips of a platform to measure in one go. */
const STRIPS=8
const cell=(v:number)=>Math.floor(v/CELL)

/** Find what already stands near the spots, and the seats that are there. */
export function* survey(root:Object3D,spots:readonly Spot[]):Work<Point[]>{
  const found:Point[]=[],all=new Box3(),triangle=new Triangle(),bounds=new Box3(),centre=new Vector3()
  const view=new Box3(new Vector3(-ACROSS,EYES[0],READ[0]),new Vector3(ACROSS,2.36,READ[1]))
  // In the last metre the sightline rises past the bottom of the display to the text.
  const text=new Box3(new Vector3(.42-.8,2.36,-1),new Vector3(.42+.8,EYES[1],1)),turned=new Triangle()
  // Keep one reference per spot. Most of a station is roof or floor, where
  // only the supports directly over a spot can matter.
  const columns=new Map<number,Map<number,Spot[]>>()
  let low=Infinity,high=-Infinity,top=-Infinity,reach=1
  for(const spot of spots){
    all.union(spot.box)
    const {at:[x,y,z],box,hanging}=spot
    low=Math.min(low,y);high=Math.max(high,y)
    top=Math.max(top,box.max.y,hanging.max.y)
    for(const b of [box,hanging])reach=Math.max(reach,x-b.min.x,b.max.x-x,z-b.min.z,b.max.z-z)
    const i=cell(x),k=cell(z)
    let column=columns.get(i)
    if(!column)columns.set(i,column=new Map())
    const list=column.get(k)
    if(list)list.push(spot)
    else column.set(k,[spot])
  }
  all.expandByVector(new Vector3(10,0,10));all.max.y+=9
  const {min,max}=all,close:Spot[]=[]
  const sight=Math.hypot(ACROSS,READ[1])
  let work=0
  root.updateMatrixWorld(true)
  const meshes:Mesh[]=[]
  root.traverse(o=>{if(o instanceof Mesh&&!(o instanceof InstancedMesh))meshes.push(o)})
  for(const o of meshes){
    const geometry:unknown=o.geometry
    if(!(geometry instanceof BufferGeometry))continue
    const position:unknown=geometry.attributes.position,{index}=geometry
    if(!(position instanceof BufferAttribute))continue
    yield
    // Place every corner once. Most triangles are nowhere near a spot and need no more than this.
    const p=new Float64Array(position.count*3),e=o.matrixWorld.elements
    for(let i=0;i<position.count;i++){
      if(i%3000===2999)yield
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i),w=1/(e[3]*x+e[7]*y+e[11]*z+e[15])
      p[3*i]=(e[0]*x+e[4]*y+e[8]*z+e[12])*w
      p[3*i+1]=(e[1]*x+e[5]*y+e[9]*z+e[13])*w
      p[3*i+2]=(e[2]*x+e[6]*y+e[10]*z+e[14])*w
    }
    const count=index?.count??position.count
    for(let i=0;i<count;i+=3){
      if(++work>TURN){work=0;yield}
      const a=3*(index?.getX(i)??i),b=3*(index?.getX(i+1)??i+1),c=3*(index?.getX(i+2)??i+2)
      const x0=Math.min(p[a],p[b],p[c]),x1=Math.max(p[a],p[b],p[c])
      if(x1<min.x||x0>max.x)continue
      const z0=Math.min(p[a+2],p[b+2],p[c+2]),z1=Math.max(p[a+2],p[b+2],p[c+2])
      if(z1<min.z||z0>max.z)continue
      const y0=Math.min(p[a+1],p[b+1],p[c+1]),y1=Math.max(p[a+1],p[b+1],p[c+1])
      if(y1<min.y||y0>max.y)continue
      const flat=y1-y0<.02
      let seat=flat&&y0-low>.38&&y0-high<.58&&x1-x0+z1-z0<6
      const reader=y1>low+EYES[0]&&y0<high+EYES[1]
      // Read a sign from either end. Look for an existing bench within ten metres.
      // Above the fixtures only the two suspension rods and the post itself matter.
      const margin=seat?10:reader?Math.max(sight,reach):y0>top?1:reach
      close.length=0
      const u1=cell(Math.min(max.x,x1+margin)),v0=cell(Math.max(min.z,z0-margin)),v1=cell(Math.min(max.z,z1+margin))
      for(let u=cell(Math.max(min.x,x0-margin));u<=u1;u++){
        const column=columns.get(u)
        if(!column)continue
        for(let v=v0;v<=v1;v++){
          const list=column.get(v)
          if(list)close.push(...list)
        }
      }
      if(!close.length)continue
      work+=close.length*4
      triangle.a.fromArray(p,a);triangle.b.fromArray(p,b);triangle.c.fromArray(p,c)
      bounds.min.set(x0,y0,z0);bounds.max.set(x1,y1,z1)
      for(const spot of close){
        const {box,at:[x,y,z]}=spot
        if(x0>x+margin||x1<x-margin||z0>z+margin||z1<z-margin)continue
        const above=y0-y
        if(seat&&above>.38&&above<.58){
          seat=false
          triangle.getMidpoint(centre)
          if(!found.some(([u,,w])=>Math.hypot(u-centre.x,w-centre.z)<1))found.push([centre.x,centre.y,centre.z])
        }
        if(!spot.blocked&&bounds.intersectsBox(box)&&box.intersectsTriangle(triangle))spot.blocked=true
        if(!spot.crowded&&bounds.intersectsBox(spot.hanging)&&spot.hanging.intersectsTriangle(triangle))spot.crowded=true
        if(spot.board&&!spot.hidden&&y1>y+EYES[0]&&y0<y+EYES[1]){
          const {tx:a,tz:b}=spot.board
          for(const [from,to] of [[triangle.a,turned.a],[triangle.b,turned.b],[triangle.c,turned.c]])
            to.set((from.x-x)*b-(from.z-z)*a,from.y-y,(from.x-x)*a+(from.z-z)*b)
          if(view.intersectsTriangle(turned)||text.intersectsTriangle(turned))spot.hidden=true
        }
        if(spot.board&&y1>y+2.94&&x0<=x+1&&x1>=x-1&&z0<=z+1&&z1>=z-1){
          const {tx,tz,supports}=spot.board
          for(let j=0;j<rods.length;j++){
            const h=under(triangle,x-tz*rods[j],z+tx*rods[j])
            if(h!==undefined&&h>y+2.94)supports[j]=Math.min(supports[j],h)
          }
        }
        if(!spot.board&&y1>y+2.4&&x0<=x&&x1>=x&&z0<=z&&z1>=z){
          const h=under(triangle,x,z)
          if(h!==undefined&&h>y+2.4)spot.roof=Math.min(spot.roof,h)
        }
      }
    }
  }
  return found
}
function under({a,b,c}:Triangle,x:number,z:number){
  const u=b.x-a.x,v=b.z-a.z,r=c.x-a.x,s=c.z-a.z,det=u*s-r*v
  if(Math.abs(det)<1e-6)return
  const t=((x-a.x)*s-(z-a.z)*r)/det,w=((z-a.z)*u-(x-a.x)*v)/det
  if(t>=0&&w>=0&&t+w<=1)return a.y+t*(b.y-a.y)+w*(c.y-a.y)
}

/**
 * Put clocks, departure displays, benches, bins and lamp posts on the platforms of one station.
 * They keep clear of the finished station in `root` and of furniture it already has.
 */
export function* furnish(berths:readonly Berth[],root:Object3D,surface:Surface,lamps:StationBatch['lamps'],own:readonly Point[]=[],dials:readonly Clock[]=[],names:readonly Point[]=[],screens:readonly Clock[]=[],
    /** Displays hang from a roof up to this high above the platform. Under a higher one they stand on posts. */
    hang=6.5){
  const details=group('Laiturikalusteet'),m=new StationBatch(),faces=new Batch(),uv:number[]=[]
  /** Where something stands on the floor. */
  const placed:Point[]=[]
  const clocks:Clock[]=[]
  /** The strips measured so far. Nothing new stands on the platforms while places are gathered. */
  const strips=new Map<Berth,Map<number,Strip|undefined>>(berths.map(berth=>[berth,new Map()]))
  let looks=0
  /** Whether enough strips are measured for now. Every pause of a station costs a picture of its own when time is short. */
  const enough=()=>looks>=STRIPS&&!(looks=0)
  function stripAt(berth:Berth,s:number){
    const known=strips.get(berth)
    if(known?.has(s))return known.get(s)
    const strip=stripOf(berth,s,surface)
    looks++
    known?.set(s,strip)
    return strip
  }
  function spot(berth:Berth,s:number,l:number,w:number,back=.5,aside=0):Spot|undefined{
    const strip=stripAt(berth,s),r=strip&&lineOn(strip,back,aside)
    if(r===undefined)return
    const pose=berth.at(s),[x,,z]=xyz(pose,berth.side*r),hit=surface(x,z,pose.y+.5)
    if(!hit||hit.blocked)return
    // Leave room at stairs, lifts and doors.
    for(const d of [-2.4,-1.2,1.2,2.4]){
      const [u,,v]=xyz(pose,berth.side*r,0,d),near=surface(u,v,hit.y)
      if(near?.kind!=='platform'||near.blocked)return
    }
    const a=Math.abs(pose.tx)*l+Math.abs(pose.tz)*w,b=Math.abs(pose.tz)*l+Math.abs(pose.tx)*w
    const box=new Box3(new Vector3(x-a,hit.y+.14,z-b),new Vector3(x+a,hit.y+2.3,z+b))
    const c=Math.abs(pose.tz)*1.35+.12,d=Math.abs(pose.tx)*1.35+.12
    return {berth,r,s,at:[x,hit.y,z],box,blocked:false,crowded:false,roof:Infinity,
      hanging:new Box3(new Vector3(x-c,hit.y+2.36,z-d),new Vector3(x+c,hit.y+2.94,z+d))}
  }
  const wanted={boards:[] as Spot[][],seats:[] as Spot[][],posts:[] as Spot[]}
  for(const berth of berths){
    for(const s of boards){
      const places:Spot[]=[]
      for(const aside of ASIDE)for(const d of shifts){
        const place=spot(berth,s+d,.3,.3,1.55,aside),{tx,tz}=berth.at(s+d)
        if(place&&(berth.name!=='Kivistö'||!inLobbyApproach(place.at[0],place.at[2])))places.push({...place,board:{tx,tz,supports:[Infinity,Infinity]},aside:Math.abs(aside)})
        if(enough())yield
      }
      wanted.boards.push(places)
    }
    for(const s of seats){
      const places:Spot[]=[]
      for(const d of shifts){
        const place=spot(berth,s+d,1.5,.42)
        if(place&&(berth.name!=='Kivistö'||!inLobbyApproach(place.at[0],place.at[2])))places.push(place)
        if(enough())yield
      }
      wanted.seats.push(places)
    }
    for(let s=-REACH;s<=REACH;s+=POSTS/3){
      const place=spot(berth,s,.3,.3)
      if(place)wanted.posts.push(place)
      yield
    }
  }
  const existing=yield* survey(root,[...wanted.boards.flat(),...wanted.seats.flat(),...wanted.posts])
  // Keep the way to every stair, ramp and lift open.
  function* inWay([x,y,z]:Point):Work<boolean>{
    for(let r=1;r<=WAY;r++){
      yield
      for(let i=0;i<16;i++){
        const hit=surface(x+r*Math.cos(i*Math.PI/8),z+r*Math.sin(i*Math.PI/8),y)
        if(hit&&hit.kind!=='platform')return true
      }
    }
    return false
  }
  /** The first spot that suits. What stands on the floor also keeps out of the way. */
  function* choose(options:readonly Spot[],suits:(o:Spot)=>boolean,floor:(o:Spot)=>boolean):Work<Spot|undefined>{
    for(const o of options)if(suits(o)&&(!floor(o)||!o.blocked&&!(yield* inWay(o.at))))return o
    return undefined
  }
  const taken=(p:Point,gap:number)=>placed.some(o=>Math.hypot(o[0]-p[0],o[2]-p[2])<gap)
  const row=new Map(berths.map((b,i)=>[b,i]))
  function picturePart(centre:Point,right:[number,number],w:number,h:number,u0:number,u1:number,line:number,tall=ROW){
    const [x,y,z]=centre,[a,b]=right
    const at=(s:number,t:number):Point=>[x+a*s*w/2,y+t*h/2,z+b*s*w/2]
    faces.quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),0xffffff)
    // In pixels from the top. The size of the picture is known once all parts are.
    const high=line*ROW,low=high+tall
    uv.push(u0,low,u1,low,u1,high,u0,high)
  }
  const heads:Point[]=[]
  /** How near a name board hangs in the same view. Further away than this both can be read. */
  const beside=({at:[x,y,z]}:Spot)=>names.reduce((d,n)=>Math.abs(n[1]-y-2.8)<1.5?Math.min(d,Math.hypot(n[0]-x,n[2]-z)):d,APART)
  const onPost=(o:Spot)=>!o.board||Math.max(...o.board.supports)>=o.at[1]+hang
  for(const spots of wanted.boards){
    const options=spots.toSorted((a,b)=>(a.aside??0)-(b.aside??0)||beside(b)-beside(a))
    const place=yield* choose(options,
      o=>!o.crowded&&!o.hidden&&!heads.some(h=>Math.hypot(h[0]-o.at[0],h[2]-o.at[2])<9),onPost)
    if(!place)continue
    const {berth,at:[x,y,z],board}=place,pose=berth.at(place.s),q={...pose,x,y,z},{post}=styleOf(berth.name)
    heads.push(place.at)
    if(board&&!onPost(place)){
      for(let j=0;j<rods.length;j++){
        const top=board.supports[j]-y
        m.axis(q,rods[j],(2.93+top)/2,0,.045,top-2.93,.045,post)
      }
    }else{
      m.solid.post([x,y,z],.07,2.93,post)
      placed.push(place.at)
    }
    m.axis(q,-.42,2.65,0,1.66,.46,.13,0x1b2c55)
    m.axis(q,.78,2.65,0,.56,.56,.13,0x22282c)
    m.axis(q,-.095,2.905,0,2.31,.05,.08,post)
    // Tracks on both sides of an island share a display: each face shows its nearest track.
    const other=berths.find(b=>b!==berth&&b.name===berth.name&&near(b,x,z)<12&&near(b,x,z)>1)
    for(const way of [-1,1]){
      const out:[number,number]=[pose.tx*way,pose.tz*way],right:[number,number]=[out[1],-out[0]]
      const shift=(r:number):Point=>{const [a,b,c]=xyz(q,r,2.65,way*.07);return [a,b,c]}
      picturePart(shift(-.42),right,1.6,.4,0,1,row.get(way<0?berth:other??berth)??0)
      picturePart(shift(.78),right,.5,.5,0,ROW/WIDTH,berths.length)
      clocks.push({centre:shift(.78),right,out,size:.5})
    }
  }
  yield
  for(const options of wanted.seats){
    const place=yield* choose(options,o=>!taken(o.at,3.2)&&!existing.some(([x,h,z])=>Math.abs(h-o.at[1])<1&&Math.hypot(x-o.at[0],z-o.at[2])<9),()=>true)
    if(!place)continue
    const {berth,at:[x,y,z]}=place,pose=berth.at(place.s),q={...pose,x,y,z},{post,seat}=styleOf(berth.name)
    // A station with seats of its own on this platform only gets the bin.
    const seated=own.some(([u,h,v])=>Math.abs(h-y)<1.5&&Math.abs((v-z)*pose.tx-(u-x)*pose.tz)<9&&Math.abs((u-x)*pose.tx+(v-z)*pose.tz)<OWN)
    if(!seated){
      const back=berth.side*.2
      m.solid.whole(()=>{
        for(let i=0;i<4;i++)m.solid.axis(q,back-Math.sign(back)*.115*(i+.5),.45,0,.095,.04,1.84,seat)
        for(const h of [.66,.8])m.solid.axis(q,back+Math.sign(back)*.03,h,0,.035,.105,1.84,seat)
        for(const s of [-.7,.7]){
          m.solid.axis(q,0,.215,s,.36,.43,.05,post)
          m.solid.axis(q,back+Math.sign(back)*.055,.62,s,.04,.5,.05,post)
        }
      })
      placed.push(place.at)
    }
    const [u,,v]=xyz(q,0,0,1.32)
    m.solid.whole(()=>{
      m.solid.post([u,y-.02,v],.17,.1,post,.17,10)
      m.solid.post([u,y+.08,v],.19,.72,steel,.2,10)
      m.solid.post([u,y+.8,v],.21,.05,post,.21,10)
    })
    placed.push([u,y,v])
  }
  yield
  for(const {berth,at,s,blocked,roof} of wanted.posts){
    const [x,y,z]=at
    if(blocked||roof<Infinity||taken(at,2.4))continue
    if([...lamps,...m.lamps].some(l=>Math.abs(l[1]-y)<7&&Math.hypot(l[0]-x,l[2]-z)<LIT+(l[1]>y+4.4?POSTS-LIT-.5:0))||(yield* inWay(at)))continue
    lampPost(m,{...berth.at(s),x,y,z},styleOf(berth.name))
    placed.push(at)
  }
  yield
  // Clocks that belong to the building.
  for(const clock of berths.length?dials:[]){
    picturePart(clock.centre,clock.right,clock.size,clock.size,0,ROW/WIDTH,berths.length)
    clocks.push(clock)
  }
  if(berths.length)for(const {centre,right,size} of screens)picturePart(centre,right,size,size*LIST/WIDTH,0,1,berths.length+1,LIST)
  const board=uv.length?picture(berths,screens.length>0):undefined
  if(board)for(let i=1;i<uv.length;i+=2)uv[i]=1-uv[i]/board.height
  const print=board&&new MeshBasicMaterial({map:board.map}),ink=new MeshBasicMaterial({color:0x16191b})
  if(print){
    const mesh=faces.mesh(print,'Näytöt ja kellot')
    mesh?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
    if(mesh)details.add(mesh)
  }
  const hands=new BufferGeometry(),corners=new BufferAttribute(new Float32Array(clocks.length*24),3),order:number[]=[]
  for(let i=0;i<clocks.length*2;i++)order.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3)
  hands.setAttribute('position',corners);hands.setIndex(order)
  if(clocks.length){
    const mesh=new Mesh(hands,ink)
    mesh.name='Viisarit'
    // The clocks are spread along the platform, and are hidden with the station.
    mesh.frustumCulled=false
    details.add(mesh)
  }
  let minute=-1,source:Departures|undefined
  /** Set the clocks, and put the next train on every board. */
  function update(time:number,departures?:Departures){
    const now=Math.floor(time/60)
    if(now===minute&&departures===source)return
    minute=now
    source=departures
    board?.show(departures,time)
    let n=0
    for(const {centre:[x,y,z],right:[a,b],out:[c,d],size} of clocks){
      for(const [turn,length,half] of [[now/720,.125,.014],[now/60,.19,.009]]){
        const angle=turn*Math.PI*2,sin=Math.sin(angle),cos=Math.cos(angle)
        for(const [u,v] of [[-half,-.03],[half,-.03],[half,length],[-half,length]]){
          const k=size*2,across=k*(u*cos+v*sin),up=k*(v*cos-u*sin)
          corners.setXYZ(n++,x+a*across+c*.008,y+up,z+b*across+d*.008)
        }
      }
    }
    corners.needsUpdate=true
  }
  update(12*3600)
  details.userData.count={displays:heads.length,solids:placed.length,lamps:m.lamps.length}
  return {details,batch:m,standing:m.solid.rounded(),
    update,
    dispose(){hands.dispose();ink.dispose();print?.dispose();board?.map.dispose()}}
}

/** Metres from a point to the track of a berth, near its stop. */
function near(berth:Berth,x:number,z:number){
  let best=Infinity
  for(let s=-60;s<=60;s+=5){
    const p=berth.at(s)
    best=Math.min(best,Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz)+Math.max(0,Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)-3))
  }
  return best
}
