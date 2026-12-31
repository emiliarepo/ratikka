import {BufferAttribute,BufferGeometry,Mesh,MeshBasicMaterial,ShapeUtils,Vector2,type Group,type Material} from 'three'
import {initialLevel} from '../../render/levels.js'
import {SIZES,laneAt,type Surface} from './central-tunnel-finish.js'
import {lightAt} from './central-tunnel-light.js'
import {LOW,garage,inCity,kerb,rooms,type Room,type Spot} from './central-tunnel-plan.js'
import type {Work} from './ground-cuts.js'

/** Red, green and blue as light, so white lamps can go past 1. */
export type Tint=readonly [number,number,number]
export type Corner=readonly [u:number,v:number,h:number]
type Way=readonly [nu:number,nv:number,nh:number]
const c=Math.cos(.052),s=Math.sin(.052)
/** What a phone shows of the sky under the ground, the same at any hour. */
const STILL=.42

/** Lit faces, corner by corner. Each knows how much light the lamps and the sky give it. */
export class Faces {
  private p:number[]=[]
  private n:number[]=[]
  private t:number[]=[]
  private k:number[]=[]
  private g:number[]=[]
  private i:number[]=[]
  get triangles(){return this.i.length/3}
  /** A flat outline. Its corners take the light of their place, or the light given. */
  face(corners:readonly Corner[],way:Way,uv:(at:Corner)=>readonly [number,number],tint:Tint,light?:readonly [number,number]){
    const first=this.p.length/3
    for(const at of corners){
      const [x,y,z]=inCity(...at),[lamp,sky]=light??lightAt(...at,...way),f=initialLevel.compact?lamp+sky*STILL:1
      this.p.push(x,y,z)
      this.n.push(c*way[0]+s*way[1],way[2],-s*way[0]+c*way[1])
      this.t.push(...uv(at))
      this.k.push(tint[0]*f,tint[1]*f,tint[2]*f)
      this.g.push(lamp,sky)
    }
    for(let j=2;j<corners.length;j++)this.i.push(first,first+j-1,first+j)
  }
  add(root:Group,material:Material,name:string){
    if(!this.i.length){material.dispose();return}
    const g=new BufferGeometry(),set=(key:string,list:number[],size:number)=>g.setAttribute(key,new BufferAttribute(new Float32Array(list),size))
    set('position',this.p,3);set('uv',this.t,2);set('color',this.k,3)
    if(!initialLevel.compact||!(material instanceof MeshBasicMaterial))set('normal',this.n,3)
    if(!initialLevel.compact)set('given',this.g,2)
    g.setIndex(this.i)
    g.computeBoundingSphere()
    const mesh=new Mesh(g,material)
    mesh.name=name
    mesh.userData.dispose=()=>{g.dispose();material.dispose()}
    root.add(mesh)
    this.p=[];this.n=[];this.t=[];this.k=[];this.g=[]
  }
}
export type Shell=Record<Surface|'plain'|'shade'|'glass',Faces>
export const newShell=():Shell=>({tiles:new Faces(),pavers:new Faces(),slats:new Faces(),stone:new Faces(),lane:new Faces(),plain:new Faces(),shade:new Faces(),glass:new Faces()})

const white:Tint=[1,1,1]
type Turn=readonly [number,number]
/** The way of the pavers and slats: with the platforms' cross ways in the east, along the bend in the west. */
const turnOf=({id}:Room):Turn=>id.endsWith('west')?[-.449,.8935]:id==='w1148057152'?[.819,.574]:[1,0]
const laid=([a,b]:Turn,size:readonly [number,number])=>([u,v]:Corner)=>[(u*a+v*b)/size[0],(v*a-u*b)/size[1]] as const

/** Cut an outline into squares, so that its light can change from metre to metre. */
export function* squares(outline:readonly (readonly [number,number,...unknown[]])[],size:number):Work<Spot[][]>{
  const at=outline.map(([u,v])=>new Vector2(u,v)),out:Spot[][]=[]
  for(const [n,[a,b,d]] of ShapeUtils.triangulateShape(at,[]).entries()){
    if(n%8===7)yield
    const t=[at[a],at[b],at[d]],us=t.map(p=>p.x),vs=t.map(p=>p.y)
    for(let i=Math.floor(Math.min(...us)/size);i*size<Math.max(...us);i++)for(let j=Math.floor(Math.min(...vs)/size);j*size<Math.max(...vs);j++){
      let piece:Spot[]=t.map(p=>[p.x,p.y])
      for(const [axis,limit,way] of [[0,i*size,1],[0,(i+1)*size,-1],[1,j*size,1],[1,(j+1)*size,-1]] as const){
        const next:Spot[]=[]
        piece.forEach((p,k)=>{
          const q=piece[(k+1)%piece.length],f=(p[axis]-limit)*way,g=(q[axis]-limit)*way
          if(f>=0)next.push(p)
          if(f*g<0){const r=f/(f-g);next.push([p[0]+(q[0]-p[0])*r,p[1]+(q[1]-p[1])*r])}
        })
        piece=next
        if(piece.length<3)break
      }
      if(piece.length>2)out.push(piece)
    }
  }
  return out
}
/** The walls of a room: where each runs, which way it faces, and how far along the room it starts. */
export function* walls({outline}:Room){
  const area=outline.reduce((sum,[a,b],i)=>{const [p,q]=outline[(i+1)%outline.length];return sum+a*q-p*b},0)
  let run=0
  for(const [i,a] of outline.entries()){
    const b=outline[(i+1)%outline.length],length=Math.hypot(b[0]-a[0],b[1]-a[1])
    if(!length)continue
    const du=(b[0]-a[0])/length,dv=(b[1]-a[1])/length,side=Math.sign(area)
    yield {a,b,length,du,dv,nu:-dv*side,nv:du*side,run,side:a[2]}
    run+=length
  }
}

