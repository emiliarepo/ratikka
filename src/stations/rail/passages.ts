import {platformPaint} from '../../render/platform-light.js'
import {BufferAttribute,BufferGeometry,LinearMipmapLinearFilter,Mesh,RepeatWrapping,ShapeUtils,SRGBColorSpace,Vector2,type Group,type Material} from 'three'
import {drawnPicture} from '../../render/drawn.js'
import {Batch,xyz,type LinePose,type Point} from '../../render/mesh.js'
import type {Cut} from './ground-cuts.js'
import {roomLight} from '../../render/room-light.js'
import {heightOn} from './platform-ground.js'
import {glowing,type StationBatch} from './station-batch.js'

/** Rooms under a railway, as data: the corners of the floor, what is open, and how it looks. */
export interface Room {
  id:string
  /** Corners of the floor in order round the room, each with its height. */
  rim:readonly Point[]
  /** Sides without a wall, each by its first corner: another room, a stair or the open air goes on there.
   * With a height, a wall hangs over the opening, from the ceiling up to there.
   * Railings and windows stop people, but not the view. */
  open?:Readonly<Record<number,number|true|'rail'|'window'>>
  /** From the floor to the ceiling, or how high the walls of a room without a ceiling reach (N2000). */
  height:number|{walls:number}
  finish:Finish
  /** Walls with tiles of their own, each by its first corner. */
  clad?:Readonly<Record<number,Tiles>>
  /** The side that the tiles follow, by its first corner. Without it, the longest one. */
  along?:number
  /** Rows of lamps in the ceiling. */
  lamps?:readonly (readonly [from:Flat,to:Flat])[]
  pillars?:readonly Pillar[]
  /** Part of the floor in its own colour, such as a cycle lane with a pale edge or a narrow guide strip. */
  lanes?:readonly {line:readonly [Flat,Flat],width:number,colour:number}[]
}
type Flat=readonly [x:number,z:number]
export interface Pillar {
  at:Flat
  /** Along the room and across it. Round without a second one. */
  size:readonly [along:number,across?:number]
  /** The way it points. */
  towards?:Flat
  colour:number
  /** Tiles around a round one. */
  tiles?:Tiles
  /** Round pictures on the side that faces this point. */
  disc?:{colour:number,towards:Flat,r:number}
}

/** Tiles or stones, in rows that repeat. */
export interface Tiles {
  /** Metres. */
  size:readonly [wide:number,high:number]
  joint:string
  /** One colour for each row or column of the pattern. */
  rows?:readonly string[],columns?:readonly string[]
  /** Rows of single tiles that repeat, a letter for each tile, and the colour of each letter. */
  pattern?:readonly string[],inks?:Readonly<Record<string,string>>
  /** How much single tiles differ, of 255. */
  grain?:number
}
export interface Finish {floor:Tiles,wall:Tiles,lamp?:'pair'|'line'
  /** A colour, or a grid of slats. */
  ceiling:number|Tiles
  /** The steel around its windows. */
  frame?:number}

/** A person needs this much room beside a wall. */
const CLEAR=.28
/** The structure over a ceiling. The ground above it stays. */
const ROOF=.35
/** The ground over a sloping room is measured in parts this long. */
const PART=5
/** The low wall under a window. */
const SILL=.5
const PIXELS=512

function tilePicture({size:[w,h],joint,rows=['#999'],columns,pattern,inks={},grain=10}:Tiles){
  // The picture repeats after whole tiles in both directions.
  const wide=pattern?.[0].length??columns?.length??1,tall=pattern?.length??(columns?1:rows.length)
  const across=wide*Math.max(1,Math.ceil(4/wide)),down=tall*Math.max(1,Math.ceil(4/tall))
  const map=drawnPicture(PIXELS,PIXELS,c=>{
    const a=PIXELS/across,b=PIXELS/down
    let seed=11
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32
    c.fillStyle=joint
    c.fillRect(0,0,PIXELS,PIXELS)
    for(let j=0;j<down;j++)for(let i=0;i<across;i++){
      const g=(PIXELS*.012*Math.min(1,.3/Math.min(w,h)))/2,shade=random()*2-1
      c.fillStyle=pattern?inks[pattern[j%tall][i%wide]]??joint:columns?columns[i%columns.length]:rows[j%rows.length]
      c.fillRect(i*a+g,j*b+g,a-2*g,b-2*g)
      c.fillStyle=shade>0?`rgba(255,255,255,${shade*grain/255})`:`rgba(0,0,0,${-shade*grain/255})`
      c.fillRect(i*a+g,j*b+g,a-2*g,b-2*g)
    }
  })
  map.wrapS=map.wrapT=RepeatWrapping
  map.minFilter=LinearMipmapLinearFilter
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  return {map,wide:across*w,high:down*h}
}

