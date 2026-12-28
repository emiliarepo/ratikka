type Limb=[Vector3,Vector3,number,number,number]
interface Card {p:Vector3;w:number;h:number;yaw:number;angle:number;tilt:number;shade:number}
export interface TreeModel {limbs:Limb[];cards:Card[];width:number}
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
interface Profile {width:number;base:number;trunk:number;droop:number;reach:number}
const plain:Profile={width:1,base:0,trunk:1,droop:0,reach:1}
// Width, crown start (fraction of height), trunk girth, branch droop and leaf size.
const profiles:Record<number,Profile>={
  7:{width:1.04,base:.22,trunk:1.15,droop:0,reach:1.12},
  8:{width:1.3,base:.17,trunk:1.7,droop:.01,reach:1.05},
  9:{width:.8,base:.3,trunk:.8,droop:.02,reach:.85},
  10:{width:1.18,base:.1,trunk:1.1,droop:-.05,reach:.9},
  11:{width:.9,base:.26,trunk:.9,droop:0,reach:.95},
  12:{width:.65,base:.48,trunk:1,droop:0,reach:1},
  13:{width:.65,base:.48,trunk:1,droop:0,reach:1},
  14:{width:.68,base:.48,trunk:1.15,droop:0,reach:1.12},
  15:{width:.85,base:.48,trunk:1.4,droop:.01,reach:1.05}
}

