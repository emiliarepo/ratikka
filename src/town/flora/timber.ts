import {BufferAttribute,BufferGeometry,Sphere,Uint32BufferAttribute,Vector3} from 'three'
import {random} from '../../core/random.js'
import {initialLevel} from '../../render/levels.js'
import type {Stem} from './grow.js'

/** Wood thinner than this share of the height is drawn flat, and turns to the eye. */
const FLAT=.0011
/** Half the width in pixels that a twig keeps at a distance in metres, and what that grows by in each metre. The fewer of them are drawn. */
export const LINE=[.42,.0035] as const
/** Metres from which the second and the third copy of a tree serve, and the angle of a pixel that they are cut for. The last one
 * only throws shadows, and always looks as if it stood that far away. */
export const RINGS=[0,15,36,80] as const
export const PIXEL=.00062
/** High has fewer and wider twigs than Ultra, as if every tree stood so many times further away. */
export const sparing=()=>initialLevel.deep?1:1.5
const TALL=15
/** What one stands for in each part of `grain`, which is packed like the rest: 20 bytes for a point. */
export const GRAIN=[.05,1,2,6] as const

/** The radius of a point of a grown tree, and the other parts of its grain. */
export const grainOf=({attributes:{grain}}:BufferGeometry)=>({radius:(i:number)=>grain.getX(i)*GRAIN[0],rank:(i:number)=>grain.getY(i),
  along:(i:number)=>grain.getZ(i)*GRAIN[2],around:(i:number)=>grain.getW(i)*GRAIN[3]})

/** The needles of a conifer: how long and how thick they are, how far apart along a shoot, at which angle they stand off it,
 * and how long the part of a shoot is that still has them. */
export interface Needles {long:number;thick:number;apart:number;angle:number;young:number;order:number}
/** The leaves of a broadleaf: how long and how wide they are, how far apart along a twig, and how much they hang. `edge` is
 * where two corners of each side lie along the leaf, and how far out as a share of its width. */
export interface Leaves {size:number;wide:number;apart:number;hang:number;edge:readonly [first:number,out:number,second:number,out:number]}
/** Far leaves are drawn this much larger with each metre, and as many fewer as keep the crown as full. */
export const SPREAD=.024
/** Far needles are drawn this much thicker with each metre, and fewer. */
export const COARSE=.028

/** A bare tree with all its twigs, and two copies for further away with less of them. They share their vertices.
 *
 * Every vertex is a point on the middle line of a stem. `normal` points out of round wood and along flat wood. `grain`
 * holds the radius, the rank of the twig among those that thin out, how far it is from the root of its stem, and where
 * it lies around the stem: from -.9 to .9 on round wood, and -1 or 1 on the edges of flat wood. A needle has -2 and 2 at
 * its root and 3 at its tip, and says how much of the sky it sees instead of how far along it is. A leaf has 4 to 5, by its
 * shade of green. `normal` points from its stalk to its corner, and the radius is how far that is. */