/** Faces with a picture that is measured in metres. */
export class Clad {
  private p:number[]=[]
  private uv:number[]=[]
  private i:number[]=[]
  constructor(private readonly wide:number,private readonly high:number,readonly name=''){}
  corner([x,y,z]:Point,u:number,v:number){
    this.p.push(x,y,z)
    this.uv.push(u/this.wide,v/this.high)
    return this.p.length/3-1
  }
  face(a:number,b:number,c:number){this.i.push(a,b,c)}
  add(root:Group,material:Material,name:string){
    if(!this.i.length)return
    const g=new BufferGeometry()
    g.setAttribute('position',new BufferAttribute(new Float32Array(this.p),3))
    g.setAttribute('uv',new BufferAttribute(new Float32Array(this.uv),2))
    g.setIndex(this.i)
    g.computeVertexNormals()
    const mesh=new Mesh(g,material)
    mesh.name=name
    mesh.userData.dispose=()=>g.dispose()
    root.add(mesh)
    return mesh
  }
}

/** Tiles on walls and floors that belong to no room. Each kind of tile has one picture and one draw. */
export class TileSheets {
  private readonly laid=new Map<Tiles,{clad:Clad,map:ReturnType<typeof tilePicture>['map'],top?:number}>()
  private readonly materials:Material[]=[]
  /** `uv` is where each corner lies in metres of the pattern. Under `top` lamps light the tiles evenly. */
  quad(tiles:Tiles,corners:readonly Point[],uv:readonly (readonly number[])[],top?:number){
    let known=this.laid.get(tiles)
    if(!known){
      const {map,wide,high}=tilePicture(tiles)
      this.laid.set(tiles,known={clad:new Clad(wide,high,'Laatoitus'),map,...top!==undefined&&{top}})
    }
    const {clad}=known,[a,b,c,d]=corners.map((p,i)=>clad.corner(p,uv[i][0],uv[i][1]))
    clad.face(a,b,c);clad.face(a,c,d)
  }
  add(root:Group){
    for(const {clad,map,top} of this.laid.values()){
      const plain=platformPaint({vertexColors:false,map}),material=top===undefined?plain:roomLight(plain,top,.5,.4)
      this.materials.push(material)
      clad.add(root,material,clad.name)
    }
  }
  dispose(){
    for(const material of this.materials)material.dispose()
    for(const {map} of this.laid.values())map.dispose()
  }
}

/** The direction of the side that the tiles follow. */
export function roomPose({rim,along}:Pick<Room,'rim'|'along'>):LinePose{
  let best:LinePose={x:0,y:0,z:0,tx:1,tz:0},length=0
  rim.forEach((a,i)=>{
    const b=rim[(i+1)%rim.length],dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)
    if(along===undefined?d>length:i===along){length=d;best={x:a[0],y:0,z:a[2],tx:dx/d,tz:dz/d}}
  })
  return best
}
const frame=(p:LinePose,[x,,z]:Point)=>({s:(x-p.x)*p.tx+(z-p.z)*p.tz,r:(z-p.z)*p.tx-(x-p.x)*p.tz})
const flat=([x,z]:Flat):Point=>[x,0,z]

/** Metres from a point to a side of the room. */
function aside(a:Point,b:Point,x:number,z:number){
  const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)))
  return Math.hypot(a[0]+t*dx-x,a[2]+t*dz-z)
}

