type Limb=[Vector3,Vector3,number,number,number]
/** A spray grows from `p` along `v` and spreads along `u`. `lobe` is the middle of the foliage on its bough. */
interface Card {p:Vector3;u:Vector3;v:Vector3;shade:number;lobe:Vector3}
export interface TreeModel {limbs:Limb[];cards:Card[];width:number}
/** The share of a spray that lies behind its root. */
export const ROOT=.08
import { BufferGeometry, Float32BufferAttribute, Int8BufferAttribute, Vector3 } from 'three'
import {initialLevel} from '../../render/levels.js'
import { random } from '../../core/random.js'

const V=(x:number,y:number,z:number)=>new Vector3(x,y,z)
const radial=(a:number,d:number,y:number)=>V(Math.sin(a)*d,y,Math.cos(a)*d)
const up=V(0,1,0)

export const species=['birch','linden','pine','spruce','bush','grass','flower',
  'maple','oak','rowan','willow','cherry',
  // Pruned for the traffic below: the crown starts higher and is slimmer.
  'street birch','street linden','street maple','street oak'] as const
// Atlas cell and card layout shared by each plant. New broadleaf species reuse
// the birch or linden spray and differ in silhouette and seasonal tint.
export const crown:readonly number[]=[0,1,2,3,4,5,6,1,1,0,0,1,0,1,1,1]
interface Profile {
  width:number
  /** Where the crown begins, as a fraction of the height. */
  base:number
  trunk:number
  /** How many boughs leave the trunk, and how far each climbs to its tip. */
  boughs:number
  rise:number
  /** From 0, straight out, to 1, up first and then over. */
  arch:number
  /** How far the last shoots hang, and how long a spray is. */
  hang:number
  spray:number
}
const broad:Profile={width:.84,base:.2,trunk:1,boughs:12,rise:.3,arch:.6,hang:.1,spray:.146}
const slim:Profile={...broad,base:.36,rise:.27,spray:.118}
export const profiles:Record<number,Profile>={
  0:{...broad,width:.64,base:.17,trunk:.7,boughs:11,rise:.27,arch:.8,hang:.6,spray:.124},
  1:broad,
  7:{...broad,width:.86,base:.18,trunk:1.15,boughs:11,rise:.34,arch:.4,hang:.02,spray:.15},
  8:{...broad,width:1.05,base:.16,trunk:1.7,boughs:10,rise:.25,arch:.2,hang:.04,spray:.155},
  9:{...broad,width:.53,base:.28,trunk:.6,boughs:11,rise:.3,arch:.7,hang:.1,spray:.095},
  10:{...broad,width:.64,base:.12,trunk:.85,boughs:12,rise:.3,arch:.9,hang:.85,spray:.13},
  11:{...broad,width:.76,base:.2,trunk:.9,boughs:11,rise:.33,arch:.4,hang:.05,spray:.13},
  12:{...slim,width:.44,trunk:.7,boughs:11,arch:.8,hang:.5,spray:.096},
  13:{...slim,width:.55},
  14:{...slim,width:.6,trunk:1.1,boughs:11,rise:.31,arch:.4,hang:.02,spray:.125},
  15:{...slim,width:.68,trunk:1.35,boughs:11,rise:.26,arch:.3,hang:.03,spray:.13}
}
/** How far a crown may reach at a height. compiler/crowns.json holds the same limits, and keeps trees clear of trains. */
export function outline(width:number,base:number,y:number){
  const t=(y-base)/(1-base)
  if(t<=0)return 0
  return .455*width*Math.min(1,(t/.34)**.6)*(t<.38?1:1-.84*((t-.38)/.62)**1.8)
}

/** The same for a pine and for a spruce. */
export const evergreenOutline=(pine:boolean,y:number)=>pine
  ?.3*Math.min(1,Math.max(0,(y-.43)/.09))**.5*(1-.62*Math.max(0,(y-.58)/.42)**1.15):.246*(1-Math.min(1,y))**.86+.012

