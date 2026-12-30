import {BufferGeometry,Int8BufferAttribute,Int16BufferAttribute,Sphere,Uint32BufferAttribute,Vector3} from 'three'
import {random} from '../../core/random.js'
import {initialLevel} from '../../render/levels.js'
import type {Stem} from './grow.js'

/** Wood thinner than this share of the height is drawn flat, and turns to the eye. */
const FLAT=.0011
/** Half the width in pixels that a twig keeps at a distance in metres, and what that grows by in each metre. The fewer of them are drawn. */
export const LINE=[.42,.0035] as const
/** Metres from which the second and the third copy of a tree serve, and the angle of a pixel that they are cut for. */
export const RINGS=[0,15,36] as const
export const PIXEL=.00062
/** High has fewer and wider twigs than Ultra, as if every tree stood so many times further away. */
export const sparing=()=>initialLevel.deep?1:1.5
const TALL=15
/** What one stands for in each part of `grain`, which is packed like the rest: 20 bytes for a point. */
export const GRAIN=[.05,1,2,6] as const

/** The radius of a point of a grown tree, and the other parts of its grain. */
export const grainOf=({attributes:{grain}}:BufferGeometry)=>({radius:(i:number)=>grain.getX(i)*GRAIN[0],rank:(i:number)=>grain.getY(i),
  along:(i:number)=>grain.getZ(i)*GRAIN[2],around:(i:number)=>grain.getW(i)*GRAIN[3]})

/** A bare tree with all its twigs, and two copies for further away with less of them. They share their vertices.
 *
 * Every vertex is a point on the middle line of a stem. `normal` points out of round wood and along flat wood. `grain`
 * holds the radius, the rank of the twig among those that thin out, how far it is from the root of its stem, and where
 * it lies around the stem: from -.9 to .9 on round wood, and -1 or 1 on the edges of flat wood. */
export function timber(stems:readonly Stem[],seed:number):BufferGeometry[]{
  const position:number[]=[],normal:number[]=[],grain:number[]=[],index:[number[],number[],number[]]=[[],[],[]]
  const r=random(seed),axis=new Vector3(),right=new Vector3(),side=new Vector3(),n=new Vector3()
  const least=RINGS.map(d=>d*PIXEL*(LINE[0]+LINE[1]*d)/TALL)
  let count=0
  const short=(v:number)=>Math.round(Math.max(-1,Math.min(1,v))*32767)
  const vertex=(p:Vector3,way:Vector3,radius:number,rank:number,along:number,around:number)=>{
    position.push(short(p.x),short(p.y),short(p.z),0)
    normal.push(Math.round(way.x*127),Math.round(way.y*127),Math.round(way.z*127),0)
    grain.push(short(radius/GRAIN[0]),short(rank/GRAIN[1]),short(along/GRAIN[2]),short(around/GRAIN[3]))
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
          const step=ring===2?2:1,back=ring===2&&order?i%2?i===round?1:0:2:1,now=count-sides-1,before=now-back*(sides+1)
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
    for(const [ring,to] of index.entries()){
      if(radii[round]<rank*.8*least[ring])continue
      const parts=ring?Math.max(1,Math.ceil(pieces/(ring===1?2:order>2?6:3))):pieces
      for(let k=0;k<parts;k++){
        const a=first+2*Math.round(k*pieces/parts),b=first+2*Math.round((k+1)*pieces/parts)
        quad(to,a,b,a+1,b+1)
      }
    }
  }
  const shared={position:new Int16BufferAttribute(position,4,true),normal:new Int8BufferAttribute(normal,4,true),grain:new Int16BufferAttribute(grain,4,true)}
  return index.map(list=>{
    const g=new BufferGeometry()
    for(const [name,data] of Object.entries(shared))g.setAttribute(name,data)
    g.setIndex(new Uint32BufferAttribute(list,1))
    g.boundingSphere=new Sphere(new Vector3(0,.5,0),.8)
    return g
  })
}
