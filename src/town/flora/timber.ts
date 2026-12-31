import {random} from '../../core/random.js'
import {Point} from './point.js'
import type {Stem} from './grow.js'
import {massesOf,onMass,shadeIn,skyOf,type Masses,type Reach} from './mass.js'

/** Wood thinner than this share of the height is drawn flat, and turns to the eye. */
const FLAT=.0011
/** Half the width in pixels that a twig keeps at a distance in metres, and what that grows by in each metre. The fewer of them are drawn. */
export const LINE=[.42,.0035] as const
/** Metres from which each further copy of a tree serves, and the angle of a pixel that they are cut for. The last one
 * only throws shadows, and always looks as if it stood that far away. */
export const RINGS=[0,14,30,55,56] as const
export const PIXEL=.00062
/** Metres around the eye in which a dense wood spares nothing. */
export const BESIDE=8
const TALL=15
/** What one stands for in each part of `grain`, which is packed like the rest: 20 bytes for a point. */
export const GRAIN=[.07,1,2,6] as const

/** A tree as numbers, which a worker can hand over. `position`, `normal` and `grain` have four parts to a point. `rings` lists the triangles of
 * each copy: first the twigs that leaves hide in summer, then the rest of the wood, and leaves or needles last. */
export interface Timber {
  position:Int16Array<ArrayBuffer>;normal:Int8Array<ArrayBuffer>;grain:Int16Array<ArrayBuffer>
  /** The light that gets to a point: half of `shadeIn`, in four parts. */
  shade:Int8Array<ArrayBuffer>
  rings:{index:Uint32Array<ArrayBuffer>;twigs:number;wood:number}[]
}
/** A corner of a leaf says in one number which of eight greens the leaf has, how far along it lies, and how far to a side. */
export const LEAF={first:21846,tones:8,along:33,across:41,from:-.15,long:1.25} as const
const CORNERS=8
/** How many of the lowest branches have died, as a share. */
const DEAD=.22
const leafCode=(tone:number,u:number,v:number)=>LEAF.first+(Math.min(LEAF.tones-1,Math.floor(tone*LEAF.tones))*LEAF.along+Math.round((u-LEAF.from)/LEAF.long*(LEAF.along-1)))*LEAF.across+Math.round((v+1)/2*(LEAF.across-1))
/** The green of a leaf, from 0 to 1. */
export const toneOf=(code:number)=>Math.floor((code-LEAF.first)/(LEAF.along*LEAF.across))/(LEAF.tones-1)

/** The needles of a conifer: how long and how thick they are, how far apart along a shoot, at which angle they stand off it,
 * and how long the part of a shoot is that still has them. */
export interface Needles {long:number;thick:number;apart:number;angle:number;young:number;order:number}
/** The leaves of a broadleaf: how long and how wide they are, how far apart along a twig, and how much they hang. */
export interface Leaves {size:number;wide:number;apart:number;hang:number;masses:Masses}
/** Far leaves are drawn this much larger with each metre, and as many fewer as keep the crown as full. */
export const SPREAD=.016
/** Far needles are drawn this much thicker with each metre, and fewer. */
export const COARSE=.028

/** A bare tree with all its twigs, and two copies for further away with less of them. They share their vertices.
 *
 * Every vertex is a point on the middle line of a stem. `normal` points out of round wood and along flat wood. `grain`
 * holds the radius, the rank of the twig among those that thin out, how far it is from the root of its stem, and where
 * it lies around the stem: from -.9 to .9 on round wood, and -1 or 1 on the edges of flat wood. A needle has -2 and 2 at
 * its root and 3 at its tip, and says how much of the sky it sees instead of how far along it is. A leaf has its code from 4 on. `normal` points from its stalk to its corner, and the radius is how far that is. */
