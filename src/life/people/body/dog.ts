import {Matrix4,Vector3} from 'three'
import {transform} from '../kit.js'
import {Clay,bump,ease,ink,lerp,shade,blend,type Form,type Ink,type Skin,type XYZ} from './clay.js'
import {dice} from './dice.js'
import type {Detail} from './figure.js'
import {put} from './pose.js'

/** Dogs share the meshes and the bones of people. Everything here is for a dog of 58 cm at the shoulder that looks along negative z. */

const bone={rump:0,chest:1,neck:2,head:3,jaw:4,ear:5,tail:7,leg:9} as const
/** Upper leg, lower leg and paw. Front legs first, left before right. */
const legBone=(end:0|1,side:0|1,part:0|1|2)=>bone.leg+(end*2+side)*3+part
type Spot=readonly [y:number,z:number]
/** Joints at rest: shoulder, elbow and wrist, and hip, knee and hock. The paw is on the ground below the last one. */
const legs:readonly (readonly [Spot,Spot,Spot,Spot])[]=[
  [[.42,-.215],[.315,-.165],[.105,-.19],[0,-.2]],
  [[.475,.215],[.32,.15],[.16,.285],[0,.25]],
]
const CHEST:Spot=[.47,-.2],RUMP:Spot=[.49,.2],NECK:Spot=[.505,-.275],HEAD:Spot=[.66,-.375],EAR:XYZ=[.052,.742,-.395],JAW:Spot=[.648,-.46]
/** Metres between two landings of one paw, and the share of them for which it stands. */
const STRIDE=.74,STANCE=.55

export interface Breed {
  scale:number
  /** Shares of the length of the legs and the width of the body. */
  legs:number;width:number
  /** Length of the coat in metres. */
  coat:number
  ears:'up'|'folded'|'down'
  /** The way of the tail at rest: up and back from its root, and half its width. */
  tail:readonly (readonly [up:number,back:number,thick:number])[]
  /** Shares of the length and the thickness of the muzzle, and of the width of the skull. */
  muzzle:number;jowl:number;skull:number
  /** Share of a stride by which a front paw follows the hind paw of its side: a quarter in a walk, a half in a trot. */
  trot:number
  ground:Ink;pale:Ink;patch:Ink
  /** Colour of the collar and the lead. */
  strap:number
  /** Where the pale colour and the patches are, from 0 to 1. */
  marks:(p:XYZ,on:'body'|'head'|'leg'|'tail')=>readonly [pale:number,patch:number]
  pants:boolean
}
const under=(p:XYZ,from:number,to:number)=>ease((from-p[1])/(from-to))
export const breeds:readonly Breed[]=[
  // A small white dog with tan patches.
  {scale:.6,legs:.86,width:1.06,coat:.012,ears:'folded',muzzle:.8,jowl:1.2,skull:1.02,trot:.5,pants:false,
    tail:[[0,0,.026],[.07,.03,.021],[.14,.055,.016],[.2,.09,.006]],
    ground:ink(0xd9d2c4),pale:ink(0xe8e3d8),patch:ink(0x8a5230),strap:0x8f332b,
    marks:([x,y,z],on)=>on==='head'?[bump(x,0,.018)*ease((-.4-z)*9),ease((-.35-z)*30)*(1-ease((-z-.5)*40))]:
      on==='body'?[0,Math.max(bump(z,.2,.09)*ease((y-.48)*20)*ease((x+.05)*20),bump(z,-.07,.07)*ease((y-.47)*20)*ease((.03-x)*20))]:[0,on==='tail'?ease((.56-y)*20):0]},
  // A red spitz with a ruff and a tail that curls over the back.
  {scale:.82,legs:.95,width:1.02,coat:.062,ears:'up',muzzle:.72,jowl:1.12,skull:1.1,trot:.5,pants:true,
    tail:[[0,0,.036],[.072,.012,.042],[.112,-.032,.044],[.095,-.08,.038],[.05,-.092,.018]],
    ground:ink(0xa0633a),pale:ink(0xd8b893),patch:ink(0x84492a),strap:0x2f4a68,
    marks:(p,on)=>on==='body'?[Math.max(under(p,.46,.34),ease((-p[2]-.29)*12)*under(p,.6,.5)),ease((p[1]-.55)*20)*.6]:on==='head'?[under(p,.672,.645)*.9,0]:on==='leg'?[under(p,.3,.05)*.5,0]:[ease((p[2]-.3)*12)*.6,0]},
  // A golden retriever.
  {scale:1.02,legs:1,width:1.05,coat:.045,ears:'down',muzzle:.84,jowl:1.45,skull:1.12,trot:.3,pants:true,
    tail:[[0,0,.034],[-.06,.08,.032],[-.1,.17,.026],[-.09,.26,.018],[-.07,.33,.006]],
    ground:ink(0xb8956a),pale:ink(0xdec7a3),patch:ink(0xa47e55),strap:0x57402e,
    marks:(p,on)=>on==='body'?[under(p,.45,.33)*.8,ease((p[1]-.54)*20)*.4]:on==='tail'?[.35,0]:on==='leg'?[under(p,.3,.1)*.4,0]:[ease((-p[2]-.5)*12)*.5,0]},
  // A black hound with tan points.
  {scale:1.06,legs:1.08,width:.92,coat:.01,ears:'down',muzzle:.86,jowl:1.36,skull:1.02,trot:.34,pants:false,
    tail:[[0,0,.026],[-.07,.05,.021],[-.16,.1,.015],[-.23,.17,.005]],
    ground:ink(0x1d1a19),pale:ink(0x1d1a19),patch:ink(0x8a5530),strap:0x7c7466,
    marks:(p,on)=>[0,on==='leg'?under(p,.22,.12):on==='head'?Math.max(under(p,.664,.65)*ease((-.44-p[2])*20),bump(Math.abs(p[0]),.03,.009)*bump(p[1],.738,.009)*ease((-.45-p[2])*60)):bump(Math.abs(p[0]),.05,.03)*ease((-.29-p[2])*30)*under(p,.5,.46)]},
]
export const breedOf=(id:number)=>Math.abs(Math.floor(id))%breeds.length

