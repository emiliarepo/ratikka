import {Matrix4,Quaternion,Uint8BufferAttribute,Vector3,type BufferGeometry} from 'three'
import type {Node} from 'three/webgpu'
import {attribute,int,normalize,positionGeometry,renderGroup,uniformArray,vec4} from 'three/tsl'
import {initialLevel} from '../../render/levels.js'
import {CLOTH,SKIN,SMOOTH,cabKit,type CabKit} from './kit.js'

export type P=[x:number,y:number,z:number]
/** The bones of an arm by their numbers. A finger and the thumb have three each, from the hand to the tip. */
export const PALM=0,FINGERS=1,THUMB=13,FOREARM=16,UPPER=17,TRUNK=18,BONES=19
/** Metres from the wrist to the elbow, from there to the shoulder, and from the shoulder into the jacket. */
export const LOWER=.265,HIGHER=.3,INTO=.3
// A left hand that lies flat, palm down: x to the right, y ahead and z up, from the middle of what the hand would hold.
/** Each finger by its knuckle, how thick it is and how long its three bones are. */
export const fingers:readonly (readonly [knuckle:P,thick:number,bones:P])[]=[
  [[.0295,.0045,.0325],1,[.0355,.026,.0232]],[[.0095,.0085,.0345],1.04,[.0385,.0292,.0245]],[[-.011,.005,.0325],.98,[.0365,.0272,.0235]],[[-.0305,-.0035,.0275],.84,[.0308,.0212,.0208]]
]
export const thumb:readonly P[]=[[.02,-.062,.0125],[.0415,-.0295,.0095],[.0505,.0005,-.0005],[.0475,.0255,-.0075]]
export const wrist:P=[0,-.1,.017]
/** How the fingers lie while the hand is drawn: far enough apart that the skin of one does not grow into the next. */
const flat:P=[.17,.25,.18],apart=[.16,.035,-.09,-.25]
const x=new Vector3(1,0,0),z=new Vector3(0,0,1),turn=new Quaternion()
/** Which way a bone of a finger looks after its joints bend by `down` in all, `aside` to the right of the hand. */
export const lean=(to:Quaternion,down:number,aside:number)=>to.setFromAxisAngle(z,-aside).multiply(turn.setFromAxisAngle(x,-down))
/** Every bone of the fingers and the thumb at rest: where it begins, where it ends, and which way it looks. */
export const digits=[...fingers.map(([knuckle,,long],f)=>{
  const from=new Vector3(...knuckle)
  let down=0
  return long.map((length,i)=>{
    const way=lean(new Quaternion(),down+=flat[i],apart[f]),head=from.clone()
    return {head,tip:from.add(new Vector3(0,length,0).applyQuaternion(way)).clone(),way,length}
  })
}),thumb.slice(1).map((to,i)=>{
  const head=new Vector3(...thumb[i]),tip=new Vector3(...to),along=tip.clone().sub(head)
  return {head,tip,way:new Quaternion(),length:along.length()}
})]

