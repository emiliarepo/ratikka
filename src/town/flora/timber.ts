import {random} from '../../core/random.js'
import {Point} from './point.js'
import type {Stem} from './grow.js'
import {SORTS,VARIANTS,leafBox,shareOf,shootOf} from './foliage.js'
import {massesOf,onMass,shadeIn,skyOf,type Masses,type Reach} from './mass.js'

/** Wood thinner than this share of the height is drawn flat, and turns to the eye. */
const FLAT=.0011
/** Half the width in pixels that a twig keeps at a distance in metres, and what that grows by in each metre. The fewer of them are drawn. */
export const LINE=[.42,.0035] as const
/** Metres from which each further copy of a tree serves, and the angle of a pixel that they are cut for. The last two
 * only throw shadows, the first of them those of trees nearby, and always look as if they stood that far away. */
export const RINGS=[0,9,20,45,72,140] as const
/** Which copies throw shadows, and the metres from the eye beyond which the lighter of them is enough. */
export const CAST=4,CAST_FAR=5,CASTS=26
export const PIXEL=.00062
/** A tree lower than this many metres is as fine in the picture as a tall one further away. */
export const SMALL=7.5
/** Metres around the eye in which a dense wood spares nothing. */
export const BESIDE=8
const TALL=15
/** The share of the sky without which a bough has no leaves. */
const DARK=.25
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
/** A corner of a leaf, or of the card of a shoot, says in one number which leaf it is (`sortOf`), which of the shoots of its kind, which of eight greens
 * it has, and which corner this is: at the stalk or the tip, and -1, 0 or 1 to a side. */
export const LEAF={first:21846,tones:8,corners:6,shoots:VARIANTS,sorts:SORTS.length} as const
/** How many of the lowest branches have died, as a share. */
const DEAD=.22
const leafCode=(sort:number,shoot:number,tone:number,u:0|1,v:-1|0|1)=>
  LEAF.first+((sort*LEAF.shoots+shoot)*LEAF.tones+Math.min(LEAF.tones-1,Math.floor(tone*LEAF.tones)))*LEAF.corners+u*3+v+1
/** The green of a leaf, from 0 to 1. */
export const toneOf=(code:number)=>Math.floor((code-LEAF.first)/LEAF.corners)%LEAF.tones/(LEAF.tones-1)

/** The needles of a conifer: how long and how thick they are, how far apart along a shoot, at which angle they stand off it,
 * and how long the part of a shoot is that still has them. */
export interface Needles {long:number;thick:number;apart:number;angle:number;young:number;order:number}
/** The leaves of a broadleaf: which they are and how long a blade is for the height of the tree, how much area the crown has of them, how far apart
 * shoots are along a twig, and how much they hang. */
export interface Leaves {sort:number;size:number;area:number;apart:number;hang:number;masses:Masses}
/** The copy that throws the shadow has leaves that are this much larger with each metre, and as many fewer. */
export const SPREAD=.016
/** Shoots in the picture are this much larger with each metre from the second copy on, and as many fewer. So no leaf is ever smaller than a pixel. */
export const BROADEN=.025
/** On Ultra they stay finer, or a crown across the street would be made of flakes as large as a head. */
export const FINER=.011
export const broad=(range:number,deep=false)=>1+Math.max(0,range-RINGS[1])*(deep?FINER:BROADEN)
/** Far needles are drawn this much thicker with each metre, and fewer. */
export const COARSE=.028

/** A bare tree with all its twigs, and two copies for further away with less of them. They share their vertices.
 *
 * Every vertex is a point on the middle line of a stem. On the trunk the fourth part of `position` is the share of the radius that it would have without its roots. `normal` points out of round wood and along flat wood. `grain`
 * holds the radius, the rank of the twig among those that thin out, how far it is from the root of its stem, and where
 * it lies around the stem: from -.9 to .9 on round wood, and -1 or 1 on the edges of flat wood. A needle has -2 and 2 at
 * its root and 3 at its tip, and says how much of the sky it sees instead of how far along it is. A leaf has its code from 4 on. `normal` points from its stalk to its corner, and the radius is how far that is. */