/** From the rump to the nose: back, up, half width, over and under the middle, and how steeply the way goes up. */
const spine:readonly (readonly [z:number,y:number,w:number,over:number,under:number,pitch:number,skin:Skin])[]=[
  [.333,.5,.02,.016,.03,0,[0,1,0]],[.318,.5,.058,.045,.075,0,[0,1,0]],[.275,.494,.092,.075,.115,0,[0,1,0]],[.2,.486,.104,.088,.125,0,[0,1,0]],
  [.11,.478,.097,.09,.108,0,[0,1,.2]],[.02,.47,.099,.096,.11,0,[0,1,.55]],[-.07,.462,.113,.106,.145,0,[0,1,.88]],[-.16,.46,.12,.116,.166,0,[0,1,1]],
  [-.235,.473,.108,.124,.158,.12,[1,2,0]],[-.287,.505,.086,.103,.128,.6,[1,2,.3]],[-.325,.565,.067,.078,.084,.9,[1,2,.8]],[-.352,.617,.06,.068,.068,.88,[2,3,.15]],
  [-.378,.668,.061,.062,.062,.4,[2,3,.75]],[-.415,.69,.067,.06,.066,.06,[2,3,1]],[-.45,.693,.063,.056,.062,-.06,[2,3,1]],[-.479,.682,.047,.044,.045,-.3,[2,3,1]],
  [-.5,.667,.0365,.026,.026,-.16,[2,3,1]],[-.545,.666,.031,.027,.02,-.04,[2,3,1]],[-.585,.664,.027,.024,.017,0,[2,3,1]],[-.606,.664,.017,.016,.012,0,[2,3,1]],
]
/** Metres along the coat from the nose to each row of the spine. */
const lies=spine.map((_,j)=>spine.slice(j+1).reduce((sum,[z,y],k)=>sum+Math.hypot(z-spine[j+k][0],y-spine[j+k][1]),0))