/** A round piece of flesh from one place to another, thicker at one end. It melts into its neighbours over `blend`. */
type Flesh=readonly [a:P,b:P,ra:number,rb:number,blend:number]
function away([ax,ay,az]:P,[bx,by,bz]:P,x:number,y:number,z:number,ra:number,rb:number){
  const ux=bx-ax,uy=by-ay,uz=bz-az,t=Math.min(1,Math.max(0,((x-ax)*ux+(y-ay)*uy+(z-az)*uz)/(ux*ux+uy*uy+uz*uz)))
  return Math.hypot(x-ax-ux*t,y-ay-uy*t,z-az-uz*t)-ra-(rb-ra)*t
}
const thick=[[.0104,.0093,.004],[.0092,.0084,.002],[.0084,.0074,.002]] as const,thumbs=[[.0175,.0128,.013],[.0118,.0102,.004],[.0101,.0083,.0025]] as const
const flesh:readonly Flesh[]=[
  // The hand from the wrist to each knuckle, its heel, and the wrist.
  ...fingers.map(([[x,y,z],k]):Flesh=>[[x*.6,-.07,.0205],[x,y,z],.0135,.0112*k,.011]),
  [[-.022,-.055,.012],[-.026,-.012,.013],.0165,.0135,.012],
  [[-.011,-.075,.0185],[-.0115,-.135,.0165],.0185,.0195,.012],[[.012,-.075,.019],[.0125,-.135,.0165],.0185,.0195,.012]
]
const digit=digits.map((bones,d)=>bones.map(({head,tip},i):Flesh=>{
  const [ra,rb,blend]=(d<4?thick:thumbs)[i],k=fingers[d]?.[1]??1
  return [head.toArray(),tip.toArray(),ra*k,rb*k,blend]
}))
const body=[...flesh,...digit.flat()]
/** Metres from the skin, negative inside. */
function skin(x:number,y:number,z:number,close=body){
  let d=1
  for(const [a,b,ra,rb,k] of close){
    const e=away(a,b,x,y,z,ra,rb),h=Math.max(0,k-Math.abs(d-e))/k
    d=Math.min(d,e)-h*h*k*.25
  }
  return d
}
const near=(at:Vector3,x:number,y:number,z:number,r:number)=>Math.exp(-((at.x-x)**2+(at.y-y)**2+(at.z-z)**2)/(r*r))
const smooth=(from:number,to:number,v:number)=>{
  const t=Math.min(1,Math.max(0,(v-from)/(to-from)))
  return t*t*(3-2*t)
}