/** Floors, walls and ceilings of the covered ways. */
export function* tunnelShell(shell:Shell):Work<void>{
  const size=initialLevel.compact?2:1
  for(const room of rooms){
    const tiled=room.finish==='tiles',turn=turnOf(room)
    const floorAt=tiled?laid(turn,SIZES.pavers):([u,v]:Corner)=>laneAt(u,v,kerb(u))
    const above=tiled?laid(turn,SIZES.slats):([u,v]:Corner)=>[u/SIZES.slats[0],(v-kerb(u))/SIZES.slats[1]] as const
    const pieces=yield* squares(room.outline,size)
    for(const [i,piece] of pieces.entries()){
      if(i%60===0)yield
      shell[tiled?'pavers':'lane'].face(piece.map(([u,v])=>[u,v,room.floor(u)]),[0,0,1],floorAt,white)
      shell.slats.face(piece.map(([u,v])=>[u,v,room.ceiling(u)]),[0,0,-1],above,white)
    }
    const kind=tiled?'tiles':'stone',[wide,tall]=SIZES[kind]
    for(const {a,b,length,nu,nv,run,side} of walls(room)){
      if(side==='way'&&!tiled){
        // The older tunnel is lower, so a lintel closes the step between the ceilings.
        shell.stone.face([[a[0],a[1],LOW],[b[0],b[1],LOW],[b[0],b[1],room.ceiling(b[0])],[a[0],a[1],room.ceiling(a[0])]],[nu,nv,0],
          ([u,v,h])=>[(run+Math.hypot(u-a[0],v-a[1]))/wide,(h-room.floor(u))/tall],white)
      }
      if(side&&side!=='window')continue
      yield
      const n=Math.max(1,Math.round(length/size)),at=(t:number):Spot=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
      for(let i=0;i<n;i++){
        const p=at(i/n),q=at((i+1)/n),base=room.floor((p[0]+q[0])/2)
        const high=(u:number)=>room.ceiling(u)-room.floor(u)
        const levels=(u:number)=>(side?[0,.14*high(u),garage.sill,garage.head,high(u)]:[0,.14,.5,.82,1].map(t=>t*high(u))).map(h=>room.floor(u)+h),l=levels(p[0]),r=levels(q[0])
        for(let j=1;j<l.length;j++){
          if(side&&j===3)continue
          const corners:Corner[]=[[...p,l[j-1]],[...q,r[j-1]],[...q,r[j]],[...p,l[j]]]
          const uv=([u,v,h]:Corner)=>[(run+Math.hypot(u-a[0],v-a[1]))/wide,(h-Math.min(base,room.floor(u)))/tall] as const
          // A line of hidden light washes both walls of the new tunnel from the top.
          shell[kind].face(corners,[nu,nv,0],uv,!tiled&&j===4?[1.2,1.17,1.1]:white)
        }
      }
      // Dust in the corner of the floor, and the shade under the ceiling.
      for(const [h,way,deep,dark] of [[room.floor,1,.3,.42],[room.ceiling,-1,.4,.3]] as const){
        const lift=way*.004,strip=(from:number,to:number):Corner[]=>[[...at(0),from],[...at(1),from],[...at(1),to],[...at(0),to]]
        const f=h(a[0])+lift,g=h(b[0])+lift
        const flat:Corner[]=[[a[0]+nu*.002,a[1]+nv*.002,f],[b[0]+nu*.002,b[1]+nv*.002,g],[b[0]+nu*deep,b[1]+nv*deep,g],[a[0]+nu*deep,a[1]+nv*deep,f]]
        shell.shade.face(flat,[0,0,way],([u,v])=>[(run+u+v)/3,Math.hypot((u-a[0])*nu+(v-a[1])*nv,0)/deep],[dark,dark,dark],[1,0])
        const up=strip(h(a[0]),h(a[0])+way*deep*.8).map(([u,v,y]):Corner=>[u+nu*.004,v+nv*.004,y])
        if(Math.abs(f-g)<.01)shell.shade.face(up,[nu,nv,0],([,,y])=>[0,Math.abs(y-h(a[0]))/(deep*.8)],[dark*.7,dark*.7,dark*.7],[1,0])
      }
    }
  }
}