export function buildDog(kindOf:number,level:Detail):Form{
  const breed=breeds[kindOf],{coat,width,muzzle,jowl,skull,marks}=breed,clay=new Clay(),d=dice(kindOf,9),near=level===2
  const inks=(p:XYZ,on:'body'|'head'|'leg'|'tail'):Ink=>{const [pale,patch]=marks(p,on);return blend(blend(breed.ground,breed.pale,pale),breed.patch,patch)}
  const longer=(z:number)=>z<-.478?-.478+(z+.478)*muzzle:z
  /** A place on the trunk, neck or head, `a` round from the top to the left, with the way out. */
  function skinAt(j:number,a:number,out=0):[at:XYZ,normal:XYZ]{
    const [z,y,w,over,below,pitch]=spine[j],s=Math.sin(a),c=Math.cos(a),thick=j>15?jowl:j>14?(1+jowl)/2:1,full=j<13?coat*.32*ease(j/2):0,h=(c>0?over:below)*thick+full,W=w*(j<10?width:j>12&&j<16?skull:thick)+full,cy=Math.cos(pitch),sy=Math.sin(pitch)
    const n=Math.hypot(s/W,c/h),v=c*h+c/h/n*out,x=s*W+s/W/n*out
    return [[x,y+v*cy,longer(z)+v*sy],[s/W/n,c/h/n*cy,c/h/n*sy]]
  }
  const jaws=15,rows=spine.map((_,j)=>j).filter(j=>level||j%2===1||j===18),sides=[6,10,16][level]
  // Faces, shins and paws have short hair, however long the coat of the body is.
  const body=coat>.03?'fur':'pelt'
  clay.of(body,()=>{
    const rings=rows.map(j=>clay.of(j>12?'pelt':body,()=>Array.from({length:sides},(_,i)=>{
      const a=i*2*Math.PI/sides,round=Math.min(a,2*Math.PI-a),[p]=skinAt(j,a),on=j>11?'head':'body'
      // Dark inside the lips, and lighter where the coat turns to the ground.
      const lip=j>jaws&&Math.cos(a)<-.75?.12:1
      return clay.vertex(p,shade(inks(p,on),lip*(1-.16*Math.max(0,-Math.cos(a)))),spine[j][6],round*.095,lies[j])
    })))
    clay.sheet(rings,true)
    clay.lid(rings[0],[0,.498,.337],inks([0,.5,.33],'body'),spine[0][6],true)
    const nose=longer(-.612)
    clay.lid(rings[rings.length-1],[0,.664,nose],inks([0,.664,nose],'head'),[2,3,1])
  })
  for(const end of [0,1] as const)for(const s of [0,1] as const)leg(end,s)
  tail()
  if(level)face()
  for(const s of [0,1] as const)ear(s)
  if(level)collar()
  if(near)fur()
  return clay.form()

  function leg(end:0|1,s:0|1){
    const [top,mid,low,foot]=legs[end],side=s?1:-1,on=(a:0|1|2,b:0|1|2,w:number):Skin=>[legBone(end,s,a),legBone(end,s,b),w]
    const m=[4,7,9][level],x0=.068*width,x1=.06*width,long=breed.legs
    // Along the leg: which joint and how far to the next, half width, half depth, how far out, and the bones.
    const list=(end?[[0,-.35,.03,.075,-.012,on(0,1,0)],[0,.1,.05,.088,-.004,on(0,1,0)],[0,.55,.046,.074,.004,on(0,1,0)],[1,0,.034,.05,.004,on(0,1,.5)],[1,.4,.026,.034,0,on(0,1,1)],[1,.8,.017,.022,0,on(1,2,0)],[2,0,.016,.022,0,on(1,2,.5)],[2,.35,.0145,.016,0,on(1,2,1)],[2,.72,.0165,.0185,0,on(1,2,1)]]:
      [[0,-.3,.026,.054,-.02,on(0,1,0)],[0,.25,.04,.06,-.003,on(0,1,0)],[0,.75,.038,.051,.002,on(0,1,.15)],[1,.08,.031,.038,.002,on(0,1,.6)],[1,.4,.022,.026,0,on(0,1,1)],[1,.8,.0165,.0185,0,on(1,2,0)],[2,0,.0175,.0185,0,on(1,2,.5)],[2,.4,.0155,.0155,0,on(1,2,1)],[2,.72,.0175,.018,0,on(1,2,1)]]) as [0|1|2,number,number,number,number,Skin][]
    const joints=[top,mid,low,foot],used=level?list:list.filter((_,i)=>[1,3,5,8].includes(i))
    clay.of('pelt',()=>{
      const rings=used.map(([j,t,w,deep,out,skin])=>{
        const [a,b]=[joints[j],joints[j+1]],y=lerp(a[0],b[0],t),z=lerp(a[1],b[1],t),lean=Math.atan2(b[1]-a[1],a[0]-b[0])*.75
        return clay.of(j?'pelt':body,()=>Array.from({length:m},(_,i)=>{
          const q=i*2*Math.PI/m,u=Math.sin(q),v=Math.cos(q),p:XYZ=[side*(lerp(x0,x1,ease((.45-y)/.3))+out)+u*w*long**.5,y-v*deep*Math.sin(lean),z-v*deep*Math.cos(lean)]
          return clay.vertex(p,shade(inks(p,'leg'),(1-.1*Math.max(0,-u*side))*(1-.14*ease((.1-y)/.1))),skin,Math.min(q,2*Math.PI-q)*.05,.7-y)
        }))
      })
      clay.sheet(rings,true)
      const at=foot[1],x=side*x1,paw=on(1,2,1),pad=ink(0x2a2422)
      const ball=(cx:number,cy:number,cz:number,rx:number,ry:number,rz:number,n:number,k=1)=>{
        const tint=shade(inks([cx,.02,cz],'leg'),k)
        const slices=[-.8,-.1,.62].map(t=>{const r=Math.sqrt(1-t*t);return Array.from({length:n},(_,i)=>{const q=i*2*Math.PI/n;return clay.vertex([cx+Math.sin(q)*rx*r,Math.max(.002,cy+Math.cos(q)*ry*r),cz-t*rz],blend(tint,pad,Math.cos(q)<-.6?.7:0),paw,.01*i,.7-cy)})})
        clay.sheet(slices,true)
        clay.lid(slices[2],[cx,Math.max(.004,cy-.1*ry),cz-rz],shade(tint,.8),paw)
        clay.lid(slices[0],[cx,cy,cz+rz],tint,paw,true)
      }
      if(near){
        ball(x,.024,at+.004,.024,.023,.03,7)
        for(const [dx,dz,r] of [[-.0185,-.018,.011],[-.0068,-.029,.0122],[.0068,-.029,.0122],[.0185,-.018,.011]])ball(x+dx,.0135,at+dz,r*.82,r*1.05,r*1.5,5,.96)
      }else ball(x,.022,at-.012,.025,.022,.042,level?6:4)
    })
    if(near)clay.of('hard',()=>{
      for(const [dx,dz] of [[-.0185,-.036],[-.0068,-.048],[.0068,-.048],[.0185,-.036]]){
        const base=[0,1,2].map(i=>{const q=i*2.094;return clay.vertex([x1*side+dx+Math.sin(q)*.0032,.0125+Math.cos(q)*.0036,foot[1]+dz+.004],ink(0x2b2523),on(1,2,1))})
        clay.lid(base,[x1*side+dx,.006,foot[1]+dz-.008],ink(0x37302c),on(1,2,1))
      }
    })
  }
  function tail(){
    const way=breed.tail,m=[4,6,8][level]
    clay.of(body,()=>{
      const rings=way.map(([up,back,r],j)=>{
        const a=way[Math.max(0,j-1)],b=way[Math.min(way.length-1,j+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,ny=(b[1]-a[1])/l,nz=-(b[0]-a[0])/l
        return Array.from({length:m},(_,i)=>{
          const q=i*2*Math.PI/m,p:XYZ=[Math.sin(q)*r,.535+up+Math.cos(q)*r*ny,.305+back+Math.cos(q)*r*nz]
          return clay.vertex(p,shade(inks(p,'tail'),1-.12*Math.max(0,-Math.cos(q))),tailSkin(j/(way.length-1)),Math.min(q,2*Math.PI-q)*.05,.08*j)
        })
      })
      clay.sheet(rings,true)
      const [up,back]=way[way.length-1]
      clay.lid(rings[rings.length-1],[0,.535+up,.305+back],inks([0,.535+up,.305+back],'tail'),tailSkin(1))
    })
  }
  function tailSkin(t:number):Skin{return t<.4?[bone.rump,bone.tail,ease(t*4)]:[bone.tail,bone.tail+1,ease((t-.35)*2.5)]}

  function face(){
    const on:Skin=[2,3,1],black=ink(0x17130f),tip=longer(-.612)
    // Nose, with nostrils as a darker line below.
    clay.of('wet',()=>{
      const rings=([[.012,.55],[0,1],[-.0075,.72]] as const).map(([dz,k])=>Array.from({length:8},(_,i)=>{const q=i*Math.PI/4;return clay.vertex([Math.sin(q)*.0165*k*jowl**.6,.668+.006*jowl+Math.cos(q)*.0125*k*jowl**.6,tip+dz],shade(black,Math.cos(q)<-.4?.35:1),on)}))
      clay.sheet(rings,true)
      clay.lid(rings[2],[0,.668+.005*jowl,tip-.0095],black,on)
    })
    for(const s of [-1,1]){
      const [a,b]=[skinAt(15,s*.88)[0],skinAt(16,s*.8)[0]],at=[0,1,2].map(k=>lerp(a[k],b[k],.3)) as unknown as XYZ,n=near?10:6,out:XYZ=[s*.58,.42,-.7],up:XYZ=[-s*.27,.907,.32]
      const right:XYZ=[up[1]*out[2]-up[2]*out[1],up[2]*out[0]-up[0]*out[2],up[0]*out[1]-up[1]*out[0]]
      const ring=(r:number,o:number,c:Ink)=>Array.from({length:n},(_,i)=>{const q=i*2*Math.PI/n,u=Math.sin(q)*r*1.12,v=Math.cos(q)*r;return clay.vertex([0,1,2].map(k=>at[k]+right[k]*u+up[k]*v+out[k]*o) as unknown as XYZ,c,on)})
      const middle=(o:number)=>[0,1,2].map(k=>at[k]+out[k]*o) as unknown as XYZ
      // Dark lids, then a brown eye that is round and wet.
      clay.of('skin',()=>clay.sheet([ring(.0165,-.005,shade(inks(at,'head'),.7)),ring(.0122,.003,black)],true))
      clay.of('wet',()=>{
        const iris=ink(0x3a2212),outer=ring(.0118,.0024,shade(iris,.4)),inner=ring(.0066,.0064,iris)
        clay.sheet([outer,inner],true)
        clay.lid(inner,middle(.0078),shade(black,.3),on)
      })
    }
    // The lower jaw, dark inside, and the tongue.
    const hold:Skin=[3,bone.jaw,1],list=[[-.455,.034,.638],[-.5,.03,.648],[-.545,.0245,.6515],[-.58,.0175,.654]] as const,deep=(y:number)=>y-(jowl-1)*.02
    clay.of('pelt',()=>{
      const rings=list.map(([z,w,y],j)=>Array.from({length:8},(_,i)=>{const q=i*Math.PI/4,c=Math.cos(q),p:XYZ=[Math.sin(q)*w*.9*jowl,deep(y)+(c>0?c*.003:c*.013*jowl),longer(z)];return clay.vertex(p,c>.3?ink(0x3a1a18):shade(inks(p,'head'),.86),j?hold:[3,bone.jaw,.5],.01*i,.7+z)}))
      clay.sheet(rings,true)
      clay.lid(rings[3],[0,deep(.653),longer(-.588)],shade(inks([0,.645,longer(-.58)],'head'),.8),hold)
    })
    if(breed.pants)clay.of('wet',()=>{
      const pink=ink(0xb5595c)
      const rows=([[-.49,.013,.0455],[-.55,.0145,.0525],[-.592,.0145,.0525],[-.606,.013,.0405],[-.609,.008,.028]] as const).map(([z,w,y])=>[-1,0,1].map(u=>clay.vertex([-u*w*jowl**.5,deep(.608+y-(u?0:.0018)),longer(z)],shade(pink,u?1:.8),hold)))
      clay.sheet(rows,false)
      clay.sheet(rows.map(r=>[...r].reverse()),false)
    })
  }
  function ear(s:0|1){
    const side=s?1:-1,on:Skin=[bone.head,bone.ear+s,1],[x,y,z]=EAR,inner=blend(ink(0xa66f62),breed.ground,.35)
    // From the root to the tip: out, up and back from the root, half its width, and which way it faces.
    const list=breed.ears==='up'?[[0,-.012,0,.03],[.006,.02,.002,.0265],[.009,.045,.004,.0165],[.008,.066,.004,.002]]:
      breed.ears==='folded'?[[-.004,-.014,0,.026],[.004,.02,.004,.026],[.012,.034,-.008,.024],[.017,.02,-.026,.016],[.018,.002,-.035,.002]]:
        [[-.02,-.004,.004,.026],[.009,.001,.004,.036],[.0235,-.026,0,.039],[.027,-.062,-.006,.036],[.024,-.1,-.01,.023],[.021,-.118,-.012,.004]]
    // An ear that hangs lies along the head. The others are shells that open to the front, and one kind folds over.
    const hangs=breed.ears==='down',used=level?list:[list[0],list[Math.floor(list.length/2)],list[list.length-1]]
    const shape=(c:(p:XYZ)=>Ink)=>used.map(([out,up,back,w],j)=>[-1,-.4,.4,1].map((u,i)=>{
      const p:XYZ=[side*(x+out+(hangs?.005*(1-u*u):w*u*.75)),y+up,z+back+(hangs?w*u:w*((1-u*u)*.9-.55))]
      return clay.vertex(p,shade(c(p),j?1:.85),j?on:[bone.head,bone.ear+s,.3],.02*i,.035*j)
    }))
    clay.of(hangs?body:'pelt',()=>{
      const own=breed.ears==='up'?shade(breed.ground,.9):blend(breed.patch,breed.ground,.15),outer=shape(()=>own),lining=shape(()=>inner)
      const turned=(rows:number[][])=>rows.map(r=>[...r].reverse())
      const front=side<0
      clay.sheet(front?turned(outer):outer,false)
      clay.sheet(front?lining:turned(lining),false)
    })
  }
  function collar(){
    const strap=ink(breed.strap),n=near?16:10
    clay.of('shell',()=>{
      const ring=(j:number,t:number,out:number,k:number)=>Array.from({length:n},(_,i)=>{const a=i*2*Math.PI/n,[p]=skinAt(j,a,out),[q]=skinAt(j+1,a,out);return clay.vertex([0,1,2].map(v=>lerp(p[v],q[v],t)) as unknown as XYZ,shade(strap,k),[bone.chest,bone.neck,.9])})
      clay.sheet([ring(10,.2,.002,.6),ring(10,.24,.007,1),ring(10,.6,.007,1),ring(10,.64,.002,.6)],true)
    })
  }
  /** Tufts that lie over the coat and break its outline. */
  function fur(){
    const tuft=([x,y,z]:XYZ,[nx,ny,nz]:XYZ,way:XYZ,long:number,wide:number,lift:number,fall:number,c:Ink,skin:Skin,free:boolean)=>{
      const l=Math.hypot(...way)||1,[wx,wy,wz]=way.map(v=>v/l),sx=wy*nz-wz*ny,sy=wz*nx-wx*nz,sz=wx*ny-wy*nx,lot=d(),from=.02+lot*.2
      const cards=[0,.5,1].map(t=>[-1,0,1].map(u=>{
        const r=long*t,h=-.002+lift*long*Math.sin(t*2.6)-(u?.3*wide:0),w=wide*u*(1-.55*t)
        const i=clay.vertex([x+wx*r+sx*w+nx*h,y+wy*r+sy*w+ny*h-fall*long*t*t,z+wz*r+sz*w+nz*h],shade(c,(.9+.2*lot)*lerp(.92,1.07,t)),skin,from+u*wide,t===1?u?.98:.8:t?u?.55:.12:u?.3:0)
        return clay.comb(i,[nx+sx*u*.35,ny+sy*u*.35,nz+sz*u*.35])
      }))
      clay.sheet(cards,false)
      if(free)clay.sheet(cards.map(r=>[...r].reverse()),false)
    }
    clay.of('hair',()=>{
      // Trunk and neck, from the rump to the cheeks. The ruff, the chest and the thighs have the longest hair.
      const dense=coat>.03?1:.62
      for(let j=1;j<14;j++){
        const n=Math.round((j>8&&j<13?15:17)*dense*(j===13?.7:1))
        for(let i=0;i<n;i++){
          const a=(i+.5*(j%2)+.5*d())*2*Math.PI/n,[p,normal]=skinAt(j,a),brow=j===13&&Math.cos(a)>-.1,low=Math.max(0,-Math.cos(a)),ruff=bump(j,10,1.8),long=(coat*(.55+.95*ruff*(1-.35*Math.cos(a))+.55*low*(j<8?1:.4)+.6*bump(j,2,1.2))+.008)*(j===13?.5:1)
          // On the flanks the surface shows the locks, and tufts would only stick out here and there.
          if(brow||coat>.03&&j>2&&j<9&&Math.abs(Math.cos(a))<.55)continue
          const [z0,y0]=spine[j],[z1,y1]=spine[Math.max(0,j-1)]
          tuft(p,normal,[0,y1-y0-.012-.03*low,longer(z1)-longer(z0)],Math.max(.026,long*(.85+.5*d())),Math.max(.011,long*.3),coat>.03?.09:.04,.05+.22*low,inks(p,j>11?'head':'body'),spine[j][6],coat>.03&&low>.7)
        }
      }
      if(coat<.03)return
      // Feathers behind the legs, breeches, and a plume along the tail.
      for(const s of [0,1] as const)for(let i=0;i<9;i++){
        const t=i/8,side=s?1:-1,y=lerp(.4,.12,t),q:XYZ=[side*.064*width+(d()-.5)*.02,y,-.172+.02*t]
        tuft(q,[side*.8,0,.6],[0,-.9,.42],coat*(1.15-.5*t),.017,.03,.1,inks(q,'leg'),[legBone(0,s,0),legBone(0,s,1),ease((.36-y)/.06)],true)
        const v=lerp(.46,.24,t),r:XYZ=[side*.07*width+(d()-.5)*.045,v,lerp(.29,.235,Math.abs(t-.3))]
        tuft(r,[side*.8,0,.6],[0,-.9,.42],coat*(1.45-.5*t),.02,.03,.1,blend(inks(r,'leg'),breed.pale,.35),[legBone(1,s,0),legBone(1,s,1),ease((.34-v)/.08)],true)
      }
      if(breed.ears==='down')for(const s of [0,1] as const)for(let i=0;i<12;i++){
        const side=s?1:-1,t=d(),u=2*d()-1,q:XYZ=[side*(EAR[0]+.0285),EAR[1]-.03-.07*t,EAR[2]+u*(.034-.014*t)-.004]
        tuft(q,[side,.1,0],[side*.05,-1,.12*u],.03+.02*d(),.012,.1,.05,blend(breed.patch,breed.ground,.15+.3*d()),[bone.head,bone.ear+s,1],true)
      }
      const way=breed.tail
      for(let i=0;i<34;i++){
        const t=(i+d())/34*(way.length-1),j=Math.min(way.length-2,Math.floor(t)),k=t-j,[a,b]=[way[j],way[j+1]],r=lerp(a[2],b[2],k),q=i*2.4,dy=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dy,dz)
        const normal:XYZ=[Math.sin(q),Math.cos(q)*dz/l,-Math.cos(q)*dy/l],p:XYZ=[normal[0]*r*.8,.535+lerp(a[0],b[0],k)+normal[1]*r*.8,.305+lerp(a[1],b[1],k)+normal[2]*r*.8]
        tuft(p,normal,[normal[0]*.35,dy/l+normal[1]*.35,dz/l+normal[2]*.35],coat*(1.25-.3*t/way.length),.013,.12,breed.ears==='down'?.35:.05,blend(inks(p,'tail'),breed.pale,.25*d()),tailSkin(t/(way.length-1)),true)
      }
    })
  }
}

/** How far a dog has sat down, put its nose to the ground and set off, each from 0 to 1. */
export interface Mood {sit:number;sniff:number;effort:number}
const size=new Matrix4(),chest=new Matrix4(),rump=new Matrix4(),neck=new Matrix4(),head=new Matrix4(),part=new Matrix4(),tip=new Matrix4(),at3=new Vector3()
const angle=(y:number,z:number)=>Math.atan2(z,y)

/** Pose a dog in its own frame, in metres, and say where the lead meets the collar. `distance` is how far it has gone. */
export function strikeDog(id:number,{sit,sniff,effort}:Mood,distance:number,time:number,out:Float32Array,at:number):Vector3{
  const breed=breeds[breedOf(id)],{scale,legs:long,width,trot,tail}=breed,lot=Math.abs(id)%53,cycle=distance/(STRIDE*scale)+lot*.37,turn=cycle*2*Math.PI
  transform(null,0,0,0,0,0,0,scale,scale,scale,size)
  // The back rises a little with each pair of paws, and sways from side to side.
  const slope=.94*sit-.1*sniff+.02*effort*Math.sin(2*turn),swing=effort*Math.sin(turn)
  const high=CHEST[0]-.315*(1-long)-.035*sit-.05*sniff-effort*(.016-.007*Math.cos(2*turn)),breath=1+.012*Math.sin(time*(2.4+.1*(lot%7))+lot)
  transform(size,.006*swing,high,CHEST[1],slope,.035*swing,.03*swing,breath,1,1,chest)
  transform(chest,0,RUMP[0]-CHEST[0],RUMP[1]-CHEST[1],.24*sit,-.075*swing,-.05*swing,1/breath,1,1,rump)
  put(out,at,bone.chest,chest,0,...CHEST)
  put(out,at,bone.rump,rump,0,...RUMP)
  // The head looks about, stays level while the back does not, and follows a scent on the ground.
  const about=Math.tanh(2.4*Math.sin(time*(.41+.03*(lot%5))+lot)),yaw=lerp(.12+.42*sit,.3*Math.sin(time*2.1)/.5,sniff)*lerp(about,.5,sniff),up=.12*sit*Math.sin(time*.23+lot)
  const reach=.2*sit+.05*effort*Math.sin(2*turn+.6)-1.5*sniff,face=lerp(.03*effort*Math.sin(2*turn)+up,-.8+.03*Math.sin(time*17),sniff)
  transform(chest,0,NECK[0]-CHEST[0],NECK[1]-CHEST[1],reach-slope,yaw*.45,0,1/breath,1,1,neck)
  transform(neck,0,HEAD[0]-NECK[0],HEAD[1]-NECK[1],face-reach,yaw*.55,.12*sit*Math.sin(time*.31+lot*2),1,1,1,head)
  put(out,at,bone.neck,neck,0,...NECK)
  put(out,at,bone.head,head,0,...HEAD)
  const open=breed.pants?(.1+.12*ease(2*Math.sin(time*.29+lot)+.8)+.03*Math.sin(time*20))*(1-sniff):0
  put(out,at,bone.jaw,transform(head,0,JAW[0]-HEAD[0],JAW[1]-HEAD[1],-open,0,0,1,1,1,part),0,...JAW)
  for(const s of [0,1] as const){
    const side=s?1:-1,flick=ease(8*Math.sin(time*(.7+.2*s)+lot)-7.2)*Math.sin(time*31),flap=breed.ears==='up'?0:effort*(.1+.1*Math.sin(2*turn-1.2))+.5*sniff
    put(out,at,bone.ear+s,transform(head,side*EAR[0],EAR[1]-HEAD[0],EAR[2]-HEAD[1],-.6*sniff*Number(breed.ears==='down'),side*.12*flick,side*(flap+.1*flick),1,1,1,part),side*EAR[0],EAR[1],EAR[2])
  }
  // The tail wags in spells, and lies on the ground behind a dog that sits.
  const glad=ease(2.5*Math.sin(time*.43+lot*1.7)+.3)*(1-.6*sniff),wag=(.1+.32*glad)*Math.sin(time*(glad>.1?10.5:2)+lot)+.12*swing,low=tail[tail.length-1][0]<0
  transform(rump,0,.535-RUMP[0],.305-RUMP[1],-(1.18*sit)*(low?1.35:.7)+(low?-.25*glad*(1-sit):0),wag,0,1,1,1,part)
  put(out,at,bone.tail,part,0,.535,.305)
  const [ty,tz]=[tail[2][0]*.8,tail[2][1]*.8]
  put(out,at,bone.tail+1,transform(part,0,ty,tz,0,wag*1.2+.1*Math.sin(time*3+lot),0,1,1,1,tip),0,.535+ty,.305+tz)

  for(const end of [0,1] as const)for(const s of [0,1] as const){
    const side=s?1:-1,[top,mid,low,foot]=legs[end],from=end?RUMP:CHEST,hold=end?rump:chest,half=STRIDE*STANCE/2
    // A paw stands while the body goes over it, tips up over its toes, and swings.
    const u=(((cycle+s*.5+(end?0:trot))%1)+1)%1,on=u/STANCE,off=(u-STANCE)/(1-STANCE),standing=u<STANCE
    const step=effort*(standing?lerp(-half,half,on):lerp(half,-half,ease(off))),settle=.1*effort*(1-effort)*Number((s+end)%2)
    const lift=(standing?0:effort*(end?.055:.07)*Math.sin(Math.PI*off**.8))+settle
    let tilt=effort*(standing?.12*(1-ease(on*5))-.6*ease((on-.62)/.38):lerp(-.6,.12,ease(off))-(end?.5:.95)*Math.sin(Math.PI*off))
    at3.set(side*.066*width,top[0]-from[0],top[1]-from[1]).applyMatrix4(hold).divideScalar(scale)
    // The shoulder blade slides along the ribs with the leg.
    const hx=at3.x,hy=at3.y,hz=at3.z+step*(end?.1:.3)
    let pz=foot[1]+step
    if(end){pz=lerp(pz,hz-.13,sit);tilt=lerp(tilt,1.27,sit)}
    else pz=lerp(pz,hz+.035,sit)-.05*sniff*side
    const py=lift,fy=low[0],fz=low[1]-foot[1],c=Math.cos(tilt),q=Math.sin(tilt),wy=py+fy*c-fz*q,wz=pz+fy*q+fz*c
    const ay=(mid[0]-top[0])*long,az=mid[1]-top[1],by=(low[0]-mid[0])*long,bz=low[1]-mid[1],a=Math.hypot(ay,az),b=Math.hypot(by,bz)
    const d=Math.min(Math.hypot(wy-hy,wz-hz),(a+b)*.999),bend=Math.acos(Math.min(1,Math.max(-1,(a*a+d*d-b*b)/(2*a*d))))
    // Elbows point back, and knees forward.
    const one=angle(wy-hy,wz-hz)+(end?bend:-bend),ky=hy+a*Math.cos(one),kz=hz+a*Math.sin(one),two=angle(wy-ky,wz-kz)
    const x=side*.06*width,shift=hx-side*.066*width
    put(out,at,legBone(end,s,0),transform(size,x+shift,hy,hz,one-angle(ay,az),0,0,1,long,1,part),x,...top)
    put(out,at,legBone(end,s,1),transform(size,x+shift*.5,ky,kz,two-angle(by,bz),0,0,1,long,1,part),x,...mid)
    put(out,at,legBone(end,s,2),transform(size,x,py,pz,tilt,0,0,1,1,1,part),x,...foot)
  }
  return at3.set(0,.13,-.008).applyMatrix4(neck)
}