/** A glass wall between posts, over a low wall. The heights at both ends are those of the floor. */
export function windows(a:Point,b:Point,height:number,m:Batch,glass:Batch,frame=0x4a5257){
  const length=Math.hypot(b[0]-a[0],b[2]-a[2]),n=Math.max(1,Math.round(length/2.4))
  const at=(t:number,h:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+h,a[2]+(b[2]-a[2])*t]
  m.quad(at(0,-.02),at(1,-.02),at(1,SILL),at(0,SILL),0xd8d9d5)
  glass.quad(at(0,SILL),at(1,SILL),at(1,height),at(0,height),0xa9c3c6)
  for(const h of [SILL,height-.05])m.beam(at(0,h),at(1,h),.12,.1,frame)
  for(let i=0;i<=n;i++)m.beam(at(i/n,0),at(i/n,height),.1,.1,frame)
}
export function railing(a:Point,b:Point,m:StationBatch,glass:Batch){
  const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[2]-a[2])/1.6)),up=([x,y,z]:Point,h:number):Point=>[x,y+h,z]
  glass.quad(up(a,.08),up(b,.08),up(b,.95),up(a,.95),0xa9c3c6)
  // The handrail covers the posts. Separate square bounds on the end posts would narrow diagonal openings.
  m.solid.beam(up(a,1.05),up(b,1.05),.05,.05,0xa9b0b3)
  for(let i=0;i<=n;i++){
    const t=i/n
    m.post([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],.022,1.05,0xa9b0b3)
  }
}