export function timber(stems:readonly Stem[],seed:number,coat?:Needles|Leaves,reach:Reach=()=>1,deep=false):Timber{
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
  const vertex=(p:Point,way:Point,radius:number,rank:number,along:number,around:number,plain=0)=>{
    const i=count*4
    if(i===grain.length){
      position=larger(position,new Int16Array(i*2))
      grain=larger(grain,new Int16Array(i*2))
      normal=larger(normal,new Int8Array(i*2))
    }
    position[i]=short(p.x);position[i+1]=short(p.y);position[i+2]=short(p.z);position[i+3]=short(plain)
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
    const {parent,node,fold}=stem,held=parent&&parent.radii[node]<=FLAT?ranks.get(parent)??0:0
    const {points,radii,order,more}=stem.order?collared(stem):{...rooted(stem),more:0},last=points.length-1,rank=Math.max(held,r())
    ranks.set(stem,rank)
    const course=(i:number)=>axis.copy(points[Math.min(last,i+1)]).sub(points[Math.max(0,i-1)]).normalize()
    let round=0,along=0
    while(round<last&&radii[round]>FLAT)round++
    if(round){
      const sides=order?radii[0]>.0035?8:6:TRUNK
      // Metres of bark up to each corner. The foot of a trunk spreads, and its bark goes the longer way there.
      const bark=new Float32Array(sides+1),before=new Float32Array(sides+1)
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
          const foot=order?i?1+COLLAR*Math.exp(-Math.max(0,along-(parent?.radii[node]??0)*.8)/(radii[0]*1.2+.0006)):1.2:rootsAt(a,y,seed),wide=radii[i]*foot
          if(i)bark[k]+=order?points[i].distanceTo(points[i-1]):Math.hypot(points[i].distanceTo(points[i-1]),wide-before[k])
          before[k]=wide
          vertex(points[i],n,wide,0,bark[k],(k/sides*2-1)*.9,order?0:1/foot)
        }
        if(i)for(const [ring,to] of index.entries()){
          // Every other corner and bend is enough far away.
          const step=order?ring>1?2:1:ring>1?4:ring?2:1,skip=order&&ring?ring>1?2*fold:fold:1,own=i-more
          // Only the nearest copy shows the collar. The others go from the root of the bough to its first bend.
          if(ring&&more&&own<1)continue
          const back=ring?own%skip?i===round?own%skip:0:skip:1
          if(!back)continue
          const now=count-sides-1,before=now-(ring&&more&&own-back<1?i:back)*(sides+1)
          for(let k=0;k<sides;k+=step)quad(to,before+k,before+k+step,now+k,now+k+step)
        }
      }
    }
    if(round===last){
      // A stem that is still thick where it ends, at a fork or where the saw took it, closes over like a healed cut. It was an open pipe.
      course(last)
      const sides=order?radii[0]>.0035?8:6:TRUNK,rim=count-sides-1,tip=new Point().copy(points[last]).addScaledVector(axis,radii[last]*.45)
      right.addScaledVector(axis,-right.dot(axis)).normalize()
      side.crossVectors(axis,right)
      const mid=count
      for(let k=0;k<=sides;k++){
        const a=k/sides*Math.PI*2
        n.copy(right).multiplyScalar(Math.cos(a)).addScaledVector(side,Math.sin(a))
        vertex(points[last].clone().lerp(tip,.75),n,radii[last]*.72,0,along+radii[last]*.5,(k/sides*2-1)*.9)
      }
      const top=vertex(tip,axis,0,0,along+radii[last],0)
      for(const [ring,to] of index.entries()){
        const step=order?ring>1?2:1:ring>1?4:ring?2:1
        for(let k=0;k<sides;k+=step){
          quad(to,rim+k,rim+k+step,mid+k,mid+k+step)
          to.push(mid+k,mid+k+step,top)
        }
      }
      continue
    }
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
      const parts=ring?Math.max(1,Math.ceil(pieces/fold/(ring===1?2:order>2?6:ring*2-1))):pieces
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
        const open=opens[i/4-leaves]??1,more=i/4<leaves?0:.12*(open-.7)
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

  /** Shoots at the last twigs and on the masses. Nearby each of their leaves stands for itself, a card from which its picture cuts it
   * out. Further away one card shows the whole shoot. */
  function leaf(stems:readonly Stem[],{sort,size,area,apart,hang,masses}:Leaves){
    interface Place {root:Point;dir:Point;face:Point;long:number;rank:number;open:number}
    const all:Place[]=[],box=leafBox(sort),fill=shareOf(sort)*(box.to-box.from)*box.half*2,own=(shoot:number)=>shootOf(sort,shoot).leaves.reduce((sum,{long})=>sum+long*long,0)*fill*size*size
    const each=Array.from({length:LEAF.shoots},(_,shoot)=>own(shoot)).reduce((a,b)=>a+b)/LEAF.shoots,length0=shootOf(sort,0).long*size
    // Most leaves lie on the masses, like tiles on a roof. Those along the twigs between them are few, so that each mass has shade below it.
    const grew=massesOf(stems,masses,reach,r),share=grew.reduce((sum,m)=>sum+m.size**2,0)
    // What stands in the shade of the others gets no leaves. There the boughs show, and the sky behind them.
    const under=shadeIn(grew.flatMap(({at,size:wide,tufts})=>tufts.map(way=>({root:at.clone().addScaledVector(way,wide*.7),area:area*wide**2/share/tufts.length}))),masses.thick)
    const lit=(p:Point)=>skyOf(under(p)),lumps=grew.filter(({at})=>lit(at)>DARK)
    const held=(p:Point)=>lumps.some(({at,size})=>Math.abs(p.y-at.y)<size*.8&&Math.hypot(p.x-at.x,p.z-at.z)<size)
    for(const {points,order} of stems){
      if(order<3)continue
      const last=points.length-1
      let length=0
      for(let i=1;i<=last;i++)length+=points[i].distanceTo(points[i-1])
      if(r()>(held(points[last])?.8:.16)||lit(points[last])<DARK)continue
      const many=Math.max(1,Math.round((order===3?length*.45:length)/(apart*length0)))
      for(let k=0;k<many;k++){
        const t=1-(k/many)*(order===3?.45:.95),at=Math.min(last-1,Math.floor(t*last)),root=points[at].clone().lerp(points[at+1],t*last-at),dir=new Point(),face=new Point()
        axis.copy(points[at+1]).sub(points[at]).normalize()
        side.set(axis.z,0,-axis.x)
        if(side.lengthSq()<.02)side.set(1,0,0)
        // They stand off to both sides of the twig, and their tips hang.
        side.normalize().multiplyScalar((k%2?1:-1)*(.6+.7*r()))
        dir.copy(axis).multiplyScalar(k?.6:1).add(side.multiplyScalar(k?1:.2))
        dir.y-=hang*(.35+.8*r())
        dir.x+=(r()-.5)*.5
        dir.z+=(r()-.5)*.5
        dir.normalize()
        // Shoots of one twig lie in a layer that looks up and out of the crown. Between two layers it is dark.
        const out=.55/Math.max(.03,Math.hypot(root.x,root.z))
        face.set(root.x*out+(r()-.5)*1.1,1,root.z*out+(r()-.5)*1.1).addScaledVector(dir,-face.dot(dir)).normalize()
        // The last shoot goes on where the twig ends.
        if(k)root.addScaledVector(dir,-length0*.1)
        all.push({root,dir,face,long:size*(.8+.4*r()),rank:r(),open:1})
      }
    }
    // Every shoot of a mass has wood within reach, or it would hang in the air.
    const wood=new Map<number,Point[]>(),CELL=.03,cell=(x:number,y:number,z:number)=>(Math.round(x/CELL)+64)*16384+(Math.round(y/CELL)+8)*128+Math.round(z/CELL)+64
    for(const {points,order} of stems)if(order>1)for(const p of points){
      const key=cell(p.x,p.y,p.z),list=wood.get(key)
      if(list)list.push(p)
      else wood.set(key,[p])
    }
    const bearer=(p:Point)=>{
      let best:Point|undefined,least=Infinity
      for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(let k=-1;k<2;k++)for(const q of wood.get(cell(p.x+i*CELL,p.y+j*CELL,p.z+k*CELL))??[]){
        const d=(q.x-p.x)**2+(q.y-p.y)**2+(q.z-p.z)**2
        if(d<least){least=d;best=q}
      }
      return best
    }
    for(const lump of lumps)for(let k=Math.round(area/each*lump.size**2/share);k>0;k--){
      const {place,face,open}=onMass(lump,masses,r),far=Math.hypot(place.x,place.z),long=size*(.8+.4*r()),most=reach(place.y,place.x,place.z)*(.985-.2*r()**2)-length0*.3
      if(place.y>.985||far>most)continue
      const twig=bearer(place)
      if(!twig)continue
      const gap=twig.distanceTo(place),held=length0*(.25+.45*r())
      if(gap>held)place.lerp(twig,1-held/gap)
      face.x+=(r()-.5)*1.1;face.y+=(r()-.5)*.8;face.z+=(r()-.5)*1.1
      face.normalize()
      // The tip points down the slope and away from the trunk.
      const dir=new Point(face.x+(r()-.5)*.9,-.2-hang*(.3+r()),face.z+(r()-.5)*.9)
      dir.addScaledVector(face,-dir.dot(face)).normalize()
      all.push({root:place.addScaledVector(dir,-length0*.5),dir,face,long,rank:r(),open})
    }
    light=shadeIn(all.map(({root,dir})=>({root:root.clone().addScaledVector(dir,length0*.5),area:each})),masses.thick)
    leaves=count
    const across=new Point(),tip=new Point(),over=new Point(),up=new Point(),stand=new Point()
    /** The corners at the stalk and then those at the tip. A shoot has one more in the middle of each, from which its sides fall by `fold`. */
    const corners=(sides:readonly (-1|0|1)[],open:number,root:Point,along:Point,wide:Point,high:Point,from:number,to:number,half:number,fold:number,nod:number,code:(u:0|1,v:-1|0|1)=>number,rank:number,sky:number)=>{
      const first=count
      for(const u of [0,1] as const)for(const v of sides){
        const x=u?to:from
        n.copy(along).multiplyScalar(x).addScaledVector(wide,v*half).addScaledVector(high,-fold*Math.abs(v)*half-(u?nod*to:0))
        // The middle of the stalk lies on the root itself and still has to look somewhere: without a direction its place in the map of the sun is no number, and
        // the whole card was sunlit in the shade of a house.
        const far=n.length()||1e-6
        if(far<1e-5)n.copy(along).multiplyScalar(far)
        vertex(root,n.multiplyScalar(1/far),far,rank,sky,code(u,v)/32767*GRAIN[3])
        opens.push(open)
      }
      return first
    }
    for(const [place,{root,dir,face,long,rank,open}] of all.entries()){
      const shoot=place%LEAF.shoots,plan=shootOf(sort,shoot),sky=skyOf(light(root)),tone=r()
      across.crossVectors(face,dir).normalize()
      const card=corners([-1,0,1],open,root,dir,across,face,0,plan.long*long,plan.half*long,.16,.1,(u,v)=>leafCode(sort,shoot,tone,u,v),rank,sky)
      for(const [ring,to] of index.entries())if(ring&&ring<CAST&&rank*.85<=1.1/broad(RINGS[ring],deep)**2){
        // Nobody sees from 20 m that a card is bent.
        if(ring>1)to.push(card,card+2,card+5,card,card+5,card+3)
        else to.push(card,card+1,card+4,card,card+4,card+3,card+1,card+2,card+5,card+1,card+5,card+4)
      }
      for(const [k,{x,y,a,long:l,tone:mine,roll,nod}] of plan.leaves.entries()){
        const c=Math.cos(a),s=Math.sin(a),lean=Math.cos(roll*.8),fall=Math.sin(roll*.8),drop=-.16*Math.abs(y)/plan.half-.1*x/plan.long
        stand.copy(root).addScaledVector(dir,x*long).addScaledVector(across,y*long).addScaledVector(face,drop*plan.half*long+(k%3-1)*.05*long)
        tip.copy(dir).multiplyScalar(c).addScaledVector(across,s)
        over.copy(across).multiplyScalar(c).addScaledVector(dir,-s).multiplyScalar(lean).addScaledVector(face,fall)
        up.crossVectors(tip,over)
        if(up.dot(face)<0)up.multiplyScalar(-1)
        const first=corners([-1,1],open,stand,tip,over,up,box.from*l*long,box.to*l*long,box.half*l*long,0,.12+nod*.45,(u,v)=>leafCode(sort,shoot,Math.min(.99,mine*.7+tone*.3),u,v),Math.min(1,Math.max(0,rank+(k-4)*.0035)),sky)
        index[0].push(first,first+1,first+3,first,first+3,first+2)
        // The sun finds more gaps than the eye.
        for(const ring of [CAST,CAST_FAR] as const)if(.62/(1+SPREAD*RINGS[ring])**2>=rank*.85)index[ring].push(first,first+1,first+3)
      }
    }
  }
}