export function timber(stems:readonly Stem[],seed:number,coat?:Needles|Leaves):BufferGeometry[]{
  let position=new Int16Array(1<<18),grain=new Int16Array(1<<18),normal=new Int8Array(1<<18),count=0
  const index:number[][]=RINGS.map(()=>[]),fine:number[][]=RINGS.map(()=>[])
  const r=random(seed),axis=new Vector3(),right=new Vector3(),side=new Vector3(),n=new Vector3()
  const least=RINGS.map(d=>d*PIXEL*(LINE[0]+LINE[1]*d)/TALL)
  const short=(v:number)=>Math.round(Math.max(-1,Math.min(1,v))*32767)
  const larger=<A extends Int8Array|Int16Array>(old:A,all:A)=>{all.set(old);return all}
  const vertex=(p:Vector3,way:Vector3,radius:number,rank:number,along:number,around:number)=>{
    const i=count*4
    if(i===grain.length){
      position=larger(position,new Int16Array(i*2))
      grain=larger(grain,new Int16Array(i*2))
      normal=larger(normal,new Int8Array(i*2))
    }
    position[i]=short(p.x);position[i+1]=short(p.y);position[i+2]=short(p.z)
    normal[i]=Math.round(way.x*127);normal[i+1]=Math.round(way.y*127);normal[i+2]=Math.round(way.z*127)
    grain[i]=short(radius/GRAIN[0]);grain[i+1]=short(rank/GRAIN[1]);grain[i+2]=short(along/GRAIN[2]);grain[i+3]=short(around/GRAIN[3])
    return count++
  }
  const quad=(to:number[],a:number,b:number,c:number,d:number)=>{to.push(a,b,c,c,b,d)}
  for(const {points,radii,order} of stems){
    const last=points.length-1,rank=r()
    const course=(i:number)=>axis.copy(points[Math.min(last,i+1)]).sub(points[Math.max(0,i-1)]).normalize()
    let round=0,along=0
    while(round<last&&radii[round]>FLAT)round++
    if(round){
      const sides=order?radii[0]>.0035?8:6:12
      course(0)
      right.set(0,1,0).addScaledVector(axis,-axis.y)
      if(right.lengthSq()<.02)right.set(0,0,1)
      for(let i=0;i<=round;i++){
        course(i)
        right.addScaledVector(axis,-right.dot(axis)).normalize()
        side.crossVectors(axis,right)
        if(i)along+=points[i].distanceTo(points[i-1])
        const y=points[i].y
        for(let k=0;k<=sides;k++){
          const a=k/sides*Math.PI*2
          n.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(side,Math.sin(a))
          // Roots spread the foot of the trunk. A bough has a collar where it leaves the trunk.
          const foot=order?1+.35*Math.exp(-along/.012):1+(.34+.2*Math.sin(a*5+seed))*Math.exp(-y/.014)+.05*Math.sin(2*a+y*19+seed)
          vertex(points[i],n,radii[i]*foot,0,along,(k/sides*2-1)*.9)
        }
        if(i)for(const [ring,to] of index.entries()){
          // Every other corner and bend is enough far away.
          const step=ring>1?2:1,back=ring>1&&order?i%2?i===round?1:0:2:1,now=count-sides-1,before=now-back*(sides+1)
          if(!back)continue
          for(let k=0;k<sides;k+=step)quad(to,before+k,before+k+step,now+k,now+k+step)
        }
      }
    }
    if(round===last)continue
    const first=count
    for(let i=round;i<=last;i++){
      if(i>round)along+=points[i].distanceTo(points[i-1])
      course(i)
      vertex(points[i],axis,radii[i],rank,along,-1)
      vertex(points[i],axis,radii[i],rank,along,1)
    }
    // Further away a twig needs fewer bends, and the thin ones are not all there.
    const pieces=last-round
    for(const [ring,to] of (order>3?fine:index).entries()){
      if(radii[round]<rank*.8*least[ring])continue
      const parts=ring?Math.max(1,Math.ceil(pieces/(ring===1?2:order>2?6:ring*2-1))):pieces
      for(let k=0;k<parts;k++){
        const a=first+2*Math.round(k*pieces/parts),b=first+2*Math.round((k+1)*pieces/parts)
        quad(to,a,b,a+1,b+1)
      }
    }
  }
  // Twigs go first and leaves last. So winter draws all but the leaves, and summer all but the twigs that leaves hide.
  const twigs=index.map((list,ring)=>{index[ring]=[...fine[ring],...list];return fine[ring].length})
  const wood=index.map(list=>list.length)
  if(coat&&'size' in coat)leaf(stems,coat)
  else if(coat)clothe(stems,coat)
  const shared={position:new BufferAttribute(position.slice(0,count*4),4,true),normal:new BufferAttribute(normal.slice(0,count*4),4,true),grain:new BufferAttribute(grain.slice(0,count*4),4,true)}
  return index.map((list,ring)=>{
    const g=new BufferGeometry()
    // Six indices for each piece of wood, and then three for each needle.
    g.userData.wood=wood[ring]
    g.userData.twigs=twigs[ring]
    for(const [name,data] of Object.entries(shared))g.setAttribute(name,data)
    g.setIndex(new Uint32BufferAttribute(list,1))
    g.boundingSphere=new Sphere(new Vector3(0,.5,0),.8)
    return g
  })

  /** Brushes of needles on the young shoots. */
  function clothe(stems:readonly Stem[],{long,thick,apart,angle,young,order:from}:Needles){
    const shoots=stems.filter(({order})=>order>=from),open=lightIn(shoots),root=new Vector3(),tip=new Vector3()
    for(const {points} of shoots){
      const last=points.length-1
      let length=0
      for(let i=1;i<=last;i++)length+=points[i].distanceTo(points[i-1])
      const green=Math.min(length,young),many=Math.round(green/apart),sky=open(points[last])
      for(let k=0;k<many;k++){
        // They crowd towards the bud at the end.
        const back=green*(1-Math.sqrt(1-k/many)),t=1-back/length,at=Math.min(last-1,Math.floor(t*last)),rank=r()
        root.copy(points[at]).lerp(points[at+1],t*last-at)
        axis.copy(points[at+1]).sub(points[at]).normalize()
        right.set(0,1,0).addScaledVector(axis,-axis.y)
        if(right.lengthSq()<.02)right.set(0,0,1)
        side.crossVectors(axis,right.normalize())
        const a=k*2.4+r(),off=angle*(.55+.6*r())*(back<long*.6?.7:1)
        n.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(side,Math.sin(a)).multiplyScalar(Math.sin(off)).addScaledVector(axis,Math.cos(off))
        n.y+=.15
        n.normalize()
        tip.copy(root).addScaledVector(n,long*(.75+.45*r()))
        const first=vertex(root,n,thick,rank,sky,-2)
        vertex(root,n,thick,rank,sky,2)
        vertex(tip,n,thick,rank,sky,3)
        for(const [ring,to] of index.entries())if(thick>=rank*.8*least[ring]*(1+COARSE*RINGS[ring]))to.push(first,first+1,first+2)
      }
    }
  }

  /** Leaves along the last twigs, with a fold along the middle. Further away each is a kite between its widest corners. */
  function leaf(stems:readonly Stem[],{size,wide,apart,hang,edge:[u,a,v,b]}:Leaves){
    const shoots=stems.filter(({order})=>order>=3),open=lightIn(shoots),root=new Vector3(),dir=new Vector3(),face=new Vector3(),across=new Vector3()
    for(const {points,order} of shoots){
      const last=points.length-1
      let length=0
      for(let i=1;i<=last;i++)length+=points[i].distanceTo(points[i-1])
      const sky=open(points[last]),many=Math.max(1,Math.round((order===3?length*.45:length)/apart))
      for(let k=0;k<many;k++){
        const t=1-(k/many)*(order===3?.45:.95),at=Math.min(last-1,Math.floor(t*last)),rank=r(),tone=4+r()*.95,long=size*(.7+.6*r())
        root.copy(points[at]).lerp(points[at+1],t*last-at)
        axis.copy(points[at+1]).sub(points[at]).normalize()
        side.set(axis.z,0,-axis.x)
        if(side.lengthSq()<.02)side.set(1,0,0)
        // They stand off to both sides of the twig, and their tips hang.
        side.normalize().multiplyScalar((k%2?1:-1)*(.6+.7*r()))
        dir.copy(axis).multiplyScalar(k?.45:1).add(side.multiplyScalar(k?1:.3))
        dir.y-=hang*(.5+r())
        dir.x+=(r()-.5)*.7
        dir.z+=(r()-.5)*.7
        dir.normalize()
        face.set((r()-.5)*1.3,1,(r()-.5)*1.3).addScaledVector(dir,-face.dot(dir)).normalize()
        across.crossVectors(dir,face).normalize()
        root.addScaledVector(dir,long*.3)
        const corner=(u:number,v:number,w:number)=>{
          n.copy(dir).multiplyScalar(u).addScaledVector(across,v).addScaledVector(face,w)
          const far=n.length()||1
          return vertex(root,n.multiplyScalar(1/far),far*long,rank,sky,tone)
        }
        const stalk=corner(0,0,0),tip=corner(1,0,-.1),left=corner(u,-wide*a,.26*a),front=corner(v,-wide*b,.26*b),right=corner(u,wide*a,.26*a),far=corner(v,wide*b,.26*b)
        for(const [ring,to] of index.entries()){
          if(!ring)to.push(stalk,left,front,stalk,front,tip,stalk,tip,far,stalk,far,right)
          else if(1/(1+SPREAD*RINGS[ring])**2>=rank*.85)to.push(stalk,a>b?left:front,tip,stalk,tip,a>b?right:far)
        }
      }
    }
  }
}

/** How much light gets to a place in a crown: from 1 on top to 0 far inside. It depends on how many shoots end above and
 * outside of it, in cells of a thirtieth of the height. */
function lightIn(shoots:readonly Stem[]){
  const CELL=30,full=new Map<number,number>(),cell=(x:number,y:number,z:number)=>Math.floor(x*CELL+40)+Math.floor(y*CELL)*100+Math.floor(z*CELL+40)*10_000
  for(const {points} of shoots){const {x,y,z}=points[points.length-1],k=cell(x,y,z);full.set(k,(full.get(k)??0)+1)}
  const mean=shoots.length/Math.max(1,full.size)
  return ({x,y,z}:Vector3)=>{
    const out=1/(CELL*Math.max(.02,Math.hypot(x,z)))
    let over=0
    for(let i=1;i<5;i++)over+=(full.get(cell(x,y+i/CELL,z))??0)+.5*(full.get(cell(x*(1+i*out),y+i*.4/CELL,z*(1+i*out)))??0)
    return Math.exp(-over/mean*.42)
  }
}