/** Draw the rooms of one station and say where people can walk. `under` keeps the top of a wall below a platform over it. */
export function passages(rooms:readonly Room[],m:StationBatch,root:Group,glass:Batch,
  under:(a:Point,b:Point,high:number)=>number=(_a,_b,high)=>high){
  const cuts:Cut[]=[],own:Material[]=[]
  type Look={clad:Map<Tiles,Clad>,rest:Batch,top?:number}
  // Lamps light a closed room, the sky an open one, so they never share a material.
  const closed=new Map<Finish,Look>(),outdoor=new Map<Finish,Look>()
  const pictures=new Map<Tiles,ReturnType<typeof tilePicture>>()
  const picture=(tiles:Tiles)=>{
    let known=pictures.get(tiles)
    if(!known)pictures.set(tiles,known=tilePicture(tiles))
    return known
  }
  const covering=({clad}:Look,tiles:Tiles,name:string)=>{
    let known=clad.get(tiles)
    if(!known){
      const {wide,high}=picture(tiles)
      clad.set(tiles,known=new Clad(wide,high,name))
    }
    return known
  }
  const parts=rooms.map(room=>{
    const {rim,open={},height,finish,clad={},lamps=[],pillars=[],lanes=[]}=room,pose=roomPose(room)
    const tall=typeof height==='number'?height:undefined,walls=typeof height==='number'?0:height.walls
    const looks=tall?closed:outdoor
    let look=looks.get(finish)
    if(!look)looks.set(finish,look={clad:new Map(),rest:new Batch()})
    const paved=covering(look,finish.floor,'Käytävän lattia')
    const faces=ShapeUtils.triangulateShape(rim.map(([x,,z])=>new Vector2(x,z)),[]),floor=heightOn([...rim],faces)
    const at=(x:number,z:number,h=0):Point=>[x,(floor(x,z)??rim[0][1])+h,z]
    const corners=rim.map(p=>{const {s,r}=frame(pose,p);return paved.corner(p,r,s)})
    for(const [a,b,c] of faces)paved.face(corners[a],corners[c],corners[b])
    let run=0
    for(const [i,a] of rim.entries()){
      const b=rim[(i+1)%rim.length],length=Math.hypot(b[0]-a[0],b[2]-a[2])
      const side=open[i]
      if(side==='rail')railing(a,b,m,glass)
      if(side==='window')windows(a,b,tall??1.8,m,glass,finish.frame)
      const gap=side==='rail'||side==='window'?true:side,over=([,y]:Point)=>tall?y+tall:walls
      const from=gap?over:([,y]:Point)=>y-.02,top=gap?()=>typeof gap==='number'?gap:0:over
      const to=(p:Point)=>under(a,b,top(p))
      if(gap!==true){
        const wall=covering(look,clad[i]??finish.wall,'Käytävän seinät')
        const corner=([x,y,z]:Point,h:number,u:number)=>wall.corner([x,h,z],u,h-y)
        const [p,q,r,s]=[corner(a,from(a),run),corner(b,from(b),run+length),corner(b,to(b),run+length),corner(a,to(a),run)]
        wall.face(p,q,r);wall.face(p,r,s)
        // Handrails follow the walls of ramps.
        if(!gap&&Math.abs(a[1]-b[1])>.3){
          const mid=rim.reduce((m,[x,,z])=>[m[0]+x/rim.length,m[1]+z/rim.length],[0,0])
          const side=Math.sign((mid[1]-a[2])*(b[0]-a[0])-(mid[0]-a[0])*(b[2]-a[2]))*.09/length
          const u=-side*(b[2]-a[2]),v=side*(b[0]-a[0])
          for(const h of [.7,.95])look.rest.beam([a[0]+u,a[1]+h,a[2]+v],[b[0]+u,b[1]+h,b[2]+v],.045,.045,0xa9b0b3)
        }
      }
      run+=length
    }
    if(tall){
      const over=rim.map(([x,y,z]):Point=>[x,y+tall,z])
      if(typeof finish.ceiling==='number')for(const [a,b,c] of faces)look.rest.quad(over[a],over[b],over[c],over[c],finish.ceiling)
      else{
        const grid=covering(look,finish.ceiling,'Käytävän katto'),high=over.map(p=>{const {s,r}=frame(pose,p);return grid.corner(p,r,s)})
        for(const [a,b,c] of faces)grid.face(high[a],high[b],high[c])
      }
      look.top=Math.max(look.top??-Infinity,...rim.map(p=>p[1]+tall))
      for(const [from,to] of lamps){
        const p={...pose,x:from[0],z:from[1],y:0},dx=to[0]-from[0],dz=to[1]-from[1],length=Math.hypot(dx,dz)
        if(length){p.tx=dx/length;p.tz=dz/length}
        const n=Math.max(1,Math.round(length/3.6))
        for(let j=0;j<n;j++){
          const s=(j+.5)*length/n,[x,,z]=xyz(p,0,0,s),y=at(x,z,tall)[1]
          if(finish.lamp==='line')m.glow.axis(p,0,y-.03,s,.14,.05,Math.min(2.4,length/n*.75),glowing)
          else{
            look.rest.axis(p,0,y-.012,s,.85,.024,.34,0x3a3d3e)
            for(const d of [-.2,.2])m.glow.axis(p,d,y-.03,s,.17,.02,.17,glowing)
          }
          m.lamp([x,y-.15,z],8.5,38)
        }
      }
    }
    for(const {line:[from,to],width,colour} of lanes){
      const [a,b]=[at(...from,.006),at(...to,.006)],l=Math.hypot(b[0]-a[0],b[2]-a[2])
      const p={x:a[0],y:a[1],z:a[2],tx:(b[0]-a[0])/l,tz:(b[2]-a[2])/l}
      look.rest.stripe(p,{...p,x:b[0],y:b[1],z:b[2]},-width/2,width/2,0,colour)
      if(width>1)look.rest.stripe(p,{...p,x:b[0],y:b[1],z:b[2]},-width/2-.12,-width/2,.002,0xe4e2d8)
    }
    const posts=pillars.map(({at:[x,z],size:[along,across],towards,colour,tiles,disc})=>{
      const y=at(x,z)[1],h=tall??walls-y,d=towards?Math.hypot(towards[0]-x,towards[1]-z):1
      const p={x,y,z,tx:towards?(towards[0]-x)/d:pose.tx,tz:towards?(towards[1]-z)/d:pose.tz}
      if(across)look.rest.axis(p,0,h/2,0,across,h,along,colour)
      else if(tiles){
        const skin=covering(look,tiles,'Käytävän pilarit'),n=20,row=(up:number)=>Array.from({length:n+1},(_,i)=>
          skin.corner(xyz(p,along/2*Math.cos(i*2*Math.PI/n),up,along/2*Math.sin(i*2*Math.PI/n)),i/n*Math.PI*along,up))
        const low=row(0),top=row(h)
        for(let i=0;i<n;i++){skin.face(low[i],top[i],top[i+1]);skin.face(low[i],top[i+1],low[i+1])}
      }else look.rest.post([x,y,z],along/2,h,colour,along/2,14)
      if(disc){
        const {r}=frame({...p,y:0},flat(disc.towards)),e=Math.sign(r)*((across??along)/2+.015),c=xyz(p,e,h*.5)
        const edge=(i:number)=>xyz(p,e,h*.5+disc.r*Math.sin(i*Math.PI/14),disc.r*Math.cos(i*Math.PI/14))
        for(let i=0;i<28;i++)look.rest.quad(c,edge(i),edge(i+1),edge(i+1),disc.colour)
      }
      return {p,l:along/2+CLEAR,w:(across??along)/2+CLEAR}
    })
    const inside=rim.map(p=>frame(pose,p)),along=[Math.min(...inside.map(q=>q.s)),Math.max(...inside.map(q=>q.s))]
    const r=[Math.min(...inside.map(q=>q.r)),Math.max(...inside.map(q=>q.r))] as const
    const heights=rim.map(p=>p[1]),high=Math.max(...heights),n=high-Math.min(...heights)>.3?Math.ceil((along[1]-along[0])/PART):1
    for(let i=0;tall?i<n:i<1;i++){
      const s=tall?[along[0]+(along[1]-along[0])*i/n,along[0]+(along[1]-along[0])*(i+1)/n] as const:[along[0],along[1]] as const
      if(!tall){cuts.push({p:pose,s,r});continue}
      const known=s.flatMap(a=>r.flatMap(b=>{const [x,,z]=xyz(pose,b,0,a);return floor(x,z)??[]}))
      cuts.push({p:pose,s,r,below:(n>1&&known.length?Math.max(...known):high)+tall+ROOF})
    }
    const solid=rim.flatMap((a,i)=>open[i]===true||typeof open[i]==='number'?[]:[[a,rim[(i+1)%rim.length]] as const])
    const xs=rim.map(p=>p[0]),zs=rim.map(p=>p[2])
    return {id:room.id,pose,floor,walls:solid,posts,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)}
  })
  for(const {clad,rest,top} of [...closed.values(),...outdoor.values()]){
    const light=(material:ReturnType<typeof platformPaint>)=>{own.push(material);return top===undefined?material:roomLight(material,top+.6,.55,.6)}
    for(const [tiles,skin] of clad)skin.add(root,light(platformPaint({vertexColors:false,map:picture(tiles).map})),skin.name)
    if(rest.i.length)rest.add(root,light(platformPaint()),'Käytävän katto')
  }
  function surface(x:number,z:number,y:number){
    let stopped:ReturnType<typeof hit>|undefined
    for(const room of parts){
      if(x<room.x0||x>room.x1||z<room.z0||z>room.z1)continue
      const h=room.floor(x,z)
      if(h===undefined||Math.abs(h-y)>.62)continue
      const blocked=room.walls.some(([a,b])=>aside(a,b,x,z)<CLEAR)||room.posts.some(({p,l,w})=>{
        const {s,r}=frame({...p,y:0},[x,0,z])
        return Math.abs(s)<l&&Math.abs(r)<w
      })
      const found=hit(room,x,z,h,blocked)
      if(!blocked)return found
      stopped??=found
    }
    return stopped
  }
  const hit=(room:{id:string,pose:LinePose},x:number,z:number,y:number,blocked:boolean)=>({x,z,y,blocked,kind:'passage',id:room.id,object:room.pose})
  return {surface,cuts,dispose(){
    for(const material of own)material.dispose()
    for(const {map} of pictures.values())map.dispose()
  }}
}