/** Corners around a trunk nearby, and by how much a bough is thicker where it leaves its parent. */
const TRUNK=32,COLLAR=.55
/** Two more points where a thick bough comes out of its parent, for its collar. `more` says how many there are. */
function collared(stem:Stem):Stem&{more:number}{
  const {points,radii,parent,node,order}=stem,out=(parent?.radii[node]??0)*.85
  if(!parent||order>2||radii[0]<.0028||points.length<2)return {...stem,more:0}
  const [a,b]=points,long=a.distanceTo(b),at=[out/long,(out+radii[0]*1.3)/long].filter(t=>t>.02&&t<.95)
  return {...stem,points:[a,...at.map(t=>a.clone().lerp(b,t)),...points.slice(1)],radii:[radii[0],...at.map(t=>radii[0]+(radii[1]-radii[0])*t),...radii.slice(1)],more:at.length}
}
/** More points at the foot of a trunk, where the roots spread, and one a metre below the ground, so that a tree on a bank does not end above it. */
function rooted({points,radii,...stem}:Stem):Stem{
  const [a,b]=points,[p,q]=radii,at=[-.06,.03,.09,.17,.28,.44,.68]
  return {...stem,points:[a.clone().addScaledVector(b.clone().sub(a),-1.35),...at.map(t=>a.clone().lerp(b,t)),...points.slice(1)],radii:[p,...at.map(t=>p+(q-p)*t),...radii.slice(1)]}
}
/** How much thicker a trunk is on one side at a height: four to six roots run out of it, and further up it is not quite round. */
function rootsAt(a:number,y:number,seed:number){
  const h=Math.max(-.004,y),many=5+seed%3,root=(.5+.5*Math.cos(many*a+seed+1.3*Math.sin(a+seed)))**2*(.55+.45*Math.sin(a*2+seed*1.7))
  return 1+.4*Math.exp(-h/.028)+.5*root*Math.exp(-h/.02)+.05*Math.sin(2*a+y*19+seed)+.03*Math.sin(5*a+y*41)
}