/** `past` is how far beyond the nearest joint of a finger a point lies, in metres, and `creased` how much the skin folds there. */
interface Net {points:{at:readonly [x:number,y:number,z:number,shade:number];past:number;creased:number}[];faces:(readonly [number,number,number])[]}
const joints=initialLevel.compact?[]:digits.flatMap(bones=>[1,2].map(i=>({head:bones[i].head,along:bones[i].tip.clone().sub(bones[i-1].head).normalize(),wide:i===1?.0052:.0036})))
/** The folds in the skin over the joints of the fingers, on the back of the hand. */
function crease(x:number,y:number,z:number){
  let past=0,creased=0
  for(const {head,along,wide} of joints){
    const dx=x-head.x,dy=y-head.y,dz=z-head.z,s=dx*along.x+dy*along.y+dz*along.z,off=Math.hypot(dx-along.x*s,dy-along.y*s,dz-along.z*s)
    const much=off<.0145?Math.exp(-((s/wide)**2))*smooth(-.001,.004,dz-along.z*s):0
    if(much>creased){
      creased=much
      past=s
    }
  }
  return {past,creased}
}
/** The hand as a net over its shape: one point for each cell of a grid that the skin passes through. */
function weave():Net{
  const step=initialLevel.compact?.0045:.0032,from:P=[-.074,-.118,-.027],n=[.142,.234,.08].map(w=>Math.ceil(w/step/4)*4+1)
  const strides=[1,n[0],n[0]*n[1]],field=new Float32Array(n[0]*n[1]*n[2]),at=(i:number,j:number,k:number)=>(k*n[1]+j)*n[0]+i
  const corners=Array.from({length:8},(_,a)=>(a&1)*strides[0]+(a>>1&1)*strides[1]+(a>>2)*strides[2])
  // Blocks of the grid that the skin does not come near need one look, and the others only the flesh around them.
  for(let k=0;k<n[2];k+=4)for(let j=0;j<n[1];j+=4)for(let i=0;i<n[0];i+=4){
    const x=from[0]+(i+1.5)*step,y=from[1]+(j+1.5)*step,z=from[2]+(k+1.5)*step,middle=skin(x,y,z)
    const close=Math.abs(middle)<step*4?body.filter(([p,q,ra,rb])=>away(p,q,x,y,z,ra,rb)<middle+.016+step*6):undefined
    for(let c=k;c<Math.min(k+4,n[2]);c++)for(let b=j;b<Math.min(j+4,n[1]);b++)for(let a=i;a<Math.min(i+4,n[0]);a++)
      field[at(a,b,c)]=close?skin(from[0]+a*step,from[1]+b*step,from[2]+c*step,close):middle
  }
  const cell=new Int32Array(field.length).fill(-1),points:Net['points']=[],faces:Net['faces']=[],between=new Vector3(),other=new Vector3()
  for(let k=0;k<n[2]-1;k++)for(let j=0;j<n[1]-1;j++)for(let i=0;i<n[0]-1;i++){
    const here=at(i,j,k)
    let x=0,y=0,z=0,crossed=0,inside=0
    for(const c of corners)if(field[here+c]<0)inside++
    if(inside===0||inside===8)continue
    for(let a=0;a<8;a++)for(let bit=1;bit<8;bit*=2){
      if(a&bit)continue
      const b=a|bit,u=field[here+corners[a]],v=field[here+corners[b]]
      if(u<0===v<0)continue
      const t=u/(u-v)
      x+=(a&1)+(bit===1?t:0)
      y+=(a>>1&1)+(bit===2?t:0)
      z+=(a>>2)+(bit===4?t:0)
      crossed++
    }
    const px=from[0]+(i+x/crossed)*step,py=from[1]+(j+y/crossed)*step,pz=from[2]+(k+z/crossed)*step
    // Blood shows at the knuckles, and the skin over the joints is creased. It is dark where fingers meet and under the hand.
    let shade=1,axis=.0125
    for(const [f,[first,second,end]] of digits.slice(0,4).entries()){
      shade+=.1*near(first.head,px,py,pz-.008,.009)-.1*near(second.head,px,py,pz-.008,.0045)-.08*near(end.head,px,py,pz-.007,.0035)
      for(const b of [first,second,end])if(Math.abs(px-(b.head.x+b.tip.x)/2)<.011&&py>b.head.y&&py<b.tip.y)axis=(b.head.z+b.tip.z)/2
      if(f<3)for(const [i,b] of [first,second,end].entries())for(const t of [.2,.7]){
        const c=digits[f+1][i]
        between.copy(b.head).lerp(b.tip,t).lerp(other.copy(c.head).lerp(c.tip,t),.5)
        shade-=.26*near(between,px,py,pz,.0075)
      }
    }
    cell[here]=points.push({at:[px,py,pz,shade*(.66+.34*smooth(-.011,.004,pz-axis))],...crease(px,py,pz)})-1
  }
  // Four cells share an edge that the skin crosses.
  for(let k=1;k<n[2]-1;k++)for(let j=1;j<n[1]-1;j++)for(let i=1;i<n[0]-1;i++)for(let axis=0;axis<3;axis++){
    const here=at(i,j,k),inside=field[here]<0
    if(inside===field[here+strides[axis]]<0)continue
    const u=strides[(axis+1)%3],v=strides[(axis+2)%3],quad=[cell[here-u-v],cell[here-v],cell[here],cell[here-u]]
    if(!inside)quad.reverse()
    faces.push([quad[0],quad[1],quad[2]],[quad[0],quad[2],quad[3]])
  }
  return {points,faces}
}
function hand(kit:CabKit,{points,faces}:Net){
  kit.use(0x9c8172,SKIN,.25)
  const first=points.map(({at,past,creased})=>kit.vertex(at,past,creased))[0]
  for(const [a,b,c] of faces)kit.face(first+a,first+b,first+c)
  kit.use(0xb99a8d,SMOOTH,.3)
  // The nails, on the back of the last bones. They are pale where they have grown past the finger, and dirt gathers around them.
  const n=initialLevel.compact?5:7,middle=(n-1)/2
  for(const [d,bones] of digits.entries()){
    const {head,tip}=bones[2],k=fingers[d]?.[1]??1.1,at=head.clone().lerp(tip,.85),{x,y,z}=tip.clone().sub(head)
    const down=Math.atan2(z,Math.hypot(x,y)),aside=Math.atan2(-x,y),c=Math.cos(aside),s=Math.sin(aside)
    kit.on([at.x,at.y-.0054*k*Math.sin(down),at.z+.0054*k*Math.cos(down)],down,()=>kit.sheet(n,n,(i,j)=>{
      const x=(i/middle-1)*.0058*k,y=(j/middle-1)*.0066*k
      return [x*c-y*s,x*s+y*c,.0032*k-x*x*62-y*y*22,i===0||i===n-1||j===0?.5:j===n-1?1.35:j===1?1.12:1]
    }))
  }
}
/** The sleeve of the uniform, from the wrist over the elbow to the shoulder, and the shirt cuff under it. The arm is stretched while it is drawn. */
function sleeve(kit:CabKit){
  const n=initialLevel.compact?18:30,long=LOWER+HIGHER+.022
  const tube=(rows:readonly (readonly [t:number,r:number,shade?:number])[],folds:number)=>kit.sheet(n,rows.length,(i,j)=>{
    const [t,r,shade=1]=rows[j],a=i*2*Math.PI/n,elbow=Math.exp(-(((t-.49)/.07)**2))
    const fold=(folds+elbow*.035)*Math.min(1,t*12)*(Math.sin(t*66+Math.sin(a*2+t*11)*1.7+a)*.6+Math.sin(t*37-a*2)*.4),far=r*(1+fold+elbow*.07)
    // It is flatter over the wrist.
    return [far*Math.cos(a)*(1+.17*Math.max(0,1-t*5)),-.078-t*long,.0185+far*Math.sin(a),shade*(1+fold*2.2)]
  },true)
  kit.use(0xc9ccce,CLOTH)
  tube([[-.045,.0315,.6],[-.046,.0335,.9],[-.043,.0345],[.02,.036,.5]],0)
  kit.use(0x1b2433,CLOTH)
  const rows:(readonly [number,number,number?])[]=[[.004,.036,.3],[-.009,.0372,.6],[-.014,.0392],[-.01,.0408,1.1],[.007,.0412],[.03,.041,.92],[.034,.0402,.7],[.038,.0412]]
  for(let i=1;i<=40;i++)rows.push([.038+i/40*.962,.0412+Math.min(1,i/24)*.019])
  for(let i=1;i<=9;i++)rows.push([1+i/9*INTO/long,.0602+.018*i/9])
  tube([...rows,[1+INTO/long,.03,.6],[1+INTO/long,.0004,.5]],.05)
}