export function timber(stems:readonly Stem[],seed:number,coat?:Needles|Leaves,reach:Reach=()=>1):Timber{
  let position=new Int16Array(1<<18),grain=new Int16Array(1<<18),normal=new Int8Array(1<<18),count=0
  const index:number[][]=RINGS.map(()=>[]),fine:number[][]=RINGS.map(()=>[])
  const r=random(seed),axis=new Point(),right=new Point(),side=new Point(),n=new Point()
  let light:ReturnType<typeof shadeIn>|undefined
  /** The first corner of the leaves, and how open each of them lies. */
  let leaves=Infinity
  const opens:number[]=[]
  const least=RINGS.map(d=>d*PIXEL*(LINE[0]+LINE[1]*d)/TALL)
  const short=(v:number)=>Math.round(Math.max(-1,Math.min(1,v))*32767)
  const larger=<A extends Int8Array|Int16Array>(old:A,all:A)=>{all.set(old);return all}
  const vertex=(p:Point,way:Point,radius:number,rank:number,along:number,around:number)=>{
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
  const ranks=new Map<Stem,number>()
  // Low in a crown some branches have died. They have no leaves, and their twigs show in summer too.
  const died=new Set<Stem>(),fate=random(seed+977)
  if(coat&&'size' in coat)for(const stem of stems){
    const {parent,order,points}=stem
    if(parent&&died.has(parent)||order===2&&fate()<DEAD*Math.max(0,1.35-points[points.length-1].y*1.6))died.add(stem)
  }
  for(const stem of stems){
    // A flat twig goes before the one that it grows from, or its end would hang in the air.
    const {parent,node}=stem,held=parent&&parent.radii[node]<=FLAT?ranks.get(parent)??0:0
    const {points,radii,order}=stem.order?bent(stem):rooted(stem),last=points.length-1,rank=Math.max(held,r())
    ranks.set(stem,rank)
    const course=(i:number)=>axis.copy(points[Math.min(last,i+1)]).sub(points[Math.max(0,i-1)]).normalize()
    let round=0,along=0
    while(round<last&&radii[round]>FLAT)round++
    if(round){
      const sides=order?radii[0]>.0035?8:6:20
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
          const foot=order?1+.35*Math.exp(-along/.012):rootsAt(a,y,seed)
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
    for(const [ring,to] of (order>3&&!died.has(stem)?fine:index).entries()){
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
  if(coat&&'size' in coat)leaf(died.size?stems.filter(stem=>!died.has(stem)):stems,coat)
  else if(coat)clothe(stems,coat)
  const shade=new Int8Array(count*4),here=new Point()
  if(light){
    // The corners of a leaf have the light of its stalk. So has a needle, and a stem that of its middle line.
    let x=NaN,y=NaN,z=NaN,own:readonly number[]=[]
    for(let i=0;i<count*4;i+=4){
      if(position[i]!==x||position[i+1]!==y||position[i+2]!==z){
        x=position[i];y=position[i+1];z=position[i+2]
        // Even deep in a crown the outer leaves of a tuft catch some light.
        const open=opens[(i/4-leaves)/CORNERS|0]??1,more=i/4<leaves?0:.12*(open-.7)
        own=light(here.set(x/32767,y/32767,z/32767)).map((v,k)=>Math.round(Math.max(-1,Math.min(1,(v*open+(k===3?Math.max(more,-v*open):0))/2))*127))
      }
      shade.set(own,i)
    }
  }
  return {position:position.slice(0,count*4),normal:normal.slice(0,count*4),grain:grain.slice(0,count*4),shade,
    rings:index.map((list,ring)=>({index:new Uint32Array(list),twigs:twigs[ring],wood:wood[ring]}))}

  /** Brushes of needles on the young shoots. */
  function clothe(stems:readonly Stem[],{long,thick,apart,angle,young,order:from}:Needles){
    const shoots=stems.filter(({order})=>order>=from),root=new Point(),tip=new Point()
    light=shadeIn(shoots.flatMap(({points})=>points.slice(1).map((p,i)=>({root:p,area:Math.min(young,p.distanceTo(points[i]))*long*1.1}))))
    for(const {points} of shoots){
      const last=points.length-1
      let length=0
      for(let i=1;i<=last;i++)length+=points[i].distanceTo(points[i-1])
      const green=Math.min(length,young),many=Math.round(green/apart),sky=skyOf(light(points[last]))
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

  /** Leaves along the last twigs, each a box around its outline with a fold along the middle. The outline is cut out as it is drawn.
   * Further away each is a kite. */
  function leaf(stems:readonly Stem[],{size,wide,apart,hang,masses}:Leaves){
    interface Leaf {root:Point;dir:Point;face:Point;long:number;rank:number;tone:number;open:number}
    const all:Leaf[]=[]
    // Most leaves lie on the masses, like tiles on a roof. Those along the twigs between them are few, so that each mass has shade below it.
    const lumps=massesOf(stems,masses,reach,r),share=lumps.reduce((sum,m)=>sum+m.size**2,0)
    const held=(p:Point)=>lumps.some(({at,size})=>Math.abs(p.y-at.y)<size*.8&&Math.hypot(p.x-at.x,p.z-at.z)<size)
    for(const {points,order} of stems){
      if(order<3)continue
      const last=points.length-1
      let length=0
      for(let i=1;i<=last;i++)length+=points[i].distanceTo(points[i-1])
      if(r()>(held(points[last])?.8:.16))continue
      const many=Math.max(1,Math.round((order===3?length*.45:length)/apart))
      for(let k=0;k<many;k++){
        const t=1-(k/many)*(order===3?.45:.95),at=Math.min(last-1,Math.floor(t*last)),rank=r(),tone=r(),long=size*(.7+.6*r())
        const root=points[at].clone().lerp(points[at+1],t*last-at),dir=new Point(),face=new Point()
        axis.copy(points[at+1]).sub(points[at]).normalize()
        side.set(axis.z,0,-axis.x)
        if(side.lengthSq()<.02)side.set(1,0,0)
        // They stand off to both sides of the twig, and their tips hang.
        side.normalize().multiplyScalar((k%2?1:-1)*(.6+.7*r()))
        dir.copy(axis).multiplyScalar(k?.45:1).add(side.multiplyScalar(k?1:.3))
        dir.y-=hang*(.5+r())
        dir.x+=(r()-.5)*.6
        dir.z+=(r()-.5)*.6
        dir.normalize()
        // Leaves of one twig lie in a layer that looks up and out of the crown, like tiles. Between two layers it is dark.
        const out=.55/Math.max(.03,Math.hypot(root.x,root.z))
        face.set(root.x*out+(r()-.5)*1.5,1,root.z*out+(r()-.5)*1.5).addScaledVector(dir,-face.dot(dir)).normalize()
        root.addScaledVector(dir,long*.3)
        all.push({root,dir,face,long,rank,tone,open:1})
      }
    }
    for(const lump of lumps)for(let k=Math.round(masses.leaves*lump.size**2/share);k>0;k--){
      const {place:root,face,open}=onMass(lump,masses,r),far=Math.hypot(root.x,root.z),long=size*(.7+.6*r()),most=reach(root.y,root.x,root.z)*.985-long*.4
      if(root.y>.985||far>most)continue
      face.x+=(r()-.5)*.9;face.y+=(r()-.5)*.7;face.z+=(r()-.5)*.9
      face.normalize()
      // The tip points down the slope and away from the trunk.
      const dir=new Point(face.x+(r()-.5)*.8,-.35-hang*(.4+r()),face.z+(r()-.5)*.8)
      dir.addScaledVector(face,-dir.dot(face)).normalize()
      all.push({root,dir,face,long,rank:r(),tone:r(),open})
    }
    const area=size*size*wide*.62
    light=shadeIn(all.map(({root})=>({root,area})),masses.thick)
    leaves=count
    const across=new Point()
    for(const {root,dir,face,long,rank,tone,open} of all){
      opens.push(open)
      const sky=skyOf(light(root))
      across.crossVectors(dir,face).normalize()
      const corner=(u:number,v:number,fold=.24)=>{
        n.copy(dir).multiplyScalar(u).addScaledVector(across,v*wide*.5).addScaledVector(face,fold*Math.abs(v)-.2*u*u)
        const far=n.length()||1
        return vertex(root,n.multiplyScalar(1/far),far*long,rank,sky,leafCode(tone,u,v)/32767*GRAIN[3])
      }
      const base=corner(-.11,0),tip=corner(1.02,0),low=corner(-.11,-1),top=corner(1.02,-1),low2=corner(-.11,1),top2=corner(1.02,1),left=corner(.42,-1,.12),right=corner(.42,1,.12)
      // They run against the clock around whoever sees the upper side.
      for(const [ring,to] of index.entries()){
        if(!ring)to.push(base,low2,top2,base,top2,tip,base,tip,top,base,top,low)
        // The sun finds more gaps than the eye.
        else if((ring===RINGS.length-1?.62:1)/(1+SPREAD*RINGS[ring])**2>=rank*.85)to.push(base,right,tip,base,tip,left)
      }
    }
  }
}

/** A bough bends evenly from one point to the next instead of having a knee at each. The points that shoots grow from stay where they are. */
function bent(stem:Stem):Stem{
  const {points,radii,order}=stem
  if(order>3||points.length<3)return stem
  const all:Point[]=[],thick:number[]=[],last=points.length-1
  for(let i=0;i<last;i++){
    const a=points[i],b=points[i+1],before=points[Math.max(0,i-1)],after=points[Math.min(last,i+2)]
    all.push(a,a.clone().add(b).multiplyScalar(.5625).addScaledVector(before,-.0625).addScaledVector(after,-.0625))
    thick.push(radii[i],(radii[i]+radii[i+1])/2)
  }
  return {...stem,points:[...all,points[last]],radii:[...thick,radii[last]]}
}
/** More points at the foot of a trunk, where the roots spread, and one below the ground for a tree on a bank. */
function rooted({points,radii,...stem}:Stem):Stem{
  const [a,b]=points,[p,q]=radii,at=[0,.08,.18,.34,.6]
  return {...stem,points:[a.clone().addScaledVector(b.clone().sub(a),-.35),...at.map(t=>a.clone().lerp(b,t)),...points.slice(1)],radii:[p,...at.map(t=>p+(q-p)*t),...radii.slice(1)]}
}
/** How much thicker a trunk is on one side at a height: four to six roots run out of it, and further up it is not quite round. */
function rootsAt(a:number,y:number,seed:number){
  const h=Math.max(0,y),many=5+seed%3,root=(.5+.5*Math.cos(many*a+seed+1.3*Math.sin(a+seed)))**2*(.55+.45*Math.sin(a*2+seed*1.7))
  return 1+.5*Math.exp(-h/.03)+1.05*root*Math.exp(-h/.018)+.05*Math.sin(2*a+y*19+seed)+.03*Math.sin(5*a+y*41)
}