/** Places on a spray that have to stay inside the outline, across and along it. */
const HELD=[[0,.42],[-.35,.6],[.35,.6],[-.25,.85],[.25,.85],[0,.92]] as const
const widths=[.66,.84,.64,.5,1.64,1.6,1.6]
/** How wide a tree is for its height. */
export const widthOf=(id:number)=>crown[id]<2?profiles[id].width:widths[crown[id]]
export function model(species:number):TreeModel {
  const id=crown[species],r=random(3209+species),limbs:Limb[]=[],cards:Card[]=[]
  const width=id<2?profiles[species].width:widths[id]
  /** A spray that leaves `p` in the direction `d`, turned about its stem by `roll`. */
  const spray=(p:Vector3,d:Vector3,w:number,l:number,roll:number,shade:number,lobe:Vector3)=>{
    const v=d.clone().normalize(),flat=V(v.z,0,-v.x)
    if(flat.lengthSq()<1e-4)flat.set(1,0,0)
    const u=flat.normalize().applyAxisAngle(v,roll).multiplyScalar(w)
    v.multiplyScalar(l)
    if(id===4){
      // A shrub keeps off the path beside it, and clear of the ground.
      const far=Math.hypot(p.x+v.x,p.z+v.z),over=Math.max(0,1-(.38+.14*r())/far)
      v.x-=(p.x+v.x)*over;v.z-=(p.z+v.z)*over
      p=p.clone()
      p.y+=Math.max(0,.056-p.y-(.5-ROOT)*v.y+.5*Math.hypot(u.y,v.y))
    }
    cards.push({p,u,v,shade,lobe})
  }
  if(id>=5) {
    for(let i=0;i<4;i++) cards.push({p:V(0,ROOT,0),u:radial(i*.785+Math.PI/2,width,0),v:V(0,1,0),shade:.95,lobe:V(0,.5,0)})
    return {limbs,cards,width}
  }
  if(id===4){
    // Several stems spring from one rootstock. Each divides above the foot,
    // leaving gaps between the high shoots and the spreading lower boughs.
    const stump=V(0,.044,0)
    limbs.push([V(0,0,0),stump,.055,.04,8],[stump,V(0,.14,0),.04,.024,8])
    for(let i=0;i<12;i++){
      const a=i*2.4+r()*.55,reach=.17+.53*r()
      const root=radial(a,.16*r(),0),joint=radial(a,reach*.57,.17+r()*.19)
      // A few shoots of this year stand above the rest.
      const height=i%4===1?.93-.2*reach:.8-.42*reach-.24*r()
      const knee=root.clone().lerp(joint,.42)
      knee.add(radial(a+1.57,.026,.015))
      limbs.push([root,knee,.026,.017,4],[knee,joint,.017,.01,4])
      for(const side of [-1,1]){
        const yaw=a+side*(.22+r()*.52)
        const tip=radial(yaw,reach,height+(r()-.5)*.24)
        const crook=joint.clone().lerp(tip,.63).add(radial(yaw+side*1.57,.032,0))
        limbs.push([joint,crook,.011,.007,3],[crook,tip,.007,0,3])
        // Woody tips survive even when a leaf spray is seen edge on.
        for(const fork of [-1,1]){
          const end=tip.clone().add(radial(yaw+fork*(.84+.3*Math.sin(a)),.067,.083+side*fork*.033))
          end.y=Math.min(.99,end.y)
          limbs.push([tip,end,.005,0,3])
        }
        const low=joint.clone().lerp(crook,.5),lobe=joint.clone().lerp(tip,.5)
        // Where a shrub stands in the light its leaves reach the ground.
        spray(radial(a+side*.26,.12+.2*r(),.1),radial(a+side*(.3+r()*.5),1,.2+r()*.3),.36,.32+r()*.1,(r()-.5)*.8,.5,lobe)
        spray(crook,radial(yaw+side*.3,.6,.9),.3+r()*.12,.33+r()*.12,(r()-.5)*1.9,.74+tip.y*.44,lobe)
        spray(low,radial(yaw-side*.9,.9,.55),.32,.34+r()*.1,(r()-.5)*2.2,.62+tip.y*.3,lobe)
        spray(low,radial(yaw+side*1.1,1,.12+r()*.2),.32,.36,(r()-.5)*1.2,.55,lobe)
      }
    }
    return {limbs,cards,width}
  }
  const leafy=id<2,pine=id===2
  const form=leafy?profiles[species]:{...broad,base:pine?.47:.05,trunk:1}
  const radius=[.0125,.014,.0115,.011][id]*form.trunk
  const spine=(t:number)=>V(Math.sin(t*8)*.009*t+(leafy?.011*Math.sin(t*11)*t:pine?.012*Math.sin(t*9):0),t,
    .012*t*t+(leafy?.006*Math.sin(13*t)*t:0))
  const rings=[0,.028,.09,.18,.26,.34,.45,.56,.67,.78,.9,.97]
  const girth=(t:number)=>radius*(1-.98*t)*(1+.48*Math.exp(-57*t))
  for(let i=1;i<rings.length;i++) {
    const a=rings[i-1],b=rings[i]
    limbs.push([spine(a),spine(b),girth(a),girth(b),8])
  }
  // Attach to the straight segment between the two visible rings.
  const attachment=(y:number)=>{
    const i=rings.findIndex(t=>t>=y),a=rings[i-1],b=rings[i]
    return spine(a).lerp(spine(b),(y-a)/(b-a))
  }
  const reach=(y:number)=>leafy?outline(width,form.base,Math.min(1,y)):evergreenOutline(pine,y)
  // The square of the least reach in each 64th of the height. Most sprays lie within it and need no closer look.
  const free=Array.from({length:66},(_,i)=>reach(i/64)).map((v,i,all)=>(Math.min(v,all[i+1]??0)*.96)**2)
  /** Hold a spray inside the outline, and away from the ground below the crown. */
  const hold=({p,u,v}:Card)=>{
    for(let turn=0,moved=true;moved&&turn<3;turn++){
      moved=false
      for(const [x,y] of HELD){
        const ax=p.x+u.x*x+v.x*y,ay=p.y+u.y*x+v.y*y,az=p.z+u.z*x+v.z*y
        if(ax*ax+az*az<(free[Math.floor(ay*64)]??0))continue
        const far=Math.hypot(ax,az),over=far-reach(ay)*.97
        if(over<=0)continue
        moved=true
        const k=over/far/(y+.3)
        v.x-=ax*k;v.z-=az*k
        u.multiplyScalar(1-Math.min(.2,over*2))
      }
    }
    const high=p.y+v.y-.985
    if(high>0)v.y-=high
    const low=form.base+.02-p.y-v.y
    if(leafy&&low>0)v.y+=low
  }
  if(id===3){
    // Tiers of boughs that sag from the stem and lift their tips. Every bough
    // carries one flat spray and a curtain of twigs that hang below it.
    const count=66
    for(let i=0;i<count;i++){
      const t=(i+r()*.6)/count,y=.045+t**.92*.895,a=i*2.4+r()*.5
      const d=reach(y)*(.62+r()*.37),sag=d*(.34-.62*t+r()*.12)
      const root=attachment(y),tip=root.clone().add(radial(a+.1,d*.74,-sag)),b=radius*.3*(1-t*.75)
      limbs.push([root,tip,b,b*.2,t<.5?4:3])
      const out=radial(a+.1,1,.12-sag/d*.72),shade=.62+.3*t+r()*.22
      // Two sprays follow each other along the bough, each with twigs that hang below it.
      for(const [f,l] of [[.12,.6],[.46,.62]] as const){
        const start=root.clone().lerp(tip,f),side=(f<.2?-1:1)*(i%2?.3:-.3)
        spray(start,out.clone().add(radial(a+1.57,side,0)),d*(.5+r()*.24)+.018,d*l,(r()-.5)*.8,shade*1.12,V(0,y,0))
        spray(start,out,d*.42+.018,d*l,1.3+r()*.6,shade*.84,V(0,y,0))
      }
      if(i%3===0)spray(root.clone().lerp(tip,.36),radial(a+(r()<.5?-1:1)*.85,1,-.2),d*.4+.018,d*.5,(r()-.5)*1.3,shade,V(0,y,0))
    }
    // The leader stands free above the last tier.
    for(let i=0;i<3;i++)spray(attachment(.915),radial(i*2.1,.12,1),.045,.075,i*1.05,1,V(0,.9,0))
    for(const c of cards)hold(c)
    return {limbs,cards,width}
  }
  if(pine){
    // Boughs of very unequal length carry flat clouds of needles at their ends, with sky between them.
    const count=15
    for(let i=0;i<count;i++){
      const t=(i+r()*.7)/count,y=.5+t*.405,a=i*2.4+r()*.8
      const strong=i%3===1?.55:1,d=reach(Math.min(.95,y+.05))*(.55+r()*.4)*strong,climb=(.012+.1*t+r()*.045)
      const root=attachment(y),b=radius*.52*(1-t*.6)
      const bend=root.clone().add(radial(a-.2,d*.45,climb*.1-.012*(1-t))),knee=root.clone().add(radial(a+.12,d*.76,climb*.55))
      const tip=root.clone().add(radial(a,d*.95,climb))
      limbs.push([root,bend,b,b*.8,4],[bend,knee,b*.8,b*.55,4],[knee,tip,b*.55,b*.25,3])
      const ends:[Vector3,number][]=[[tip,a]]
      for(const [from,side,far] of [[bend,1,.5],[bend,-1,.42],[knee,1,.34],[knee,-1,.36]] as const){
        if(r()<.14)continue
        const yaw=a+side*(.75+r()*.5),end=from.clone().add(radial(yaw,d*far*(.7+r()*.5),climb*.45+.012))
        limbs.push([from,end,b*.36,b*.12,3])
        ends.push([end,yaw])
      }
      const lobe=knee.clone()
      for(const [end,yaw] of ends)for(let j=0;j<3;j++){
        const l=.092+r()*.036
        spray(end,radial(yaw+(j-1)*1.15+r()*.4,1,.42+r()*.5),l*1.12,l,(r()-.5)*1.7,.7+.24*t+.2*r(),lobe)
      }
    }
    for(let i=0;i<5;i++)spray(attachment(.93),radial(i*1.26,.8,.9),.1,.085,(r()-.5)*1.5,1.05,V(0,.93,0))
    for(const c of cards)hold(c)
    return {limbs,cards,width}
  }
  // Every bough climbs away from the trunk and divides again and again. The last
  // shoots carry small sprays, so that the wood shows through the gaps between them.
  const {boughs}=form
  for(let i=0;i<boughs;i++){
    const t=(i+r()*.55)/boughs,a=i*2.4+r()*.7
    // A weak bough here and there leaves a window in the crown.
    const weak=i%4===2?.5+.2*r():.84+.24*r(),high=form.base+.09+(.95-form.base-.09)*t**.82+(r()-.5)*.05
    const y=Math.max(form.base*.94+.02*r(),Math.min(.9,high-form.rise*(1.05-.5*t)*(.8+.35*r()))),d=reach(high)*.8*weak
    const root=attachment(y),b=radius*(.62-.28*t)
    // Leaders keep to the steep line of the trunk before they arch over.
    const along=(f:number)=>{
      const out=f+(form.arch*.5)*(f*f-f)*(1.4-.5*t),up=f+form.arch*.62*(f-f*f)
      return root.clone().add(radial(a+.22*Math.sin(f*5+i),d*out,(high-y)*up))
    }
    const joints=[root,along(.3),along(.55),along(.79),along(1)]
    const lobe=joints[2].clone().lerp(joints[4],.35)
    for(let j=1;j<5;j++){
      const k=1-(j-1)*.235
      limbs.push([joints[j-1],joints[j],b*(k+.1),b*(j===4?.13:k-.13),j<3?4:3])
    }
    const shoots:[Vector3,number,number][]=[[joints[4],a,1]]
    for(let j=1;j<4;j++)for(const side of [-1,1]){
      if(j===1&&(side>0)===(i%2>0)&&t>.25)continue
      const yaw=a+side*(.62+r()*.62),long=d*(.5-.075*j)*(.72+r()*.55)+.022
      const lift=(high-y)*(.22+.2*r())*(1-form.hang)+long*(.16-.3*form.hang)
      const knee=joints[j].clone().add(radial(yaw-side*.22,long*.52,lift*.72)),end=joints[j].clone().add(radial(yaw+side*.12,long,lift))
      const far=Math.hypot(end.x,end.z),most=reach(end.y)*.86
      if(far>most){end.x*=most/far;end.z*=most/far}
      end.y=Math.max(form.base+.05,Math.min(.95,end.y))
      const w=b*(.42-.07*j)
      limbs.push([joints[j],knee,w,w*.62,3],[knee,end,w*.62,0,3])
      shoots.push([end,yaw,.94],[knee,yaw-side*.5,.8])
    }
    for(const [p,yaw,size] of shoots){
      const rel=Math.min(1,Math.hypot(p.x,p.z)/Math.max(.05,reach(p.y)))
      for(let j=0;j<3;j++){
        const l=form.spray*size*(.8+r()*.42),turn=(j-1)*(.95+r()*.35)
        const droop=.18+.75*t-.3*Math.abs(j-1)-form.hang*(1.05+.6*r())*(1.1-.6*t)+(r()-.5)*.9
        spray(p,radial(yaw+turn,1,droop),l*(.86+r()*.2),l,(r()-.5)*2.9,(.52+.44*rel+.16*r())*(.86+.18*t),lobe)
      }
    }
  }
  // The leader ends in a fork of its own.
  const crest=attachment(.94)
  for(let i=0;i<6;i++)spray(crest,radial(i*2.4,.45+.2*(i%3),1-form.hang*.4),form.spray*.8,form.spray*.85,(r()-.5)*2,1.05,V(0,.86,0))
  for(const c of cards)hold(c)
  return {limbs,cards,width}
}