/** The two bones that carry a point of the arm, and how much of it hangs on the second. */
function carried(x:number,y:number,z:number):readonly [number,number,number]{
  const shoulder=wrist[1]-LOWER-HIGHER
  if(y<shoulder+HIGHER/2)return [UPPER,TRUNK,smooth(shoulder+.06,shoulder-.06,y)]
  if(y<(wrist[1]*2-LOWER)/2)return [FOREARM,UPPER,smooth(wrist[1]-LOWER+.06,wrist[1]-LOWER-.06,y)]
  if(y<-.07)return [PALM,FOREARM,smooth(-.07,-.125,y)]
  let best=Infinity,nearest=0,along=0
  for(let d=0;d<digit.length;d++)for(let i=0,run=0;i<3;i++){
    const [head,tip,ra,rb]=digit[d][i],{length}=digits[d][i],far=away(head,tip,x,y,z,ra,rb)
    if(far<best){
      const t=((tip[0]-head[0])*(x-head[0])+(tip[1]-head[1])*(y-head[1])+(tip[2]-head[2])*(z-head[2]))/length
      best=far
      nearest=d
      along=run+(i?Math.max(0,t):t)
    }
    run+=length
  }
  const [{length:first},{length:second}]=digits[nearest],bone=FINGERS+nearest*3
  if(nearest===THUMB_DIGIT){
    let palm=Infinity
    for(const [a,b,ra,rb] of flesh)palm=Math.min(palm,away(a,b,x,y,z,ra,rb))
    if(along<first*.6)return [PALM,bone,smooth(-.008,.024,along)*smooth(-.009,.007,palm-best)]
  }else if(along<first/2)return [PALM,bone,smooth(-.013,.013,along)]
  return along<first+second/2?[bone,bone+1,smooth(first-.0085,first+.0085,along)]:[bone+1,bone+2,smooth(first+second-.007,first+second+.007,along)]
}
const THUMB_DIGIT=4
/** How much of each point of an arm hangs on every bone. Skin stretches, so on the hand each point takes on some of what its neighbours do. */
function hung({points,faces}:Net,count:number,at:(i:number)=>P){
  const shares=new Float32Array(count*BONES),hand=shares.subarray(0,points.length*BONES),beside=new Uint8Array(points.length).fill(1)
  for(let i=0;i<count;i++){
    const [a,b,share]=carried(...at(i))
    shares[i*BONES+a]=1-share
    shares[i*BONES+b]+=share
  }
  for(const face of faces)for(const a of face)beside[a]++
  for(let round=0;round<5;round++){
    const before=hand.slice()
    for(const face of faces)for(let i=0;i<3;i++){
      const a=face[i]*BONES,b=face[(i+1)%3]*BONES
      // None of these bones is above the elbow.
      for(let k=0;k<UPPER;k++)hand[a+k]+=before[b+k]
    }
    for(let i=0;i<hand.length;i++)hand[i]/=beside[Math.floor(i/BONES)]
  }
  return shares
}