export function model(species:number):TreeModel {
  const id=crown[species],profile=profiles[species]??plain
  const r=random(3209+species), limbs:Limb[]=[],cards:Card[]=[]
  const width=[.66,.84,.64,.5,1.64,1.6,1.6][id]*profile.width
  const card=(p:Vector3,w:number,h:number,yaw:number,angle:number,tilt:number,shade:number)=>cards.push({p,w,h,yaw,angle,tilt,shade})
  if(id>=5) {
    for(let i=0;i<4;i++) card(V(0,.5,0),width,1,i*.785,0,.15,.95)
    return {limbs,cards,width}
  }
  if(id===4){
    // Several stems spring from one rootstock. Each divides above the foot,
    // leaving gaps between the high shoots and the spreading lower boughs.
    const stump=V(0,.044,0)
    limbs.push([V(0,0,0),stump,.055,.04,8],[stump,V(0,.14,0),.04,.024,8])
    for(let i=0;i<13;i++){
      const a=i*2.4+r()*.55,reach=.17+.53*r()
      const root=radial(a,.16*r(),0),joint=radial(a,reach*.57,.17+r()*.19)
      const height=.98-.54*reach-.17*r()
      const knee=root.clone().lerp(joint,.42)
      knee.add(radial(a+1.57,.026,.015))
      limbs.push([root,knee,.026,.017,4],[knee,joint,.017,.01,4])
      for(const side of [-1,1]){
        const yaw=a+side*(.22+r()*.52)
        const tip=radial(yaw,reach,height+(r()-.5)*.24)
        const crook=joint.clone().lerp(tip,.63).add(radial(yaw+side*1.57,.032,0))
        limbs.push([joint,crook,.011,.007,3],[crook,tip,.007,.005,3])
        // Woody tips survive even when a leaf spray is seen edge on.
        for(const fork of [-1,1]){
          const end=tip.clone().add(radial(yaw+fork*(.84+.3*Math.sin(a)),.067,.083+side*fork*.033))
          end.y=Math.min(.99,end.y)
          limbs.push([tip,end,.005,0,3])
        }
        card(tip,.33+r()*.21,.38+r()*.2,yaw,(r()-.5)*.8,.41,.72+tip.y*.48)
        card(tip.clone().lerp(joint,.6),.42,.43,yaw+1.6,-.4,.15,.65)
      }
    }
    return {limbs,cards,width}
  }
  const birch=id===0,pine=id===2,spruce=id===3
  const base=profile.base||[.28,.25,.49,.09,.04][id]
  const radius=[.009,.014,.011,.011,.018][id]*profile.trunk
  const broad=birch || id===1
  const spine=(t:number)=>V(Math.sin(t*8)*.009*t+(broad?.024*Math.sin(t*11)*t:0),t,
    .016*t*t+(broad?.012*Math.sin(13*t):0))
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
  // On a broadleaf the secondary leaders divide again. Use the nearest
  // lower fork on the same side, leaving occasional gaps up the trunk.
  const forks:Vector3[]=[]
  const count=[25,26,21,68,18][id]
  for(let i=0;i<count;i++) {
    const t=(i+r()*.65)/count,a=i*2.4+r()*.6
    const top=spruce?.956:pine?.925:.92
    const y=base+t*(top-base)
    const shape=broad?Math.sin(.61+t*2.42)**.53:spruce?(1-t)**.87:Math.sin(.55+t*2.5)**(pine?.55:.68)
    const d=width*.315*shape*(broad?.66+r()*.55:.75+r()*.36)
    const dy=(spruce?-.035:pine?.065:.15+profile.droop*5)*(1-t*.83)*(.68+r()*.65)
    const root=spine(broad?y-.044*(1-t):y)
    // Deciduous leaders turn up into the light, then fork outwards.
    // Keep tips and spray hinges at their measured clearance envelopes.
    const joint=root.clone().add(radial(a-.12,d*.48,dy*.48))
    const tip=root.clone().add(radial(a+.16,d,dy))
    const b=radius*(spruce?.32:broad?.61:.58)*(1-t*.75)
    let stem=attachment(root.y)
    if(broad){
      let best=.132
      for(const fork of forks){
        const rise=joint.y-fork.y
        if(rise<.054||rise>.128||fork.x*joint.x+fork.z*joint.z<=0)continue
        const score=Math.hypot(joint.x-fork.x,joint.z-fork.z)+Math.abs(.115-rise)
        if(score<best){stem=fork;best=score}
      }
      forks.push(joint)
    }
    const elbow=stem.clone().lerp(joint,.54)
    if(broad){
      // A secondary leader starts well away from the trunk. Bend it in
      // proportion to its own span, or short forks turn back on themselves.
      const span=joint.distanceTo(stem)
      elbow.add(radial(a+1.57,.14*span*Math.sin(i*3.7),span*((birch?.072:-.06)+.09*Math.cos(i*2.7))))
    }else elbow.y+=d*(spruce?.12:-.09)
    const sides=t<.5?4:3
    if(broad||t<.5)limbs.push([stem,elbow,b,b*.88,sides],[elbow,joint,b*.88,b*.69,sides])
    else limbs.push([stem,joint,b,b*.69,3])
    // The main shoot bends towards the light. Side shoots leave it
    // successively, instead of forming a fan of equally heavy spokes.
    const bend=broad?joint.clone().lerp(tip,.49).add(radial(a+1.57,.087*d*Math.cos(i*4),-.061*d)):joint
    if(broad)limbs.push([joint,bend,b*.64,b*.39,3],[bend,tip,b*.39,b*.12,3])
    else limbs.push([joint,tip,b*.69,b*.19,3])
    const scale=(.87+r()*.27)*(1-(broad?.39:.53)*t)
    for(let j=0;j<(spruce?3:broad?4:5);j++) {
      const yaw=broad?a+(j-2)*1.13+r()*.38:a+j*2.4+r()*.7
      const w=[.236,.29,.238,.152,.56][id]*scale*profile.reach
      const h=[.267,.278,.154,.194,.44][id]*scale*profile.reach
      const p=tip.clone().lerp(joint,j===0?.95:.06).add(radial(yaw,w*(broad?.14:.18),(r()-.47)*h*.51))
      if(!spruce && !j) p.copy(joint)
      p.y=Math.max(0,Math.min(1,p.y))
      if(broad&&j){
        const start=j===1?joint:j===2?bend:tip
        if(j===3||j===2&&t>=.5)limbs.push([start,p,b*.16,0,3])
        else{
          const knee=start.clone().lerp(p,.46).add(radial(yaw,.076*w,h*(.049*Math.sin(i*2.8+j)-.014)))
          const thick=b*(j===1?.37:.26)
          limbs.push([start,knee,thick,thick*.48,3],[knee,p,thick*.48,0,3])
        }
      }else if(!spruce&&j)limbs.push([joint,p,b*.42,0,3])
      const angle=(r()-.5)*(birch?.76:pine?.63:1.45)
      card(p,w,h,yaw,angle,spruce?1.65+r()*1.25:(r()-.44)*(birch?.84:broad?1.28:pine?1.1:1.85),
        (.65+.38*t+.18*r())*(j?1:.78))
    }
  }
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
  // Tuck isolated outer tips and their sprays back into the crown.
  function inset(p:Vector3){
    const low=Math.min(1,Math.max(0,(.59-p.y)*8))
    return Math.min(.27,Math.max(0,Math.hypot(p.x,p.z)/(.5*m.width)-.58)*.76+low*.18)
  }
  let secondary=false
  const summer:number[]=[]
  function vertex(p:Vector3,n:Vector3,cell:number,u:number,v:number,s:number,tip?:Vector3) {
    if(tip){
      const offset=(v:number)=>Math.round(Math.max(-1,Math.min(1,v*3))*127)
      sprig.push(offset(tip.x-p.x),offset(tip.y-p.y),offset(tip.z-p.z),Math.round(127*Math.sin(tip.x*8+tip.y*13+tip.z*11)))
    }else sprig.push(0,0,0,0)
    const scale=phone&&!tip?1-inset(p)*Math.min(1,Math.max(0,(Math.hypot(p.x,p.z)-.04)*8)):1
    position.push(p.x*scale,p.y,p.z*scale)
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
  // One rounded envelope per species plus a smaller lobe around each twig.
  // Bake the falloff into the shared mesh, independent of wind and camera.
  const centre=[.59,.57,.72,.44,.47][id]
  function leaf(q:Vector3,p:Vector3,w:number,h:number,s:number,u:number,v:number) {
    if(id>=5) {
      const n=V(q.x,.17+q.y*.15,q.z).addScaledVector(q.clone().sub(p),.36)
      vertex(q,n.normalize(),id,u,v,s)
      return
    }
    const r=.5*m.width
    const n=V(q.x/r,(q.y-centre)/(1-centre)+.25,q.z/r)
    n.x+=1.05*(q.x-p.x)/w
    n.y+=1.05*(q.y-p.y)/h
    n.z+=1.05*(q.z-p.z)/w
    // The centre of a dense spray has less open sky than the outer tips.
    const openness=Math.min(1,(q.x*q.x+q.z*q.z)/(r*r)+q.y*q.y)
    s*=id===4?.67+.42*openness:id<2?.16+1.28*openness**1.6:.35+.78*openness
    // Keep each spray on its own twig. At arm's length the projected
    // crown's full spread would put a leaf the size of a hand overhead.
    if(phone){
      q.lerp(p,secondary?.52:.39)
      const amount=inset(p)
      q.x-=p.x*amount
      q.z-=p.z*amount
    }
    vertex(q,n.normalize(),id,u,v,s,id<4?p:undefined)
  }
  secondary=phone
  // Smaller sprays cross the edge of a cluster. Keep them inside its reach.
  if(id<5)for(let i=0;i<m.cards.length;i+=id===4?2:4){
    const {p,w,h,yaw,shade}=m.cards[i],across=radial(yaw,1,0)
    const k=position.length/3
    for(const y of [-.5,.5])for(const x of [-.5,.5]){
      const q=p.clone().addScaledVector(across,x*w*.46)
      q.y=Math.max(0,Math.min(1,p.y+h*(y*.55-.12*Math.abs(x+y))))
      leaf(q,p,w,h,shade*.9,x*.94+.5,.5-y*.94)
    }
    quad(k,phone?summer:index)
  }
  for(const [i,{p,w,h,yaw,angle,tilt,shade}] of m.cards.entries()) {
    secondary=phone&&i%2===1
    const axis=radial(yaw,1,0)
    const right=radial(yaw+Math.PI/2,1,0).applyAxisAngle(axis,angle)
    const vertical=up.clone().applyAxisAngle(axis,angle).applyAxisAngle(right,tilt)
    const k=position.length/3
    const curved=id<2&&!phone
    if(curved) {
      // The centre sits on the twig. Fold the skirt back toward the branch.
      index.push(k,k+1,k+4,k+1,k+3,k+4,k+3,k+2,k+4,k+2,k,k+4)
    } else quad(k,secondary?summer:index)
    for(const y of [-.5,.5]) for(const x of [-.5,.5]) {
      const q=p.clone().addScaledVector(right,x*w).addScaledVector(vertical,y*h)
      if(curved) {
        q.addScaledVector(axis,-w*.21)
        q.y-=h*(id===0?.12:.065)
      } else if(id<5) {
        // Twist the fan around the supporting diagonal, keeping the
        // attachment at p without spending extra triangles on needles.
        q.addScaledVector(axis,-w*.16*Math.abs(x+y))
      }
      if(id<5) q.y=Math.max(0,Math.min(1,q.y))
      leaf(q,p,w,h,shade*(.88+.39*(q.y-p.y)/h),x*.94+.5,.5-y*.94)
    }
    if(curved) leaf(p,p,w,h,shade*.96,.5,.5)
    if(phone){
      // A pair of short lateral shoots curls around each outer fork.
      // Snow and bare twigs belong to the woody centre only.
      secondary=false
      for(const side of [-1,1]){
        const spread=radial(yaw+side*1.1,1,0)
        const lift=up.clone().applyAxisAngle(spread,side*.73+angle*.4)
        const tip=p.clone().addScaledVector(right,w*.21*side).addScaledVector(vertical,h*(.12+.09*side))
        const start=position.length/3
        for(const y of [-.5,.5])for(const x of [-.5,.5]){
          const q=tip.clone().addScaledVector(spread,x*w*.94).addScaledVector(lift,y*h*.91)
          q.y=Math.min(1,q.y)
          leaf(q,tip,w,h,shade*(.91+.24*y),x*.94+.5,.5-y*.94)
        }
        quad(start,summer)
      }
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

export function distant(layered:boolean) {
  const position:number[]=[],normal:number[]=[],uv:number[]=[],color:number[]=[],index:number[]=[]
  for(const layer of layered?[2,0,1]:[3]) {
    const k=position.length/3
    const depth=[0,-.21,.21,0][layer]
    for(const y of [0,1]) for(const x of [-.5,.5]) {
      position.push(x,y,depth)
      normal.push(0,1,0)
      uv.push((layer%2+x*.94+.5)*.5,(1-Math.floor(layer/2)+.03+y*.94)*.5)
      const s=y?.96:.32
      color.push(s,s,s)
    }
    index.push(k,k+1,k+2,k+2,k+1,k+3)
  }
  return buffers(position,normal,uv,color,index)
}

function buffers(position:number[],normal:number[],uv:number[],color:number[],index:number[]) {
  const g=new BufferGeometry()
  for(const [name,data] of Object.entries({position,normal,uv,color}))
    g.setAttribute(name,new Float32BufferAttribute(data,name==='uv'?2:3))
  g.setIndex(index)
  return g
}