// Unit-height meshes, shared across every tile. Crown normals span the leaf
// cards so diffuse illumination follows the canopy instead of each flat face.
export function geometry(m:TreeModel,species:number) {
  const id=crown[species]
  const position:number[]=[],normal:number[]=[],uv:number[]=[],color:number[]=[],index:number[]=[]
  // Four signed bytes on the shared mesh. The first three point back to the
  // supporting twig, the last varies the fullness of whole clusters together.
  const sprig:number[]=[]
  const phone=initialLevel.compact&&id<2
  let secondary=false
  const summer:number[]=[]
  function vertex(p:Vector3,n:Vector3,cell:number,u:number,v:number,s:number,tip?:Vector3) {
    if(tip){
      const offset=(v:number)=>Math.round(Math.max(-1,Math.min(1,v*3))*127)
      sprig.push(offset(tip.x-p.x),offset(tip.y-p.y),offset(tip.z-p.z),Math.round(127*Math.sin(tip.x*8+tip.y*13+tip.z*11)))
    }else sprig.push(0,0,0,0)
    position.push(p.x,p.y,p.z)
    normal.push(...n)
    uv.push((cell%4+u)/4,(secondary?-1:1)*(1-(Math.floor(cell/4)+v)/4))
    // The grey shade needs only red and blue. Green stores one fade
    // order for all corners of a spray without another vertex buffer.
    const order=initialLevel.compact&&id<2&&tip ? .5+.5*Math.sin(tip.x*137+tip.y*213+tip.z*97):s
    color.push(s,order,s)
  }
  function quad(k:number,target=index) {target.push(k,k+1,k+2,k+2,k+1,k+3)}
  // Use the same contact shade on both sides of each shared trunk ring.
  const bark=(y:number)=>.13+.73*(1-Math.exp(-17*y))
  for(const [a,b,w,v,sides] of m.limbs) {
    secondary=initialLevel.compact&&id<2&&v===0
    // Shared horizontal rings leave no cracks at bends in the trunk.
    const axis=sides===8?up:b.clone().sub(a).normalize()
    // Put the ridge of a bough on top, where it can hold winter snow.
    const right=sides===8?V(0,0,-1):up.clone().addScaledVector(axis,-axis.y).normalize()
    const side=axis.clone().cross(right)
    const cell=id===0 && (sides===8 || w>.002)?7:15
    const start=position.length/3
    // Fine twigs end in a single point. Their bark is subpixel at street
    // distance, so wrap the final face back to the first vertex.
    if(v===0)vertex(b,axis,cell,.5,.03,bark(b.y))
    for(let i=0;i<(v===0?sides:sides+1);i++) {
      const angle=-i*2*Math.PI/sides
      const n=right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle))
      const u=cell===7?.03+.94*i/sides:(id===2||id===3?.506:.03)+.462*i/sides
      if(v===0)index.push(start+1+i,start,start+1+(i+1)%sides)
      else if(i<sides)quad(position.length/3)
      // Root flares share the angles and heights of the trunk rings, so their seams stay closed.
      const flare=sides===8?.125*Math.cos(angle*4+species*.31):0
      const girth=(y:number)=>1+flare*Math.max(0,1-y/.06)+(sides===8?.064*Math.sin(2*angle+species+y*17):0)
      vertex(a.clone().addScaledVector(n,w*girth(a.y)),n,cell,u,.81,bark(a.y))
      if(v!==0)vertex(b.clone().addScaledVector(n,v*girth(b.y)),n,cell,u,.03,bark(b.y))
    }
    // Snow sits along the upper face of the wood. Wind leaves short,
    // asymmetric cushions, thinner and less frequent near the tips.
    if(initialLevel.compact&&id<4&&sides!==8&&w>.0009&&Math.abs(axis.y)<.96){
      // A low rounded drift follows the upper face to the next joint.
      // Let the two ridges overlap a little at forks and taper at tips.
      const k=position.length/3
      const thick=w>.0024
      for(const t of thick?[-.09,.47,1.08]:[-.09,1.08]){
        const radius=Math.max(0,w+(v-w)*t)
        const load=Math.min(1,radius/.003)
        const crest=1.48+.23*Math.sin(a.y*146+b.x*182+t*6)+load*(t<0?1.32:.67)
        for(const cross of [-1,0,1]){
          const round=thick&&t!==.47?.8:1
          const q=a.clone().lerp(b,t).addScaledVector(side,cross*radius*(.91+.2*load)*round).addScaledVector(right,(cross?.52:crest*round)*radius)
          vertex(q,right,cell,.5,.92,cross?.81:1.12)
        }
      }
      for(const i of thick?[0,1,3,4]:[0,1])index.push(k+i,k+i+1,k+i+3,k+i+3,k+i+1,k+i+4)
    }else if(sides!==8&&w>.002&&(v>0||id===4)&&Math.abs(axis.y)<(id===4?.96:.78)){
      const k=position.length/3
      const drift=.5+.5*Math.sin(b.y*157+a.x*23+b.z*127)
      const start=.11*drift,end=v?.95-.35*drift:.79
      const snow=(t:number,across:number,height:number,light:number)=>{
        const radius=w+(v-w)*t
        const p=a.clone().lerp(b,t).addScaledVector(side,across*radius).addScaledVector(right,height*radius)
        vertex(p,right,cell,.5,.92,light)
      }
      snow(start,-.81,.78,.72)
      snow(start+.08,.93,.8,.83)
      snow((start+end)/2,0,id===4?1.95:1.75,1.07)
      snow(end-.04,-.78,.82,.77)
      snow(end,.7,.77,.71)
      index.push(k,k+1,k+2,k,k+2,k+3,k+2,k+1,k+4,k+3,k+2,k+4)
    }
  }
  // A leaf faces out of the crown, out of its own bough and off the plane of its spray, and always
  // somewhat towards the sky. So every bough has a light and a dark side, and not every spray.
  const centre=[.55,.55,.7,.4,.45,.5,.5][id],r=.5*m.width,face=V(0,0,0),n=V(0,0,0)
  for(const [i,{p,u,v,shade,lobe}] of m.cards.entries()) {
    secondary=phone&&i%2===1
    quad(position.length/3,secondary?summer:index)
    const long=v.length()
    face.crossVectors(v,u).normalize()
    if(face.y+.4*(face.x*p.x+face.z*p.z)/r<0)face.negate()
    for(const y of [0,1]) for(const x of [-.5,.5]) {
      const q=p.clone().addScaledVector(u,x).addScaledVector(v,y-ROOT)
      // Leaves weigh down the far end of a spray, one corner more than the other.
      if(id<4&&y)q.y-=long*(x>0?.17:.05)
      if(id<5)q.y=Math.max(0,Math.min(1,q.y))
      if(id>=5)n.set(q.x,.17+q.y*.15,q.z)
      else{
        n.set(q.x/r,(q.y-centre)/(1-centre)+.2,q.z/r).multiplyScalar(id===3?.9:.62)
        n.addScaledVector(q.clone().sub(lobe),(id===3?.4:.52)/Math.max(.04,q.distanceTo(lobe))).addScaledVector(face,.5)
        n.y+=.22
      }
      // The root of a spray and the middle of the crown see less of the sky than the tips.
      const open=Math.min(1,(q.x*q.x+q.z*q.z)/(r*r)*1.15+.55*q.y*q.y)
      const s=id>=5?shade*(.88+.39*(y-.5)):shade*(.8+.36*y)*(id===4?.67+.42*open:.34+.78*open**1.25)
      vertex(q,n.normalize(),id,x*.94+.5,.97-y*.94,s,id<4?p:undefined)
    }
  }
  // The leaf-only triangles follow the woody crown in the same index
  // buffer. In winter they never reach the vertex or shadow passes.
  const winter=index.length
  index.push(...summer)
  const mesh=buffers(position,normal,uv,color,index)
  if(summer.length)mesh.userData.winter=winter
  mesh.setAttribute('sprig',new Int8BufferAttribute(sprig,4,true))
  return mesh
}

/** The card of a tree far away. It turns to the eye in the shader. */
export function distant() {
  const position:number[]=[],normal:number[]=[],uv:number[]=[],color:number[]=[]
  for(const y of [0,1]) for(const x of [-.5,.5]) {
    position.push(x,y,0)
    normal.push(0,1,0)
    uv.push((x*.94+1.5)*.5,(.03+y*.94)*.5)
    const s=y?.96:.5
    color.push(s,s,s)
  }
  return buffers(position,normal,uv,color,[0,1,2,2,1,3])
}

function buffers(position:number[],normal:number[],uv:number[],color:number[],index:number[]) {
  const g=new BufferGeometry()
  for(const [name,data] of Object.entries({position,normal,uv,color}))
    g.setAttribute(name,new Float32BufferAttribute(data,name==='uv'?2:3))
  g.setIndex(index)
  return g
}