let shape:BufferGeometry|undefined
/** Both arms at rest, the right one as in a mirror. Every point knows the bones that carry it. */
export function arms(){
  if(shape)return shape
  const kit=cabKit(),net=weave(),draw=()=>{
    hand(kit,net)
    sleeve(kit)
  }
  draw()
  kit.mirror(draw)
  shape=kit.build()
  const {position}=shape.attributes,half=position.count/2,shares=hung(net,half,i=>[position.getX(i),position.getY(i),position.getZ(i)])
  const most=[0,0,0,0],bone=new Uint8Array(position.count*4),share=new Uint8Array(position.count*4)
  for(let i=0;i<half;i++){
    const row=i*BONES
    let all=0
    for(let k=0;k<4;k++){
      let b=0
      while(most.lastIndexOf(b,k-1)>=0&&k)b++
      for(let j=b+1;j<BONES;j++)if(shares[row+j]>shares[row+b]&&!(k&&most.lastIndexOf(j,k-1)>=0))b=j
      most[k]=b
      all+=shares[row+b]
    }
    // The shares have to make a whole, or the point would move towards the ground of the cab.
    let left=255
    for(let k=3;k>=0;k--){
      const b=most[k],part=k?Math.round(shares[row+b]/all*255):left
      left-=part
      for(const [from,first] of [[0,0],[half,BONES]]){
        bone[(from+i)*4+k]=first+b
        share[(from+i)*4+k]=part
      }
    }
  }
  shape.setAttribute('bone',new Uint8BufferAttribute(bone,4))
  shape.setAttribute('share',new Uint8BufferAttribute(share,4,true))
  return shape
}

/** Where the bones of the driver are now, in the frame of the cab: the left arm and then the right one. There is only one driver. */
export const bones=Array.from({length:2*BONES},()=>new Matrix4())
const list=uniformArray(bones,'mat4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'mat4'>}
const by=attribute<'uvec4'>('bone','uvec4'),share=attribute<'vec4'>('share','vec4')
const moved=(at:Node<'vec4'>)=>[by.x,by.y,by.z,by.w].map((bone,i)=>list.element(int(bone)).mul(at).xyz.mul([share.x,share.y,share.z,share.w][i])).reduce((a,b)=>a.add(b))
/** Where the bones carry a point of the arms, and which way its skin looks there. */
export const carriedPlace=moved(vec4(positionGeometry,1)),carriedFace=normalize(moved(vec4(attribute<'vec3'>('normal','vec3'),0)))
